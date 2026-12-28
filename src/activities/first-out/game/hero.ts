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
// 쿵 하면 선 채로 뒤로 휘청하고, 전화가 오면 받고, 길이 뚫리면 내 차 곁을 같이 뛰어 나가 손을 흔든다. 몸짓은 뼈를 직접 돌려 만든다

/** 늘 하고 있는 몸짓: 서 있기 · 차에 어깨 대기 · 밀며 달리기 · 뒤로 당기기 · 뛰기 · 전화 받기 · 손 흔들기 */
export type HeroBase = "stand" | "brace" | "push" | "pull" | "jog" | "phone" | "wave";
/** 한 번 하고 마는 몸짓: 뒤로 휘청 · 고깔 차 넣기 */
export type HeroPunch = "reel" | "kick";
/** 몸짓 하나 */
export type HeroAct = HeroBase | HeroPunch;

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
  /** 오른손으로 전화를 얼굴 앞에 드는 정도(0..1) */
  call: number;
  /** 오른손을 가슴 앞에 들어 흔드는 정도(0..1) */
  hi: number;
}

const POSES: Readonly<Record<HeroAct, Pose>> = {
  stand: { lean: 0, bend: 0, pivot: 1, lift: 0, thigh: 0, knee: 0, kick: 0, reach: 0.2, drop: 1.2, elbow: 0.3, head: 0.05, call: 0, hi: 0 }, // prettier-ignore
  brace: { lean: 0.16, bend: 0.26, pivot: 1, lift: 0, thigh: 0.08, knee: -0.16, kick: 0, reach: 0.7, drop: 1.34, elbow: 0.04, head: 0.4, call: 0, hi: 0 }, // prettier-ignore
  push: { lean: 0.22, bend: 0.3, pivot: 1, lift: 0, thigh: 0.1, knee: -0.22, kick: 0.3, reach: 0.7, drop: 1.35, elbow: 0.02, head: 0.5, call: 0, hi: 0 }, // prettier-ignore
  pull: { lean: -0.08, bend: 0.36, pivot: 1, lift: 0, thigh: 0.3, knee: -0.55, kick: 0.2, reach: 0.9, drop: 1.32, elbow: 0.02, head: 0.2, call: 0, hi: 0 }, // prettier-ignore
  jog: { lean: 0.2, bend: 0.08, pivot: 1, lift: 0, thigh: 0.15, knee: -0.4, kick: 0.6, reach: 0.6, drop: 1.2, elbow: 1, head: 0.15, call: 0, hi: 0 }, // prettier-ignore
  kick: { lean: -0.15, bend: 0, pivot: 1, lift: 0, thigh: 0.75, knee: -0.2, kick: 0.5, reach: 0, drop: 0.8, elbow: 0.3, head: 0.3, call: 0, hi: 0 }, // prettier-ignore
  reel: { lean: -0.16, bend: -0.1, pivot: 1, lift: 0, thigh: 0.32, knee: -0.5, kick: 0.22, reach: 0.8, drop: 1.1, elbow: 0.3, head: -0.25, call: 0, hi: 0 }, // prettier-ignore
  phone: { lean: -0.05, bend: 0, pivot: 1, lift: 0, thigh: 0, knee: 0, kick: 0, reach: 0.1, drop: 1.15, elbow: 0.2, head: 0.1, call: 1, hi: 0 }, // prettier-ignore
  wave: { lean: 0, bend: 0, pivot: 1, lift: 0, thigh: 0, knee: 0, kick: 0, reach: 0.15, drop: 1.2, elbow: 0.3, head: 0.12, call: 0, hi: 1 }, // prettier-ignore
};
const PARTS = Object.keys(POSES.stand) as (keyof Pose)[];

