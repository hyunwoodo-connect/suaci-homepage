import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { Clay, clayMaterial, clayMesh } from "./clay";
import { CORAL } from "./flavors";
import { SCOOP_RADIUS } from "./tower";

// 날아다니는 스쿠퍼: 아이스크림 뜨는 주걱에 프로펠러를 달았다 — 가게 천장이든 우주든 혼자 떠서 따라온다.
// 원점은 들고 있는 스쿱의 가운데

/** 스쿠퍼의 이번 프레임 */
export interface DisherFrame {
  x: number;
  y: number;
  /** 스쿱을 들고 있나 */
  isHolding: boolean;
  /** 들고 있는 스쿱의 크기 */
  size: number;
  /** 자리를 비켜 위로 올라가 있나 */
  isAway: boolean;
  /** 이어서 딱 맞힌 수 — 많을수록 프로펠러가 빨리 돈다 */
  hurry: number;
  dt: number;
}

/** 비켜 올라가는 높이(m) */
const AWAY = 3.1;

/** 날아다니는 스쿠퍼 */
export class Disher {
  readonly root = new THREE.Group();
  /** 들고 있는 스쿱을 여기에 단다 */
  readonly hand = new THREE.Group();
  /** 위로 올라간 정도(0..1) — 1 에 가까우면 화면 밖이다 */
  lift = 1;
  private readonly body = new THREE.Group();
  private readonly blades: THREE.Mesh;
  private readonly trigger: THREE.Mesh;
  private readonly plastic = clayMaterial(0.35);
  private readonly metal: THREE.MeshStandardMaterial;
  private tiltAngle = 0;
  private lastX = 0;
  private click = 0;
  private time = 0;

  constructor() {
    this.metal = new THREE.MeshStandardMaterial({
      color: "#f4f7fa",
      roughness: 0.24,
      metalness: 0.62,
      side: THREE.DoubleSide,
    });
    this.metal.envMapIntensity = 1.25;
    const shell = cupShape();
    const cup = new THREE.Mesh(shell, this.metal);
    cup.castShadow = true;
    const grip = clayMesh(gripShape, this.plastic);
    this.blades = clayMesh(bladeShape, this.plastic);
    this.blades.position.y = 1.36;
    this.trigger = clayMesh(triggerShape, this.plastic);
    this.trigger.position.set(0.05, 0.6, 0);
    this.body.add(cup, grip, this.blades, this.trigger, this.hand);
    this.root.add(this.body);
  }

  /** 딸깍: 손잡이를 쥐고 움찔한다 */
  snick() {
    this.click = 1;
  }

  /** 한 프레임 */
  update({ x, y, isHolding, size, isAway, hurry, dt }: DisherFrame) {
    this.time += dt;
    const target = Number(isAway),
      rate = isAway ? 5.5 : 7;
    this.lift += (target - this.lift) * ease(rate, dt);
    if (this.lift > 0.9 || dt === 0) this.lastX = x;
    const speed = dt > 0 ? (x - this.lastX) / dt : 0;
    this.lastX = x;
    // 가는 쪽으로 몸을 숙이고 스쿱은 뒤로 처진다
    const behind = -speed * 0.11;
    const wanted = THREE.MathUtils.clamp(behind, -0.34, 0.34);
    this.tiltAngle += (wanted - this.tiltAngle) * ease(9, dt);
    this.click *= 1 - ease(9, dt);
    const bobPhase = this.time * 4.2,
      bob = REDUCED_MOTION ? 0 : Math.sin(bobPhase) * 0.025;
    const height = y + this.lift * this.lift * AWAY + this.click * 0.16 + bob;
    this.root.position.set(x, height, 0);
    this.body.rotation.z = this.tiltAngle;
    this.trigger.rotation.z = -this.click * 0.5;
    const streak = Math.min(5, hurry),
      spin = REDUCED_MOTION ? 6 : 24 + streak * 7;
    this.blades.rotation.y += dt * spin;
    this.hand.visible = isHolding;
    this.body.scale.setScalar(size);
  }

  /** 치운다 */
  dispose() {
    this.root.traverse((c) => {
      if (c instanceof THREE.Mesh) c.geometry.dispose();
    });
    this.plastic.dispose();
    this.metal.dispose();
    this.root.removeFromParent();
  }
}

/* ─── 내부 ─────────────────────────── */

// 스쿱의 위 절반을 덮는 반구와 그 위의 목
function cupShape(): THREE.BufferGeometry {
  const reach = SCOOP_RADIUS * 1.1;
  const center = new THREE.Vector2();
  const corner = (x: number, y: number) => new THREE.Vector2(x, y);
  const points: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i += 1) {
    const angle = (i / 16) * Math.PI * 0.5;
    const point = new THREE.Vector2(reach, 0);
    point.rotateAround(center, angle);
    points.push(point);
  }
  points[16].set(0.045, reach);
  const neck = corner(0.045, 0.62),
    collar = corner(0.06, 0.64);
  points.push(neck, collar);
  const inner = reach - 0.02,
    lip = reach + 0.018;
  const rim = [corner(inner, 0), corner(lip, -0.012), corner(lip, 0.022)];
  return new THREE.LatheGeometry([...rim, ...points], 40);
}

function gripShape(): Clay {
  const clay = new Clay();
  clay.pill([0.095, 0.42, 6, 20], { color: CORAL, at: [0, 0.92, 0] });
  for (const y of [0.76, 1.08])
    clay.ring([0.097, 0.014, 8, 24], {
      color: "#fff3e0",
      at: [0, y, 0],
      turn: [Math.PI / 2, 0, 0],
    });
  clay.rod([0.03, 0.03, 0.14, 10], {
    color: "#e7ecef",
    at: [0, 1.28, 0],
  });
  return clay;
}

function triggerShape(): Clay {
  const clay = new Clay();
  clay.pill([0.024, 0.13, 4, 10], {
    color: "#dfe6ea",
    at: [0.07, 0.02, 0],
    turn: [0, 0, -1.2],
  });
  clay.pill([0.028, 0.24, 4, 10], {
    color: "#ffd166",
    at: [0.16, 0.2, 0],
    turn: [0, 0, -0.12],
  });
  return clay;
}

function bladeShape(): Clay {
  const clay = new Clay();
  clay.ball([0.06, 16, 10], { color: CORAL });
  for (const side of [-1, 1])
    clay.ball([0.2, 18, 10], {
      color: "#ffd166",
      at: [side * 0.24, 0.01, 0],
      turn: [side * 0.32, 0, 0],
      scale: [1.15, 0.07, 0.42],
    });
  return clay;
}
