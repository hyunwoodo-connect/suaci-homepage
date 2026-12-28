import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig } from "@/lib/avatar/rig-body";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { PHONE, PHONE_SCREEN } from "./palette";
import type { Lump } from "./solid";
import { scrap, Solid, toyMaterial } from "./solid";

// 내 아바타: 차 꽁무니에 어깨를 대고 서 있다가, 쓸면 "으쌰" 하고 밀고, 굴러간 차를 쫓아 뛰고,
// 쿵 하면 놀라 엉덩방아를 찧고, 전화가 오면 받고, 길이 뚫리면 내 차 지붕에 올라타 나간다. 몸짓은 뼈를 직접 돌려 만든다

/** 늘 하고 있는 몸짓: 서 있기 · 차에 어깨 대기 · 힘 모으기(손가락을 댔다) · 뛰기 · 전화 받기 · 지붕에 앉아 가기 · 만세 */
export type HeroBase = "stand" | "brace" | "wind" | "jog" | "phone" | "ride" | "cheer";
/** 한 번 하고 마는 몸짓: 으쌰 밀기 · 헛심 쓰기(꿈쩍 안 한다) · 엉덩방아 · 고깔 차 넣기 */
export type HeroPunch = "heave" | "strain" | "flop" | "kick";
type HeroAct = HeroBase | HeroPunch;

/** 자세 하나(라디안). lean + 는 앞으로 숙이기, 팔다리의 + 는 앞으로 뻗기 */
interface Pose {
  lean: number;
  /** 발밑을 축으로 기울이나(1) 몸 가운데를 축으로 기울이나(0) */
  pivot: number;
  /** 몸을 들거나 내리는 만큼(m) */
  lift: number;
  thigh: number;
  knee: number;
  /** 두 다리가 번갈아 구르는 정도 */
  kick: number;
  /** 팔을 앞으로 뻗는 각·몸 옆으로 내리는 각(음수면 든다)·팔꿈치 */
  reach: number;
  drop: number;
  elbow: number;
  head: number;
  /** 오른손을 귀에 대는 정도(0..1) */
  call: number;
}

const POSES: Readonly<Record<HeroAct, Pose>> = {
  stand: { lean: 0, pivot: 1, lift: 0, thigh: 0, knee: 0, kick: 0, reach: 0.2, drop: 1.2, elbow: 0.3, head: 0.05, call: 0 }, // prettier-ignore
  brace: { lean: 0.42, pivot: 1, lift: 0, thigh: 0.1, knee: -0.2, kick: 0, reach: 1.35, drop: 1.3, elbow: 0.35, head: 0.25, call: 0 }, // prettier-ignore
  wind: { lean: 0.2, pivot: 1, lift: -0.12, thigh: 0.45, knee: -0.7, kick: 0, reach: 1.1, drop: 1.25, elbow: 0.9, head: 0.1, call: 0 }, // prettier-ignore
  jog: { lean: 0.3, pivot: 1, lift: 0, thigh: 0.15, knee: -0.45, kick: 0.85, reach: 0.6, drop: 1.2, elbow: 1, head: 0.15, call: 0 }, // prettier-ignore
  heave: { lean: 0.78, pivot: 1, lift: 0, thigh: 0.2, knee: -0.3, kick: 0.6, reach: 1.55, drop: 1.32, elbow: 0.02, head: 0.45, call: 0 }, // prettier-ignore
  strain: { lean: 0.9, pivot: 1, lift: 0, thigh: 0.2, knee: -0.4, kick: 1, reach: 1.5, drop: 1.32, elbow: 0.3, head: 0.5, call: 0 }, // prettier-ignore
  kick: { lean: -0.15, pivot: 1, lift: 0, thigh: 0.75, knee: -0.2, kick: 0.5, reach: 0, drop: 0.8, elbow: 0.3, head: 0.3, call: 0 }, // prettier-ignore
  flop: { lean: -0.2, pivot: 0, lift: -0.4, thigh: 1.45, knee: -0.05, kick: 0, reach: -0.5, drop: 0.85, elbow: 0.1, head: -0.2, call: 0 }, // prettier-ignore
  phone: { lean: -0.05, pivot: 1, lift: 0, thigh: 0, knee: 0, kick: 0, reach: 0.1, drop: 1.15, elbow: 0.2, head: 0.1, call: 1 }, // prettier-ignore
  ride: { lean: -0.1, pivot: 0, lift: -0.4, thigh: 1.4, knee: -0.2, kick: 0.12, reach: 0.9, drop: 1.25, elbow: 0.2, head: 0.1, call: 0 }, // prettier-ignore
  cheer: { lean: 0, pivot: 0, lift: -0.4, thigh: 1.4, knee: -0.2, kick: 0.2, reach: 0.1, drop: -1.1, elbow: 0.2, head: 0.15, call: 0 }, // prettier-ignore
};
const PARTS = Object.keys(POSES.stand) as (keyof Pose)[];