/** 전화를 얼굴 앞에 든 오른팔(윗팔은 어깨 아래에 둔다 — 소매가 늘어나지 않는다): 앞으로 든 각·옆으로 내린 각·팔꿈치 */
const CALL_ARM = { reach: 1.05, drop: 1.25, elbow: 1.7 };
/** 손을 흔드는 오른팔: 윗팔은 어깨 아래에 둔 채(소매가 늘어나지 않는다) 팔꿈치를 접어 손만 가슴 앞에 든다 · 흔드는 박자(라디안/초)와 폭 */
// 팔꿈치를 접으면 소매가 조각난다 — 편 팔을 낮게 흔든다
const HI_ARM = { reach: 0.8, drop: 1.25, elbow: 0.04 },
  HI_BEAT = 13,
  HI_SWAY = 0.32;
/** 휘청: 뒤로 밀려났다 돌아오는 거리(m) · 몸이 앞뒤로 흔들리는 폭(라디안)과 횟수 */
const REEL_BACK = 0.4,
  REEL_SWAY = 0.12,
  REEL_TURNS = 2.5;
/** 미는 손이 닿는 높이: 차 키의 이만큼, 이 끝까지(m) · 손 높이를 맞추는 빠르기 · 그 때문에 팔 각이 바뀌는 끝(라디안) */
const HOLD_HIGH = 0.94,
  HOLD_MOST = 1.25,
  HOLD_RATE = 7,
  HOLD_DOWN = -0.4,
  HOLD_UP = 0.6;
/** 출구 쪽을 보되 옆의 카메라로 어깨를 연 각(얼굴 옆선이 보인다) · 밀지 않을 때 몸을 더 여는 각(얼굴이 보인다) · 전화 때 카메라 쪽으로 돌아서는 각 */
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

