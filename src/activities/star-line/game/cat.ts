import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import { CAT, CAT_BELLY, CAT_STRIPE, EYE } from "./palette";
import { WALL_TOP, WALL_Z } from "./roof";
import { Solid, toyMaterial } from "./solid";

// 짝: 난간 위에 앉아 같이 하늘을 보는 치즈 고양이. 등을 보이고 앉아 고개로 별을 따라가고,
// 별똥별이 지나가면 앞발을 휘젓고, 별자리가 뜨면 꼬리를 세우고, 손을 놓치면 귀를 접고 돌아본다

/** 고양이의 기분: 구경 · 앞발 휘젓기 · 신남 · 움찔 · 잠 */
export type CatAct = "watch" | "swat" | "happy" | "flinch" | "sleep";

/** 이번 프레임. look: 눈길이 가는 좌우(-1..1) */
export interface CatFrame {
  dt: number;
  act: CatAct;
  look: number;
}

/** 난간 위의 고양이 */
export class Cat {
  readonly root = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly tail = new THREE.Group();
  private readonly paw = new THREE.Group();
  private readonly parts: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = [];
  private readonly look = toyMaterial(0.55);
  private time = 0;
  private turn = 0;
  private droop = 0;
  private reach = 0;
  private perk = 0;

  constructor() {
    const body = this.build(buildBody),
      head = this.build(buildHead),
      tail = this.build(buildTail),
      paw = this.build(buildPaw);
    this.head.add(head);
    this.head.position.set(0, 0.36, -0.02);
    this.tail.add(tail);
    this.tail.position.set(0.02, 0.05, 0.17);
    this.paw.add(paw);
    this.paw.position.set(-0.11, 0.24, -0.08);
    this.root.add(body, this.head, this.tail, this.paw);
    this.root.position.set(0.55, WALL_TOP + 0.07, WALL_Z);
    this.root.scale.setScalar(1.25);
    this.update({ dt: 0, act: "watch", look: 0 });
  }

  /** 한 프레임 */
  update({ dt, act, look }: CatFrame) {
    this.time += dt;
    const { time } = this;
    const isAsleep = act === "sleep";
    this.turn += (look * 0.7 - this.turn) * ease(4, dt);
    this.droop += (Number(act === "flinch" || isAsleep) - this.droop) * ease(9, dt);
    this.reach += (Number(act === "swat") - this.reach) * ease(14, dt);
    this.perk += (Number(act === "happy") - this.perk) * ease(8, dt);
    const hop = Math.abs(Math.sin(time * 11)) * 0.05 * this.perk;
    this.root.position.y = WALL_TOP + 0.07 + hop;
    // 고개: 별을 따라 돌리고 젖힌다. 움찔하면 사람 쪽을 돌아보고, 자면 떨군다
    const back = isAsleep ? 0 : this.droop * 1.9;
    this.head.rotation.set(-0.5 + this.droop * 0.75, this.turn - back, Math.sin(time * 1.7) * 0.05);
    this.head.position.y = 0.36 - this.droop * 0.05;
    // 꼬리: 느긋하게 흔들다가 신나면 바짝 세워 떤다
    const sway = Math.sin(time * (2.2 + this.perk * 12)) * (0.45 - this.perk * 0.25);
    this.tail.rotation.set(-this.perk * 1.1, 0, sway);
    // 앞발: 별똥별을 잡으려고 머리 위로 휘젓는다
    const swipe = Math.sin(time * 19) * 0.5 * this.reach;
    this.paw.rotation.set(-2.5 * this.reach, 0, swipe);
    this.paw.scale.setScalar(0.3 + 0.7 * this.reach);
  }

  /** 치운다 */
  dispose() {
    this.root.removeFromParent();
    for (const part of this.parts) part.geometry.dispose();
    this.look.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private build(shape: (solid: Solid) => void): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
    const solid = new Solid();
    shape(solid);
    const mesh = solid.mesh(this.look);
    this.parts.push(mesh);
    return mesh;
  }
}

/* ─── 내부 ─────────────────────────── */

// 앉은 몸: 물방울처럼 아래가 통통하고, 등에 줄무늬(등이 +z, 카메라 쪽)
function buildBody(solid: Solid) {
  solid.ball(0.19, CAT, { at: [0, 0.16, 0.02], size: [1, 1.05, 0.95] });
  solid.ball(0.13, CAT, { at: [0, 0.27, -0.01] });
  solid.ball(0.1, CAT_BELLY, { at: [0, 0.14, -0.13], size: [1, 1.2, 0.6] });
  for (const y of [0.14, 0.21, 0.28]) {
    const width = 0.34 - y * 0.5;
    solid.box([width, 0.025, 0.03], CAT_STRIPE, { at: [0, y, 0.19 - (y - 0.14) * 0.36] }, 0.012);
  }
  solid.ball(0.05, CAT_BELLY, { at: [-0.09, 0.03, -0.13] });
  solid.ball(0.05, CAT_BELLY, { at: [0.09, 0.03, -0.13] });
}

// 머리: 뒤통수에 줄무늬, 세모 귀 둘, 앞에는 눈과 주둥이(얼굴은 -z 를 본다)
function buildHead(solid: Solid) {
  solid.ball(0.16, CAT, { size: [1.12, 0.95, 1] });
  for (const side of [-1, 1]) {
    const ear = new THREE.ConeGeometry(0.065, 0.12, 4);
    solid.add(ear, CAT, { at: [side * 0.1, 0.15, 0], turn: [0, 0, -side * 0.25] });
    const inner = new THREE.ConeGeometry(0.035, 0.07, 4);
    solid.add(inner, CAT_BELLY, { at: [side * 0.1, 0.14, -0.025], turn: [0, 0, -side * 0.25] });
    solid.ball(0.022, EYE, { at: [side * 0.065, 0.02, -0.148] });
  }
  solid.ball(0.045, CAT_BELLY, { at: [0, -0.04, -0.14], size: [1.3, 0.8, 0.7] });
  for (const x of [-0.05, 0, 0.05])
    solid.box([0.022, 0.09, 0.03], CAT_STRIPE, { at: [x, 0.09, 0.115], turn: [0.6, 0, 0] }, 0.01);
}

// 꼬리: 뒤로 늘어져 끝이 말려 올라간다
function buildTail(solid: Solid) {
  const joints: readonly (readonly [number, number, number])[] = [
    [0, 0, 0.03],
    [0, -0.01, 0.09],
    [0.01, 0.01, 0.15],
    [0.02, 0.05, 0.2],
    [0.02, 0.11, 0.22],
  ];
  joints.forEach(([x, y, z], i) => {
    const color = i % 2 === 0 ? CAT : CAT_STRIPE;
    solid.ball(0.042, color, { at: [x, y, z] });
  });
}

// 앞발: 어깨에서 뻗는 짧은 팔과 흰 발
function buildPaw(solid: Solid) {
  solid.tube(0.035, 0.04, 0.2, CAT, { at: [0, -0.1, 0] });
  solid.ball(0.05, CAT_BELLY, { at: [0, -0.21, 0] });
}
