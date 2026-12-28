import * as THREE from "three";

import { BOX_HEIGHT } from "./field";
import { CREAM, EYE, GLINT, GOODS, LEAF, SOIL } from "./palette";
import { Solid, toyMaterial } from "./solid";
import { GOAL } from "./tapes";

// 상자에서 나온 물건들: 눈 달린 생활 소품 열 가지. 뜯기면 상자에서 튀어 올라 사람 손에 번쩍 들렸다가,
// 상자 앞 바닥의 제자리로 통 내려앉는다. 끝에는 사람을 빙 둘러싼다

/** 튀어 올라 손에 닿기까지(초) · 손에서 바닥에 내려앉기까지(초) */
const RISE_SECONDS = 0.28,
  LAND_SECONDS = 0.38;
/** 한 줄에 놓는 수 · 옆 칸까지(m) · 첫 줄과 둘째 줄의 자리(z, m) */
const PER_ROW = GOAL / 2,
  GAP = 0.15,
  ROWS = [0.37, 0.5] as const;
/** 끝 장면에서 사람을 둘러싸는 원의 가운데(z)와 반지름(m) */
const CIRCLE_X = 0.1,
  CIRCLE_Z = -0.62,
  CIRCLE = 0.5;

type Build = (solid: Solid, color: string) => void;

/** 물건 하나의 움직임: 상자 속 · 올라가는 중 · 손에 들림 · 내려가는 중 · 바닥 */
type Step = "packed" | "rise" | "held" | "land" | "shelf";

interface Item {
  mesh: THREE.Mesh;
  step: Step;
  age: number;
  from: THREE.Vector3;
}

/** 꺼낸 물건들 */
export class Goods {
  readonly root = new THREE.Group();
  private readonly material = toyMaterial(0.3);
  private readonly items: Item[] = [];
  private readonly spot = new THREE.Vector3();
  private time = 0;
  /** 끝 장면: 사람을 둘러싼 만큼(0..1) */
  private gather = 0;
  private isGathering = false;

  constructor() {
    BUILDS.forEach((build, index) => {
      const solid = new Solid();
      build(solid, GOODS[index % GOODS.length]);
      const mesh = solid.mesh(this.material);
      mesh.visible = false;
      this.items.push({ mesh, step: "packed", age: 0, from: new THREE.Vector3() });
      this.root.add(mesh);
    });
  }

  /** 새 판: 모두 상자 속으로 */
  reset() {
    this.isGathering = false;
    this.gather = 0;
    for (const item of this.items) {
      item.step = "packed";
      item.mesh.visible = false;
    }
  }

  /** index 번째 물건이 상자에서 튀어 오른다 */
  pop(index: number) {
    const item = this.items[index % GOAL];
    item.step = "rise";
    item.age = 0;
    item.from.set(0, BOX_HEIGHT, 0);
    item.mesh.visible = true;
  }

  /** 손에 든 것을 내려놓는다(다시 칼을 쥐었다) */
  release() {
    for (const item of this.items) if (item.step === "held") this.land(item);
  }

  /** 끝 장면: 사람 둘레로 모인다 */
  surround() {
    this.release();
    this.isGathering = true;
  }

  /** 한 프레임. hands: 사람이 번쩍 든 손의 자리 */
  update(dt: number, hands: THREE.Vector3) {
    this.time += dt;
    const target = Number(this.isGathering);
    this.gather += (target - this.gather) * Math.min(1, dt * 3.5);
    this.items.forEach((item, index) => this.move(item, index, dt, hands));
  }

