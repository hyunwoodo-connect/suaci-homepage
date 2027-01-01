import * as THREE from "three";

import { smooth, swing } from "@/lib/game-kit/maths";
import { Solid } from "@/lib/game-kit/solid";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { QUARTER, share } from "./measure";
import type { Hero } from "./hero";
import { BALL } from "./ground";

// 마지막 구멍의 속: 쿠션이 깔린 포근한 굴. 공이 떨어져 통 튀고, 반으로 열리고, 벌렁 눕고, 깃발이 이불처럼 내려와 덮인다

/** 떨어져 닿는 · 한 번 튀고 선 · 공이 열리는 · 다 열린 때(초, 굴에 들어온 뒤로) */
const LAND = 0.38,
  HOPPED = LAND + 0.4,
  OPEN = 0.95,
  OPENED = OPEN + 0.55;
/** 다 누운 때(초) */
export const LAID = 1.45;
/** 누운 몸이 가라앉은 · 이불이 떨어지기 시작하는 · 덮이는 때(초) */
const SETTLED = LAID + 0.45,
  DRIFT = 1.5,
  COVER = 2.9;
/** 굴에서의 공과 몸의 배수 */
const BIG = 1.9;
/** 누운 등의 높이 · 머리에서 발까지의 가운데 */
const BED = 0.69,
  ALONG = 0.72;
/** 누운 발끝의 자리 */
const TOES = 0.95;
/** 턱에서 이불 가운데까지 */
const TUCK = 1.2;
/** 베개의 자리: 떨어져 튀는 공에 안 닿고, 누운 머리카락과 모자의 날개 바로 밑이다 */
const PILLOW = { y: 0.18, z: -1.17 } as const;
const PILLOWS = ["#ff9db4", "#ffd166", "#8ed9b4", "#c9b6f2", "#6ec6f0", "#fff4e2", "#ffb48a"];

/** 쿠션 굴 */
export class Den {
  readonly root = new THREE.Group();
  readonly lamp = new THREE.PointLight("#ffd9a0", 36, 24, 1.6);
  private readonly pillow: THREE.Mesh;
  private readonly blanket: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private readonly rest: Float32Array;
  private readonly chin = new THREE.Vector3();
  private hasOpened = false;
  private hasLanded = false;