/** 귀에 전화를 댄 오른팔: 앞으로 든 각·옆으로 내린 각·팔꿈치 */
const CALL_ARM = { reach: 0.2, drop: -0.8, elbow: 0.9 };
/** 몸의 크기(장난감 차보다 머리 하나 큰 사람) */
export const BODY_SCALE = 1.3;
/** 출구 쪽을 보는 각 · 엉덩방아와 전화 때 카메라 쪽으로 돌아앉는 각(얼굴이 보인다) */
const AHEAD = Math.PI,
  TURNED = 0.75;
/** 으쌰 하며 따라 나가는 거리(m) */
const LUNGE = 0.3;
/** 위에서 떨어져 놓일 때의 높이(m)와 빠르기(m/초²) */
const DROP_FROM = 7,
  GRAVITY = 42;

/** 내 아바타 */
export class Hero {
  readonly root: THREE.Group;
  /** 머리 위(마당 안의 자리) — 말풍선이 여기 뜬다 */
  readonly head = new THREE.Vector3();
  private readonly tilt: THREE.Group;
  private readonly phone: Lump;
  private readonly now: Pose = { ...POSES.stand };
  private readonly at = new THREE.Vector3();
  private readonly hand = new THREE.Vector3();
  private base: HeroBase = "brace";
  private punched: HeroPunch | null = null;
  private punchLeft = 0;
  private punchWhole = 1;
  private facing = AHEAD;
  private drop = 0;
  private dropSpeed = 0;
  private squash = 0;
  private time = 0;

  constructor(private readonly actor: Actor) {
    this.root = actor.root;
    this.tilt = actor.tilt;
    this.root.scale.setScalar(BODY_SCALE);
    this.phone = buildPhone();
    this.phone.scale.setScalar(BODY_SCALE);
    this.phone.visible = false;
  }

  /** 전화기(마당에 따로 넣는다 — 손을 따라다닌다) */
  get prop(): THREE.Object3D {
    return this.phone;
  }

  /** 지금 하는 몸짓 */
  get act(): HeroAct {
    return this.punched ?? this.base;
  }

  /** 설 자리(마당 안) */
  moveTo(x: number, y: number, z: number) {
    this.at.set(x, y, z);
  }

  /** 늘 하고 있을 몸짓 */
  setBase(base: HeroBase) {
    this.base = base;
  }

  /** 한 번 하고 마는 몸짓을 seconds 동안 */
  punch(act: HeroPunch, seconds: number) {
    this.punched = act;
    this.punchLeft = seconds;
    this.punchWhole = seconds;
  }

  /** 위에서 떨어져 놓인다(새 날) */
  dropIn() {
    this.punched = null;
    this.facing = AHEAD;
    if (REDUCED_MOTION) return;
    this.drop = DROP_FROM;
    this.dropSpeed = 0;
  }

  /** 한 프레임 */
  update(dt: number) {
    this.time += dt;
    this.punchLeft -= dt;
    if (this.punchLeft <= 0) this.punched = null;
    this.fall(dt);
    const { act } = this,
      target = POSES[act],
      rate = this.punched ? 26 : 14,
      mix = ease(rate, dt);
    for (const part of PARTS) this.now[part] += (target[part] - this.now[part]) * mix;
    this.squash *= 1 - ease(10, dt);
    const isTurned = act === "flop" || act === "phone",
      wanted = isTurned ? TURNED : AHEAD;
    this.facing += (wanted - this.facing) * ease(12, dt);
    this.place();
    const { rig } = this.actor;
    if (!rig) return;
    this.actor.hideBoard();
    const { hand } = rig.worn;
    if (hand) hand.visible = false;
    this.pose(rig);
    this.holdPhone(rig);
  }

