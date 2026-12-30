import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { Solid, toyMaterial } from "@/lib/game-kit/solid";

import { FAN_BLADE, FAN_BODY, RIBBON } from "./palette";

// 선풍기와 바람: 바람의 방향은 선풍기가 선 쪽, 세기는 리본이 눕는 각과 바닥을 스치는 바람 줄기의 빠르기로 읽힌다.
// 숫자는 없다 — 리본이 축 늘어지면 약하고, 곧게 누워 파르르 떨면 세다

/** 선풍기가 서는 옆자리와 앞뒤 자리·머리 높이(m) */
const SIDE = 1.3,
  DEPTH = -1.7,
  HEAD = 1.32;
/** 가장 센 바람(m/s²) — 이때 리본이 곧게 눕는다 */
const FULL_WIND = 1.3;
/** 리본의 수·마디 수·길이(m) */
const RIBBONS = 3,
  JOINTS = 9,
  RIBBON_LENGTH = 0.8,
  HALF_WIDTH = 0.04;
/** 바람 줄기의 수 */
const STREAKS = 26;

interface Streak {
  x: number;
  y: number;
  z: number;
  pace: number;
}

/** 선풍기와 바람 줄기 */
export class Fan {
  readonly root = new THREE.Group();
  private readonly stand = new THREE.Group();
  private readonly blades: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly ribbons: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly streaks: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly flow: Streak[] = [];
  private readonly solids: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = [];
  private readonly dummy = new THREE.Object3D();
  /** 지금 서 있는 옆자리(m)와 보는 쪽(라디안) */
  private x = -SIDE * 2.2;
  /** 서 있는 정도(0 = 치워짐 … 1) */
  private shown = 0;
  /** 서 있는 쪽(-1 왼쪽, 1 오른쪽) */
  private side = -1;
  private facing = 0;
  /** 날개가 도는 정도와 리본에 실린 바람(0..1) */
  private spin = 0;
  private gust = 0;
  private time = 0;