  /** 치운다 */
  dispose() {
    this.root.removeFromParent();
    for (const item of this.items) item.mesh.geometry.dispose();
    this.material.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private land(item: Item) {
    item.step = "land";
    item.age = 0;
    item.from.copy(item.mesh.position);
  }

  private move(item: Item, index: number, dt: number, hands: THREE.Vector3) {
    const { mesh } = item;
    if (item.step === "packed") return;
    item.age += dt;
    if (item.step === "rise") {
      const along = Math.min(1, item.age / RISE_SECONDS),
        arc = Math.sin(along * Math.PI) * 0.25,
        size = 0.3 + along * 0.9;
      mesh.position.lerpVectors(item.from, hands, along);
      mesh.position.y += arc;
      mesh.scale.setScalar(size);
      mesh.rotation.y = along * 6;
      if (along >= 1) item.step = "held";
      return;
    }
    if (item.step === "held") {
      mesh.position.copy(hands);
      mesh.rotation.y = Math.sin(this.time * 9) * 0.3;
      if (item.age > 1.1) this.land(item);
      return;
    }
    const column = index % PER_ROW,
      row = (index - column) / PER_ROW,
      shelfX = (column - (PER_ROW - 1) / 2) * GAP,
      angle = (index / GOAL) * Math.PI * 2,
      ringX = CIRCLE_X + Math.sin(angle) * CIRCLE,
      ringZ = CIRCLE_Z + Math.cos(angle) * CIRCLE * 0.7,
      // 깬 뒤에는 저마다 엇박자로 들썩인다
      hop = Math.abs(Math.sin(this.time * 7 + index)) * 0.06 * this.gather;
    this.spot.set(shelfX, hop, ROWS[row]);
    this.spot.x += (ringX - shelfX) * this.gather;
    this.spot.z += (ringZ - ROWS[row]) * this.gather;
    if (item.step === "land") {
      const along = Math.min(1, item.age / LAND_SECONDS),
        arc = Math.sin(along * Math.PI) * 0.3;
      mesh.position.lerpVectors(item.from, this.spot, along);
      mesh.position.y += arc;
      mesh.rotation.y = (1 - along) * 4;
      if (along >= 1) item.step = "shelf";
      return;
    }
    // 내려앉은 직후 통 하고 눌렸다 편다
    const settle = Math.max(0, 1 - (item.age - LAND_SECONDS) * 5),
      squash = 1 - Math.sin(settle * Math.PI) * 0.22;
    mesh.position.copy(this.spot);
    mesh.scale.set(0.85, 0.85 * squash, 0.85);
    mesh.rotation.y = Math.sin(index * 2.3) * 0.4;
  }
}

/* ─── 내부 ─────────────────────────── */

// 눈 둘(우리 쪽을 본다): 가운데 높이 y, 앞으로 나온 자리 z, 눈 사이의 반 gap
function eyes(solid: Solid, y: number, z: number, gap = 0.028) {
  for (const side of [-1, 1]) {
    const x = side * gap,
      glintX = x + 0.005;
    solid.ball(0.013, EYE, { at: [x, y, z] });
    solid.ball(0.005, GLINT, { at: [glintX, y + 0.006, z + 0.01] });
  }
}

const BUILDS: readonly Build[] = [
  // 텀블러
  (solid, color) => {
    solid.tube(0.05, 0.04, 0.15, color, { at: [0, 0.075, 0] });
    solid.tube(0.054, 0.054, 0.03, CREAM, { at: [0, 0.16, 0] });
    eyes(solid, 0.09, 0.046);
  },
  // 슬리퍼
  (solid, color) => {
    solid.box([0.1, 0.03, 0.19], color, { at: [0, 0.015, 0] }, 0.014);
    solid.tube(0.055, 0.055, 0.1, CREAM, { at: [0, 0.03, 0.04], turn: [0, 0, Math.PI / 2] });
    eyes(solid, 0.06, 0.092, 0.022);
  },
  // 화분
  (solid, color) => {
    solid.tube(0.06, 0.045, 0.09, color, { at: [0, 0.045, 0] });
    solid.tube(0.052, 0.052, 0.01, SOIL, { at: [0, 0.09, 0] });
    solid.ball(0.045, LEAF, { at: [-0.025, 0.14, 0], size: [0.7, 1.2, 0.5] });
    solid.ball(0.05, LEAF, { at: [0.03, 0.16, 0], size: [0.7, 1.3, 0.5] });
    eyes(solid, 0.05, 0.054);
  },
  // 이어폰 통
  (solid, color) => {
    solid.box([0.12, 0.09, 0.06], CREAM, { at: [0, 0.05, 0] }, 0.028);
    solid.box([0.124, 0.008, 0.064], color, { at: [0, 0.07, 0] }, 0.003);
    eyes(solid, 0.045, 0.032);
  },
  // 머그잔
  (solid, color) => {
    solid.tube(0.055, 0.05, 0.1, color, { at: [0, 0.05, 0] });
    solid.ring(0.032, 0.011, color, { at: [0.065, 0.05, 0] });
    solid.tube(0.046, 0.046, 0.006, SOIL, { at: [0, 0.1, 0] });
    eyes(solid, 0.055, 0.052);
  },
  // 향초
  (solid, color) => {
    solid.tube(0.055, 0.055, 0.08, CREAM, { at: [0, 0.04, 0] });
    solid.tube(0.058, 0.058, 0.025, color, { at: [0, 0.05, 0] });
    solid.ball(0.016, GOODS[3], { at: [0, 0.11, 0], size: [0.8, 1.6, 0.8] });
    eyes(solid, 0.03, 0.055, 0.024);
  },
  // 양말 한 짝
  (solid, color) => {
    solid.tube(0.038, 0.038, 0.12, color, { at: [0, 0.09, 0] });
    solid.ball(0.042, color, { at: [0.03, 0.035, 0], size: [1.7, 0.85, 1] });
    solid.tube(0.042, 0.042, 0.03, CREAM, { at: [0, 0.15, 0] });
    eyes(solid, 0.1, 0.036, 0.018);
  },
  // 책
  (solid, color) => {
    solid.box([0.13, 0.17, 0.035], color, { at: [0, 0.085, 0] }, 0.008);
    solid.box([0.12, 0.16, 0.026], CREAM, { at: [0.006, 0.085, 0] }, 0.004);
    solid.box([0.13, 0.17, 0.006], color, { at: [0, 0.085, 0.016] }, 0.003);
    eyes(solid, 0.1, 0.022);
  },
  // 스탠드 조명
  (solid, color) => {
    solid.tube(0.05, 0.055, 0.02, CREAM, { at: [0, 0.01, 0] });
    solid.tube(0.01, 0.01, 0.11, CREAM, { at: [0, 0.07, 0] });
    solid.tube(0.035, 0.07, 0.08, color, { at: [0, 0.15, 0] });
    eyes(solid, 0.14, 0.06, 0.022);
  },
  // 곰 인형
  (solid, color) => {
    solid.ball(0.06, color, { at: [0, 0.06, 0], size: [1, 0.95, 0.9] });
    solid.ball(0.055, color, { at: [0, 0.15, 0] });
    solid.ball(0.02, color, { at: [-0.045, 0.195, 0] });
    solid.ball(0.02, color, { at: [0.045, 0.195, 0] });
    solid.ball(0.022, CREAM, { at: [0, 0.14, 0.045] });
    eyes(solid, 0.165, 0.045, 0.022);
  },
];