/** 손을 댈 차의 생김새: 키(m)와, 그 높이에서 차의 겉이 꽁무니 끝보다 들어간 깊이(m) */
export interface Hold {
  tall: number;
  inset(height: number): number;
}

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
  private hold: Hold | null = null;
  private armFix = 0;
  private grip = 0;
  private isTall = false;
  private upright = 0;
  /** 가만히 섰을 때 발목의 높이(처음 한 번 잰다) */
  private ankle: number | null = null;
  private stride = 0;
  private base: HeroBase = "brace";
  private punched: HeroPunch | null = null;
  private pinned: HeroAct | null = null;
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
    return this.pinned ?? this.punched ?? this.base;
  }

  /** 설 자리(마당 안) */
  moveTo(x: number, y: number, z: number) {
    this.at.set(x, y, z);
  }

  /** 두 손을 댈 차 꽁무니의 끝(마당 안의 z)과 그 차의 생김새. null 이면 손을 대지 않는다. 키 큰 차(버스)면 허리를 덜 굽힌다(머리가 차에 닿지 않게) */
  touch(rear: number | null, isTall = false, hold: Hold | null = null) {
    this.rear = rear;
    this.isTall = isTall;
    this.hold = hold;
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

  /** 그 몸짓을 붙박아 둔다(읽기 창이 자세를 찍을 때 쓴다). null 이면 푼다 */
  pin(act: HeroAct | null) {
    this.pinned = act;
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
    const isTurned = act === "phone",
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

  // 몸을 놓는다: 휘청할 때는 선 채로 뒤로 밀려났다가 흔들리며 제자리로 온다
  private place() {
    const { root, tilt, now, act } = this,
      left = this.punchLeft / this.punchWhole,
      done = 1 - left,
      spent = THREE.MathUtils.clamp(done, 0, 1);
    let along = 0,
      sway = 0;
    if (act === "reel" && !REDUCED_MOTION) {
      const half = spent * Math.PI,
        arc = Math.sin(half),
        turns = spent * Math.PI * 2 * REEL_TURNS;
      along = -REEL_BACK * Math.sqrt(arc);
      sway = Math.sin(turns) * REEL_SWAY * (1 - spent);
    }
    root.position.copy(this.at);
    root.position.z -= along;
    root.position.y += this.drop;
    root.rotation.y = this.facing;
    const lean = now.lean + sway,
      upright = Math.cos(lean) * now.pivot + (1 - now.pivot),
      centre = BODY_CENTER * upright,
      back = BODY_CENTER * Math.sin(lean) * now.pivot,
      flat = 1 - this.squash * 0.2,
      wide = 1 + this.squash * 0.13,
      height = centre + now.lift;
    tilt.rotation.set(lean, 0, 0);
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
    const apart = 0.1,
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
    const leftSole = now.lean - leftThigh - leftKnee,
      rightSole = now.lean - rightThigh - rightKnee;
    poseBone(rig, "LeftFoot", leftSole, 0);
    poseBone(rig, "RightFoot", rightSole, 0);
    // 오른팔은 전화를 받거나 손을 흔들 때 따로 논다. 왼팔은 늘 몸짓대로다
    const { call, hi } = now,
      own = 1 - call - hi,
      rightReach = now.reach * own + CALL_ARM.reach * call + HI_ARM.reach * hi,
      rightDrop = now.drop * own + CALL_ARM.drop * call + HI_ARM.drop * hi,
      rightElbow = now.elbow * own + CALL_ARM.elbow * call + HI_ARM.elbow * hi,
      swayPhase = time * HI_BEAT,
      sway = Math.sin(swayPhase) * HI_SWAY * hi,
      leftSide = now.drop * rig.leftDir,
      rightSide = -rightDrop * rig.leftDir,
      // 미는 손은 차의 그 높이에 닿게 팔 각을 맞춘다 · 키 큰 차는 덜 굽힌 만큼 팔도 덜 든다
      held = this.armFix * this.grip - this.upright * TALL_BEND * now.bend,
      leftReach = now.reach + held,
      rightReached = rightReach + held * own;
    poseBone(rig, "LeftArm", leftReach, leftSide);
    poseBone(rig, "RightArm", rightReached, rightSide);
    poseBone(rig, "LeftForeArm", now.elbow, 0);
    const rightBent = rightElbow + sway;
    poseBone(rig, "RightForeArm", rightBent, 0, sway);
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

  // 딛는 발을 땅에 붙이고(뜨지도 묻히지도 않게), 미는 손은 차의 겉에 댄다(뜨지도 묻히지도 않게) — 몸을 통째로 옮기고 팔 각을 맞춘다
  private settle(rig: Rig, dt: number) {
    const { root, joint, hold } = this,
      isHolding = this.act === "push" || this.act === "brace" || this.act === "pull",
      wanted = this.rear !== null && isHolding ? 1 : 0;
    this.grip += (wanted - this.grip) * ease(12, dt);
    this.upright += ((this.isTall ? 1 : 0) - this.upright) * ease(10, dt);
    if (this.ankle === null || !root.parent) return;
    const low = this.lowFoot(rig);
    if (Number.isFinite(low)) root.position.y += this.at.y + this.drop + this.ankle - low;
    if (this.rear === null || this.grip < 0.01) return;
    let front = Infinity,
      high = 0,
      hands = 0;
    root.updateMatrixWorld(true);
    for (const name of ["LeftHand", "RightHand"]) {
      const palm = rig.B[name];
      if (!palm) continue;
      palm.getWorldPosition(joint);
      root.parent.worldToLocal(joint);
      front = Math.min(front, joint.z);
      high += joint.y;
      hands += 1;
    }
    if (!hands) return;
    const height = high / hands - this.at.y,
      // 손이 닿을 높이로 팔을 올리고 내린다(다음 프레임의 몸짓에 실린다)
      reachable = hold ? hold.tall * HOLD_HIGH : height,
      aim = Math.min(reachable, HOLD_MOST),
      fix = this.armFix + (aim - height) * HOLD_RATE * dt;
    this.armFix = THREE.MathUtils.clamp(fix, HOLD_DOWN, HOLD_UP);
    // 그 높이에서 차의 겉은 꽁무니 끝보다 이만큼 들어가 있다
    const inset = hold ? hold.inset(height) : 0,
      off = this.rear - inset + PALM - front,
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