  constructor(toy: THREE.Material) {
    const made = new Solid({ corner: 4, radius: 0.2, sides: 40, ball: [22, 14] });
    // 바닥의 커다란 방석
    made.ball(2.6, "#f3cfe0", { at: [0, -0.12, 0], size: [1, 0.15, 1] });
    for (let ring = 0; ring < 3; ring += 1) {
      const count = 9 + ring * 4,
        far = 2.15 + ring * 0.62;
      for (let i = 0; i < count; i += 1) {
        const angle = ((i + ring * 0.5) / count) * Math.PI * 2,
          size = 0.5 + ((i * 7 + ring * 3) % 5) * 0.045,
          color = PILLOWS[(i * 3 + ring) % PILLOWS.length];
        made.ball(size, color, {
          at: [Math.cos(angle) * far, 0.1 + ring * 0.42, Math.sin(angle) * far],
          turn: [0.3 * Math.sin(angle), -angle, 0.5],
          size: [0.62, 1, 1.15],
        });
      }
    }
    // 머리맡의 베개
    this.pillow = new Solid({ corner: 4, radius: 0.16, sides: 8, ball: [8, 6] })
      .box([1.7, 0.16, 0.95], "#ffffff", { turn: [0.03, 0, 0] }, 0.075)
      .mesh(toy);
    this.pillow.position.set(0, PILLOW.y, PILLOW.z);
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 4, 8, 40, 1, true),
      new THREE.MeshStandardMaterial({ color: "#7a5a9e", side: THREE.BackSide, roughness: 1 }),
    );
    wall.position.y = 2;
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(4.2, 40).rotateX(-QUARTER),
      new THREE.MeshStandardMaterial({ color: "#6a4c8c", roughness: 1 }),
    );
    ground.position.y = -0.1;
    const bulbs = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.075, 10, 8),
        new THREE.MeshBasicMaterial({ color: "#fff0b8" }),
        18,
      ),
      spot = new THREE.Object3D();
    for (let i = 0; i < 18; i += 1) {
      const angle = (i / 18) * Math.PI * 2,
        x = Math.cos(angle) * 3.75,
        y = 1.9 + swing(i, 2.1) * 0.25,
        z = Math.sin(angle) * 3.75;
      spot.position.set(x, y, z);
      spot.updateMatrix();
      bulbs.setMatrixAt(i, spot.matrix);
    }
    // 내려오는 이불이 등 곁에서 하얗게 타지 않게 높이 단다
    this.lamp.position.set(0, 7.4, 1.6);
    const shape = new THREE.PlaneGeometry(1.95, 1.75, 18, 16).rotateX(-QUARTER);
    this.blanket = new THREE.Mesh(
      shape,
      new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.85 }),
    );
    this.blanket.castShadow = true;
    this.rest = Float32Array.from(shape.attributes.position.array);
    const cushions = made.mesh(toy);
    this.root.add(cushions, this.pillow, wall, ground, bulbs, this.lamp, this.blanket);
    this.root.visible = false;
  }

  /** 이 깃발이 이불이 된다 */
  open(cloth: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>) {
    this.blanket.material.map = cloth.material.map;
    this.blanket.material.needsUpdate = true;
    this.hasOpened = false;
    this.hasLanded = false;
    this.root.visible = true;
  }

  close() {
    this.root.visible = false;
  }

  /** t: 굴에 들어온 뒤의 시간. 막 일어난 일을 돌려준다 */
  update(hero: Hero, t: number, time: number): "land" | "open" | null {
    const { shell } = hero,
      falling = share(t, 0, LAND),
      hop = share(t, LAND, HOPPED),
      bounce = swing(hop, Math.PI) * 0.35,
      low = BALL * BIG + 0.29,
      high = low + (1 - falling * falling) * 5 + bounce;
    hero.root.position.set(0, high, 0).add(this.root.position);
    hero.root.rotation.set(0, 0, 0);
    hero.root.scale.setScalar(BIG);
    const opening = share(t, OPEN, OPENED),
      opened = smooth(opening);
    for (const [i, half] of shell.halves.entries()) {
      const side = i === 0 ? 1 : -1,
        x = side * opened * 0.75,
        // 쿠션에 안 걸리게 위로 벌어지며 옅어진다
        y = opened * 0.55;
      half.position.set(x, y, 0);
      half.rotation.z = -side * opened * 0.9;
    }
    shell.root.quaternion.identity();
    const paling = OPEN + 0.15,
      fading = share(t, paling, OPENED),
      laying = share(t, OPEN, LAID);
    shell.ghost = 1 - smooth(fading);
    this.lay(hero, laying, high, t, time);
    this.cover(hero, t, time);
    if (t >= LAND && !this.hasLanded) {
      this.hasLanded = true;
      return "land";
    }
    if (t < OPEN || this.hasOpened) return null;
    this.hasOpened = true;
    return "open";
  }

  /* ─── 내부 ─────────────────────────── */

  // 몸은 공의 배수를 그대로 쓰고, 서 있던 자리에서 뒤로 넘어간다
  private lay(hero: Hero, laying: number, high: number, t: number, time: number) {
    const fell = laying * laying,
      settle = share(t, LAID, SETTLED),
      rebound = REDUCED_MOTION ? 0 : swing(settle, Math.PI) * (1 - settle) * 0.12,
      // 몸은 커진 공 안의 자로 잰다
      lying = (BED + rebound - high) / BIG,
      back = ALONG / BIG;
    hero.recline(fell, lying, back, time);
  }

  // 천: 팔랑이며 내려와 몸의 굴곡을 따라 덮인다
  private cover(hero: Hero, t: number, time: number) {
    const along = share(t, DRIFT, COVER),
      fell = smooth(along),
      // 몸에 닿기 전에 몸의 굴곡을 따라야 발끝이 천을 뚫지 않는다
      touching = share(along, 0.38, 0.78),
      laid = smooth(touching),
      at = this.blanket.geometry.attributes.position,
      air = (1 - laid) * (REDUCED_MOTION ? 0.3 : 1);
    this.blanket.visible = t >= DRIFT;
    // 머리와 모자가 큰 차림은 턱이 더 아래다: 이불의 윗단을 턱에 맞춘다
    const chin = hero.neck(this.chin).z - this.root.position.z;
    const left = 1 - fell,
      // 발치 쪽 화면 밖에서 끌려 올라온다: 얼굴 앞을 지나지 않는다
      high = left * 3.4,
      away = left * left * 7,
      aside = swing(time, 2.6) * 0.5 * left,
      tucked = chin + TUCK + swing(time, 2, 1) * 0.3 * left,
      pitch = swing(time, 2.9) * 0.35 * air,
      yaw = swing(time, 1.7) * 0.25 * air;
    const top = tucked + away;
    this.blanket.position.set(aside, high, top);
    this.blanket.rotation.set(pitch, yaw, 0);
    for (let i = 0; i < at.count; i += 1) {
      const x = this.rest[i * 3],
        z = this.rest[i * 3 + 2],
        ripple = z * 5,
        waveX = x * 3,
        waveZ = z * 4,
        // 배와 다리가 있는 가운데는 불룩하고, 벌린 발끝은 더 넓고 높다. 가장자리는 방석 위에 얹힌다
        fromToes = (z + top - TOES) / 0.42,
        toes = Math.exp(-(fromToes ** 2)),
        aslant = x / (0.52 + toes * 0.3),
        body = Math.exp(-(aslant ** 4)) * (0.78 + toes * 0.22),
        // 둘레의 쿠션에는 걸쳐진다
        down = z + top,
        out = Math.hypot(x, down),
        onCushion = share(out, 1.25, 1.75),
        draped = smooth(onCushion) * 0.64,
        edge = 0.36 + Math.max(body, draped) + swing(x, 9, ripple) * 0.02,
        wave = swing(time, 7, waveX) * 0.12 + swing(time, 5, waveZ) * 0.1,
        height = edge * laid + wave * air;
      at.setY(i, height);
    }
    at.needsUpdate = true;
    this.blanket.geometry.computeVertexNormals();
  }
}
