import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig } from "@/lib/avatar/rig-body";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { PHONE, PHONE_SCREEN } from "./palette";
import { BODY_SCALE } from "./rules";
import type { Lump } from "./solid";
import { scrap, Solid, toyMaterial } from "./solid";

// 내 아바타: 차 꽁무니에 두 손을 대고 서 있다가, 손가락이 끄는 만큼 두 발로 번갈아 땅을 디디며 밀고, 굴러간 차를 쫓아 뛰고,
// 쿵 하면 놀라 엉덩방아를 찧고, 전화가 오면 받고, 길이 뚫리면 내 차 곁을 같이 뛰어 나가 손을 흔든다. 몸짓은 뼈를 직접 돌려 만든다

/** 늘 하고 있는 몸짓: 서 있기 · 차에 어깨 대기 · 밀며 달리기 · 뒤로 당기기 · 뛰기 · 전화 받기 · 손 흔들기 */
export type HeroBase = "stand" | "brace" | "push" | "pull" | "jog" | "phone" | "wave";
/** 한 번 하고 마는 몸짓: 엉덩방아 · 고깔 차 넣기 */
export type HeroPunch = "flop" | "kick";
type HeroAct = HeroBase | HeroPunch;

/** 자세 하나(라디안). lean + 는 앞으로 숙이기, 팔다리의 + 는 앞으로 뻗기 */
interface Pose {
  lean: number;
  /** 허리를 앞으로 굽히는 각(다리는 그대로 선다) */
  bend: number;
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
  stand: { lean: 0, bend: 0, pivot: 1, lift: 0, thigh: 0, knee: 0, kick: 0, reach: 0.2, drop: 1.2, elbow: 0.3, head: 0.05, call: 0 }, // prettier-ignore
  brace: { lean: 0.1, bend: 0.45, pivot: 1, lift: 0, thigh: 0.14, knee: -0.24, kick: 0, reach: 1.45, drop: 1.34, elbow: 0.04, head: 0.55, call: 0 }, // prettier-ignore
  push: { lean: 0.16, bend: 0.62, pivot: 1, lift: 0, thigh: 0.18, knee: -0.36, kick: 0.42, reach: 1.55, drop: 1.35, elbow: 0.02, head: 0.75, call: 0 }, // prettier-ignore
  pull: { lean: -0.2, bend: 0, pivot: 1, lift: 0, thigh: 0.14, knee: -0.3, kick: 0.3, reach: 1.4, drop: 1.3, elbow: 0.08, head: 0.05, call: 0 }, // prettier-ignore
  jog: { lean: 0.2, bend: 0.08, pivot: 1, lift: 0, thigh: 0.15, knee: -0.4, kick: 0.6, reach: 0.6, drop: 1.2, elbow: 1, head: 0.15, call: 0 }, // prettier-ignore
  kick: { lean: -0.15, bend: 0, pivot: 1, lift: 0, thigh: 0.75, knee: -0.2, kick: 0.5, reach: 0, drop: 0.8, elbow: 0.3, head: 0.3, call: 0 }, // prettier-ignore
  flop: { lean: -0.2, bend: 0, pivot: 0, lift: -0.4, thigh: 1.45, knee: -0.05, kick: 0, reach: -0.5, drop: 0.85, elbow: 0.1, head: -0.2, call: 0 }, // prettier-ignore
  phone: { lean: -0.05, bend: 0, pivot: 1, lift: 0, thigh: 0, knee: 0, kick: 0, reach: 0.1, drop: 1.15, elbow: 0.2, head: 0.1, call: 1 }, // prettier-ignore
  wave: { lean: 0, bend: 0, pivot: 0, lift: 0, thigh: 0, knee: 0, kick: 0, reach: 0.1, drop: -1.1, elbow: 0.2, head: 0.12, call: 0 }, // prettier-ignore
};
const PARTS = Object.keys(POSES.stand) as (keyof Pose)[];

/** 귀에 전화를 댄 오른팔: 앞으로 든 각·옆으로 내린 각·팔꿈치 */
const CALL_ARM = { reach: 0.2, drop: -0.8, elbow: 0.9 };
/** 출구 쪽을 보되 옆의 카메라로 어깨를 연 각(얼굴 옆선이 보인다) · 밀지 않을 때 몸을 더 여는 각(얼굴이 보인다) · 엉덩방아와 전화 때 카메라 쪽으로 돌아앉는 각 */
const AHEAD = Math.PI - 0.3,
  OPEN = Math.PI - 1.05,
  TURNED = 1.25;
