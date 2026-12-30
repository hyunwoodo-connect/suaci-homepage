import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { Solid, toyMaterial } from "@/lib/game-kit/solid";

import { CAT, CAT_BELLY, CAT_STRIPE, EYE } from "./palette";
import { WALL_TOP, WALL_Z } from "./roof";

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

/** 난간 위에 앉은 높이(m) */
const SEAT_Y = WALL_TOP + 0.07;

/** 앉는 자리(난간의 왼쪽 — 세로 화면 · 눕힌 화면에서는 사람을 비켜 조금 오른쪽)와 돌아앉은 각 — 얼굴이 반쯤 카메라를 본다 */
const HOME_TALL = -1.05,
  HOME_WIDE = -0.2,
  FACING = -2.5;
/** 몸의 크기 */
const SIZE = 1.1;
/** 별을 치러 뛰어올랐다 돌아오는 시간(초) · 그 가운데 별에 닿는 때(0..1) */
export const LEAP_SECONDS = 0.9,
  LEAP_HIT = 0.5;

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
  /** 뛰어오르는 중: 가는 곳과 지난 정도(0..1). 안 뛰면 null */
  private leapTo: THREE.Vector3 | null = null;
  private leapT = 0;
  private readonly home = new THREE.Vector3(HOME_TALL, SEAT_Y, WALL_Z);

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
    this.root.position.copy(this.home);
    this.root.rotation.y = FACING;
    this.root.scale.setScalar(SIZE);
    this.update({ dt: 0, act: "watch", look: 0 });
  }

  /** 화면이 서 있나 누웠나에 맞춰 앉는 자리를 옮긴다 */
  face(isWide: boolean) {
    this.home.x = isWide ? HOME_WIDE : HOME_TALL;
  }

  /** 난간에서 그 자리(세계)로 뛰어올라 앞발로 치고 돌아온다 */
  leap(to: THREE.Vector3) {
    this.leapTo = to.clone();
    this.leapT = 0;
  }

  /** 한 프레임 */
  update({ dt, act, look }: CatFrame) {
    this.time += dt;
    const { time } = this;
    if (this.leapTo) this.leapT += dt / LEAP_SECONDS;
    if (this.leapT >= 1) this.leapTo = null;
    const isLeaping = this.leapTo !== null;
    const isAsleep = act === "sleep";
    this.turn += (look * 0.7 - this.turn) * ease(4, dt);
    this.droop += (Number(act === "flinch" || isAsleep) - this.droop) * ease(9, dt);
    this.reach += (Number(act === "swat" || isLeaping) - this.reach) * ease(14, dt);
    this.perk += (Number(act === "happy") - this.perk) * ease(8, dt);
    const hopPhase = time * 11,
      hopWave = Math.sin(hopPhase),
      hop = Math.abs(hopWave) * 0.05 * this.perk;
    this.root.position.copy(this.home);
    this.root.position.y += hop;
    // 뛰어오른다: 별 바로 아래까지 갔다가 난간으로 돌아온다. 몸을 쭉 늘인다
    const swing = this.leapT * Math.PI,
      arc = isLeaping ? Math.sin(swing) : 0,
      tall = SIZE * (1 + 0.35 * arc);
    if (this.leapTo) this.root.position.lerp(this.leapTo, arc);
    this.root.scale.set(SIZE, tall, SIZE);
    this.root.rotation.z = arc * 0.35;
    // 고개: 별을 따라 돌리고 젖힌다. 움찔하면 사람 쪽을 돌아보고, 자면 떨군다
    const back = isAsleep ? 0 : this.droop * 1.9,
      nod = -0.5 + this.droop * 0.75,
      turn = this.turn - back,
      tiltPhase = time * 1.7,
      tilt = Math.sin(tiltPhase) * 0.05;
    this.head.rotation.set(nod, turn, tilt);
    this.head.position.y = 0.36 - this.droop * 0.05;
    // 꼬리: 느긋하게 흔들다가 신나면 바짝 세워 떤다
    const swayPhase = time * (2.2 + this.perk * 12),
      sway = Math.sin(swayPhase) * (0.45 - this.perk * 0.25),
      raise = -this.perk * 1.1;
    this.tail.rotation.set(raise, 0, sway);
    // 앞발: 별똥별을 잡으려고 머리 위로 휘젓는다
    const swipePhase = time * 19,
      swipe = Math.sin(swipePhase) * 0.5 * this.reach,
      lift = -2.5 * this.reach,
      grown = 0.3 + 0.7 * this.reach;
    this.paw.rotation.set(lift, 0, swipe);
    this.paw.scale.setScalar(grown);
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
    const width = 0.34 - y * 0.5,
      z = 0.19 - (y - 0.14) * 0.36;
    solid.box([width, 0.025, 0.03], CAT_STRIPE, { at: [0, y, z] }, 0.012);
  }
  solid.ball(0.05, CAT_BELLY, { at: [-0.09, 0.03, -0.13] });
  solid.ball(0.05, CAT_BELLY, { at: [0.09, 0.03, -0.13] });
}

// 머리: 뒤통수에 줄무늬, 세모 귀 둘, 앞에는 눈과 주둥이(얼굴은 -z 를 본다)
function buildHead(solid: Solid) {
  solid.ball(0.16, CAT, { size: [1.12, 0.95, 1] });
  for (const side of [-1, 1]) {
    const earX = side * 0.1,
      lean = -side * 0.25,
      eyeX = side * 0.065;
    const ear = new THREE.ConeGeometry(0.065, 0.12, 4);
    solid.add(ear, CAT, { at: [earX, 0.15, 0], turn: [0, 0, lean] });
    const inner = new THREE.ConeGeometry(0.035, 0.07, 4);
    solid.add(inner, CAT_BELLY, { at: [earX, 0.14, -0.025], turn: [0, 0, lean] });
    solid.ball(0.022, EYE, { at: [eyeX, 0.02, -0.148] });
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