  /** 치운다 */
  dispose() {
    scrap(this.phone);
    this.actor.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private fall(dt: number) {
    if (this.drop <= 0) return;
    this.dropSpeed += GRAVITY * dt;
    this.drop -= this.dropSpeed * dt;
    if (this.drop > 0) return;
    this.drop = 0;
    this.squash = 1;
  }

  // 몸을 놓는다: 으쌰 할 때는 차를 따라 나갔다 돌아오고, 엉덩방아는 뒤로 밀려나며 통 튄다
  private place() {
    const { root, tilt, now, act } = this,
      spent = 1 - this.punchLeft / this.punchWhole,
      phase = Math.min(1, spent) * Math.PI,
      swing = Math.sin(phase);
    let along = 0,
      lift = 0;
    if (act === "heave" || act === "strain") along = swing * LUNGE;
    if (act === "flop") {
      const quick = spent * 5,
        slid = spent * 6,
        early = Math.min(1, quick) * Math.PI;
      along = -0.45 * Math.min(1, slid);
      lift = Math.sin(early) * 0.22;
    }
    if (act === "cheer") {
      const hopPhase = this.time * 9,
        wave = Math.sin(hopPhase);
      lift = Math.abs(wave) * 0.16;
    }
    if (REDUCED_MOTION) lift = 0;
    root.position.copy(this.at);
    root.position.z -= along;
    root.position.y += lift + this.drop;
    root.rotation.y = this.facing;
    const upright = Math.cos(now.lean) * now.pivot + (1 - now.pivot),
      centre = BODY_CENTER * upright,
      back = BODY_CENTER * Math.sin(now.lean) * now.pivot,
      flat = 1 - this.squash * 0.2,
      wide = 1 + this.squash * 0.13,
      height = centre + now.lift;
    tilt.rotation.set(now.lean, 0, 0);
    tilt.position.set(0, height, back);
    tilt.scale.set(wide, flat, wide);
    this.head.copy(root.position);
    this.head.y += 1.62 * BODY_SCALE + now.lift;
  }

  private pose(rig: Rig) {
    const { now, time } = this,
      beat = time * 19,
      kick = Math.sin(beat) * now.kick,
      breathPhase = time * 2.4,
      breath = Math.sin(breathPhase) * 0.03;
    poseBone(rig, "Hips", 0, 0);
    poseBone(rig, "Spine01", breath, 0);
    poseBone(rig, "neck", 0, 0);
    // 전화를 받으면 고개를 갸웃한다
    const tip = now.call * 0.22 * rig.leftDir,
      nod = now.head + breath;
    poseBone(rig, "Head", nod, tip);
    const isSeated = this.act === "flop" || this.act === "ride" || this.act === "cheer",
      apart = isSeated ? 0.3 : 0.1,
      leftThigh = now.thigh + kick,
      rightThigh = now.thigh - kick,
      leftOut = -apart * rig.leftDir,
      rightOut = apart * rig.leftDir;
    poseBone(rig, "LeftUpLeg", leftThigh, leftOut);
    poseBone(rig, "RightUpLeg", rightThigh, rightOut);
    const bend = Math.cos(beat) * now.kick,
      leftKnee = now.knee - Math.max(0, bend),
      rightKnee = now.knee - Math.max(0, -bend);
    poseBone(rig, "LeftLeg", leftKnee, 0);
    poseBone(rig, "RightLeg", rightKnee, 0);
    poseBone(rig, "LeftFoot", 0, 0);
    poseBone(rig, "RightFoot", 0, 0);
    const flapPhase = time * 15,
      flap = this.act === "cheer" ? Math.sin(flapPhase) * 0.25 : 0,
      call = now.call,
      rightReach = now.reach + (CALL_ARM.reach - now.reach) * call,
      rightDrop = now.drop + (CALL_ARM.drop - now.drop) * call,
      rightElbow = now.elbow + (CALL_ARM.elbow - now.elbow) * call,
      leftSide = (now.drop + flap) * rig.leftDir,
      rightSide = -(rightDrop - flap) * rig.leftDir;
    poseBone(rig, "LeftArm", now.reach, leftSide);
    poseBone(rig, "RightArm", rightReach, rightSide);
    poseBone(rig, "LeftForeArm", now.elbow, 0);
    poseBone(rig, "RightForeArm", rightElbow, 0);
    followHand(rig);
  }

  // 전화기는 오른손을 따라다닌다(받는 동안만 보인다)
  private holdPhone(rig: Rig) {
    const isShown = this.now.call > 0.4;
    this.phone.visible = isShown;
    if (!isShown) return;
    this.root.updateMatrixWorld(true);
    rig.B.RightHand?.getWorldPosition(this.hand);
    this.phone.position.copy(this.hand);
    this.phone.position.y += 0.06 * BODY_SCALE;
    this.phone.rotation.y = this.facing;
  }
}

/* ─── 내부 ─────────────────────────── */

// 전화기: 둥근 네모에 라임색 화면
function buildPhone(): Lump {
  const solid = new Solid();
  solid.box([0.13, 0.24, 0.035], PHONE, {}, 0.015);
  solid.box([0.1, 0.19, 0.01], PHONE_SCREEN, { at: [0, 0, 0.02] }, 0.004);
  const material = toyMaterial();
  return solid.mesh(material);
}