  constructor() {
    const body = new Solid();
    body.tube(0.26, 0.3, 0.05, FAN_BODY, { at: [0, 0.025, 0] });
    const half = HEAD / 2,
      sideways: [number, number, number] = [0, Math.PI / 2, 0];
    body.tube(0.028, 0.034, HEAD, FAN_BODY, { at: [0, half, 0] });
    body.ball(0.13, FAN_BODY, { at: [-0.1, HEAD, 0], size: [1.2, 1, 1] });
    for (const [depth, radius] of [
      [0.02, 0.33],
      [0.1, 0.33],
      [0.15, 0.24],
    ])
      body.ring(radius, 0.012, FAN_BODY, { at: [depth, HEAD, 0], turn: sideways });
    for (let i = 0; i < 8; i += 1) {
      const turn = (i / 8) * Math.PI * 2;
      body.box([0.014, 0.014, 0.31], FAN_BODY, {
        at: [0.13, HEAD + Math.sin(turn) * 0.155, Math.cos(turn) * 0.155],
        turn: [-turn, 0.26, 0],
      });
    }
    const glossy = toyMaterial(0.3),
      frame = body.mesh(glossy);
    const wings = new Solid();
    for (let i = 0; i < 3; i += 1) {
      const turn = (i / 3) * Math.PI * 2;
      const wing = new THREE.SphereGeometry(0.15, 12, 8);
      wings.add(wing, FAN_BLADE, {
        at: [0, Math.sin(turn) * 0.15, Math.cos(turn) * 0.15],
        turn: [-turn + 0.5, 0, 0],
        size: [0.1, 0.62, 1],
      });
    }
    wings.ball(0.05, FAN_BODY, { size: [0.8, 1, 1] });
    const sleek = toyMaterial(0.3);
    this.blades = wings.mesh(sleek);
    this.blades.position.set(0.07, HEAD, 0);
    this.stand.add(frame, this.blades);
    this.solids.push(frame, this.blades);
    const paint = new THREE.MeshBasicMaterial({ color: RIBBON, side: THREE.DoubleSide });
    for (let i = 0; i < RIBBONS; i += 1) {
      const strip = new THREE.PlaneGeometry(1, 0.055, JOINTS, 1),
        ribbon = new THREE.Mesh(strip, paint);
      ribbon.frustumCulled = false;
      this.ribbons.push(ribbon);
      this.stand.add(ribbon);
    }
    const line = new THREE.PlaneGeometry(1, 0.014),
      white = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 });
    white.depthWrite = false;
    this.streaks = new THREE.InstancedMesh(line, white, STREAKS);
    this.streaks.frustumCulled = false;
    for (let i = 0; i < STREAKS; i += 1) {
      const streak = { x: 0, y: 0, z: 0, pace: 0.7 + ((i * 37) % 10) / 16 };
      this.scatter(streak, i);
      streak.x = -2.2 + ((i * 53) % 44) / 10;
      this.flow.push(streak);
    }
    this.root.add(this.stand, this.streaks);
  }

  /** 한 프레임. wind: 옆바람(m/s², +는 오른쪽으로) */
  update(wind: number, dt: number) {
    this.time += dt;
    const blown = Math.abs(wind) / FULL_WIND,
      strength = Math.min(1, blown);
    this.gust += (strength - this.gust) * ease(3.5, dt);
    this.spin += (Number(strength > 0) - this.spin) * ease(2.2, dt);
    // 바람이 오른쪽으로 불면 선풍기는 왼쪽에 서서 오른쪽을 본다. 꺼지면 옆으로 물러나며 치워진다
    if (wind !== 0) this.side = wind > 0 ? -1 : 1;
    const isOn = wind !== 0,
      reach = isOn ? SIDE : SIDE * 2.2,
      wanted = this.side * reach;
    this.x += (wanted - this.x) * ease(5, dt);
    const facing = this.side < 0 ? 0 : Math.PI;
    this.facing += (facing - this.facing) * ease(7, dt);
    this.shown += (Number(isOn) - this.shown) * ease(6, dt);
    const size = Math.max(0.001, this.shown);
    this.stand.scale.setScalar(size);
    this.stand.visible = this.shown > 0.02;
    this.stand.position.set(this.x, 0, DEPTH);
    this.stand.rotation.y = this.facing;
    this.blades.rotation.x += this.spin * (9 + 22 * this.gust) * dt;
    this.bendRibbons();
    this.blow(wind, dt);
  }

  dispose() {
    this.root.removeFromParent();
    for (const solid of this.solids) {
      solid.geometry.dispose();
      solid.material.dispose();
    }
    for (const ribbon of this.ribbons) ribbon.geometry.dispose();
    this.ribbons[0].material.dispose();
    this.streaks.geometry.dispose();
    this.streaks.material.dispose();
    this.streaks.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 리본: 바람이 없으면 늘어지고, 셀수록 누워서 빠르게 떤다
  private bendRibbons() {
    const { gust, time } = this;
    const lift = 0.12 + 1.38 * Math.pow(gust, 0.75),
      along = Math.sin(lift),
      down = Math.cos(lift);
    const flutter = 5 + 13 * gust,
      wave = 0.012 + 0.03 * gust;
    this.ribbons.forEach((ribbon, at) => {
      const position = ribbon.geometry.attributes.position;
      const spread = (at - 1) * 0.2,
        height = HEAD + 0.05;
      for (let i = 0; i <= JOINTS; i += 1) {
        const t = i / JOINTS,
          far = t * RIBBON_LENGTH,
          phase = time * flutter - t * 5 + at * 2.1;
        const ripple = Math.sin(phase) * wave * t * 2,
          x = 0.16 + far * along,
          y = height - far * down + ripple,
          z = spread * (1 + t * 0.5);
        // 위에서 내려다보므로 리본은 눕혀서 넓은 면이 보이게 한다
        const near = z + HALF_WIDTH,
          far2 = z - HALF_WIDTH,
          under = i + JOINTS + 1;
        position.setXYZ(i, x, y, near);
        position.setXYZ(under, x, y, far2);
      }
      position.needsUpdate = true;
    });
  }

  // 바람 줄기: 바람 쪽으로 흘러가는 흰 선. 셀수록 길고 빠르고 또렷하다
  private blow(wind: number, dt: number) {
    const { dummy, streaks, gust } = this;
    const way = Math.sign(wind);
    streaks.material.opacity = 0.4 * gust;
    streaks.visible = gust > 0.02;
    this.flow.forEach((streak, i) => {
      streak.x += wind * 2.6 * streak.pace * dt;
      if (Math.abs(streak.x) > 2.2) {
        const beat = this.time * 7,
          seed = i + Math.floor(beat);
        this.scatter(streak, seed);
        streak.x = -way * 2.2;
      }
      dummy.position.set(streak.x, streak.y, streak.z);
      dummy.rotation.set(-0.5, 0, 0);
      const long = 0.12 + 0.5 * gust * streak.pace;
      dummy.scale.set(long, 1, 1);
      dummy.updateMatrix();
      streaks.setMatrixAt(i, dummy.matrix);
    });
    streaks.instanceMatrix.needsUpdate = true;
  }

  private scatter(streak: Streak, seed: number) {
    streak.y = 0.2 + ((seed * 29) % 15) / 10;
    streak.z = -1.4 - ((seed * 17) % 44) / 10;
  }
}