/** 위에서 떨어져 놓일 때의 높이(m)와 빠르기(m/초²) */
const DROP_FROM = 7,
  GRAVITY = 42;
/** 걸음의 박자(라디안/초): 뛸 때 · 차를 밀고 당길 때(무거운 걸음) */
const RUN_BEAT = 17,
  PUSH_BEAT = 11;
/** 키 큰 차를 밀 때 허리 굽힘을 이만큼 던다(0..1) */
const TALL_BEND = 0.6;
/** 손목에서 손바닥까지(m) — 손목을 차의 겉에서 이만큼 뒤에 둔다 · 손을 차에 맞추느라 몸이 옮겨 가는 끝(m) */
const PALM = 0.06 * BODY_SCALE,
  TOUCH_MOST = 0.7;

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
  private readonly joint = new THREE.Vector3();
  /** 손을 댈 차의 겉(마당 안의 z). null 이면 대지 않는다 */
  private rear: number | null = null;
  private grip = 0;
  private isTall = false;
  private upright = 0;
  /** 가만히 섰을 때 발목의 높이(처음 한 번 잰다) */
  private ankle: number | null = null;
  private stride = 0;
  private base: HeroBase = "brace";
  private punched: HeroPunch | null = null;
  private punchLeft = 0;
  private punchWhole = 1;
  private facing = AHEAD;
  private gaze: number | null = null;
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

  /** 두 손을 댈 차 꽁무니의 겉(마당 안의 z). null 이면 손을 대지 않는다. 키 큰 차(버스)면 허리를 덜 굽힌다(머리가 차에 닿지 않게) */
  touch(rear: number | null, isTall = false) {
    this.rear = rear;
    this.isTall = isTall;
  }

  /** 몸이 차지하는 네모(세계)를 box 에 — 보이는 살갗의 점을 하나하나 잰다(읽기 창이 쓴다, 느리다) */
  measure(box: THREE.Box3): THREE.Box3 {
    box.makeEmpty();
    this.root.updateMatrixWorld(true);
    this.root.traverseVisible((part) => {
      if (part instanceof THREE.Mesh) box.expandByObject(part, true);
    });
    return box;
  }

  /** 늘 하고 있을 몸짓 */
  setBase(base: HeroBase) {
    this.base = base;
  }

  /** 그 각으로 돌아선다(끝 장면에서 카메라를 본다). null 이면 몸짓에 맡긴다 */
  look(angle: number | null) {
    this.gaze = angle;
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
    const isHeavy = this.act === "push" || this.act === "pull" || this.act === "brace";
    this.stride += dt * (isHeavy ? PUSH_BEAT : RUN_BEAT);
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
      isResting = act === "stand" || act === "brace",
      ahead = isResting ? OPEN : AHEAD,
      usual = isTurned ? TURNED : ahead,
      wanted = this.gaze ?? usual;
    this.facing += (wanted - this.facing) * ease(12, dt);
    this.place();
    const { rig } = this.actor;
    if (!rig) return;
    this.actor.hideBoard();
    const { hand } = rig.worn;
    if (hand) hand.visible = false;
    this.calibrate(rig);
    this.pose(rig);
    this.settle(rig, dt);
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

  // 몸을 놓는다: 엉덩방아는 뒤로 밀려나며 통 튄다
  private place() {
    const { root, tilt, now, act } = this,
      spent = 1 - this.punchLeft / this.punchWhole;
    let along = 0,
      lift = 0;
    if (act === "flop") {
      const quick = spent * 5,
        slid = spent * 6,
        early = Math.min(1, quick) * Math.PI;
      along = -0.45 * Math.min(1, slid);
      lift = Math.sin(early) * 0.22;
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
      beat = this.stride,
      kick = Math.sin(beat) * now.kick,
      breathPhase = time * 2.4,
      breath = Math.sin(breathPhase) * 0.03;
    poseBone(rig, "Hips", 0, 0);
    const bent = now.bend * (1 - this.upright * TALL_BEND),
      spine = breath - bent;
    poseBone(rig, "Spine01", spine, 0);
    poseBone(rig, "neck", 0, 0);
    // 전화를 받으면 고개를 갸웃한다
    const tip = now.call * 0.22 * rig.leftDir,
      nod = now.head + breath;
    poseBone(rig, "Head", nod, tip);
    const isSeated = this.act === "flop",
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
    // 발바닥은 땅과 나란히 둔다(다리가 기운 만큼 발목을 되돌린다)
    const leftSole = isSeated ? 0 : now.lean - leftThigh - leftKnee,
      rightSole = isSeated ? 0 : now.lean - rightThigh - rightKnee;
    poseBone(rig, "LeftFoot", leftSole, 0);
    poseBone(rig, "RightFoot", rightSole, 0);
    const flapPhase = time * 15,
      flap = this.act === "wave" ? Math.sin(flapPhase) * 0.25 : 0,
      call = now.call,
      rightReach = now.reach + (CALL_ARM.reach - now.reach) * call,
      rightDrop = now.drop + (CALL_ARM.drop - now.drop) * call,
      rightElbow = now.elbow + (CALL_ARM.elbow - now.elbow) * call,
      leftSide = (now.drop + flap) * rig.leftDir,
      rightSide = -(rightDrop - flap) * rig.leftDir;
    const leftReach = now.reach - this.upright * TALL_BEND * now.bend,
      rightReached = rightReach - this.upright * TALL_BEND * now.bend * (1 - call);
    poseBone(rig, "LeftArm", leftReach, leftSide);
    poseBone(rig, "RightArm", rightReached, rightSide);
    poseBone(rig, "LeftForeArm", now.elbow, 0);
    poseBone(rig, "RightForeArm", rightElbow, 0);
    followHand(rig);
  }

  // 가만히 선 몸의 발목 높이를 한 번 잰다(딛는 발을 그 높이에 맞추려고)
  private calibrate(rig: Rig) {
    if (this.ankle !== null) return;
    const { root, tilt } = this;
    for (const name of ["LeftUpLeg", "RightUpLeg", "LeftLeg", "RightLeg", "LeftFoot", "RightFoot"])
      poseBone(rig, name, 0, 0);
    const keptTurn = tilt.rotation.x,
      keptY = tilt.position.y,
      keptZ = tilt.position.z;
    tilt.rotation.x = 0;
    tilt.position.set(0, BODY_CENTER, 0);
    this.ankle = this.lowFoot(rig) - root.position.y;
    tilt.rotation.x = keptTurn;
    tilt.position.set(0, keptY, keptZ);
  }

  // 두 발목 가운데 낮은 쪽의 높이(마당 안)
  private lowFoot(rig: Rig): number {
    const { root, joint } = this;
    let low = Infinity;
    root.updateMatrixWorld(true);
    for (const name of ["LeftFoot", "RightFoot"]) {
      const foot = rig.B[name];
      if (!foot) continue;
      foot.getWorldPosition(joint);
      root.parent?.worldToLocal(joint);
      low = Math.min(low, joint.y);
    }
    return low;
  }

  // 딛는 발을 땅에 붙이고(뜨지도 묻히지도 않게), 미는 손은 차의 겉에 댄다(묻히지 않게) — 몸을 통째로 옮겨 맞춘다
  private settle(rig: Rig, dt: number) {
    const { root, joint } = this,
      isSeated = this.act === "flop",
      isHolding = this.act === "push" || this.act === "brace" || this.act === "pull",
      wanted = this.rear !== null && isHolding ? 1 : 0;
    this.grip += (wanted - this.grip) * ease(12, dt);
    this.upright += ((this.isTall ? 1 : 0) - this.upright) * ease(10, dt);
    if (this.ankle === null || isSeated || !root.parent) return;
    const low = this.lowFoot(rig);
    if (Number.isFinite(low)) root.position.y += this.at.y + this.drop + this.ankle - low;
    if (this.rear === null || this.grip < 0.01) return;
    let front = Infinity;
    for (const name of ["LeftHand", "RightHand"]) {
      const palm = rig.B[name];
      if (!palm) continue;
      palm.getWorldPosition(joint);
      root.parent.worldToLocal(joint);
      front = Math.min(front, joint.z);
    }
    if (!Number.isFinite(front)) return;
    const off = this.rear + PALM - front,
      shift = THREE.MathUtils.clamp(off, -TOUCH_MOST, TOUCH_MOST);
    root.position.z += shift * this.grip;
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
