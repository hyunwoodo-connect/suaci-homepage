import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig } from "@/lib/avatar/rig-body";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Stance } from "./grid";
import { PHONE, PHONE_SCREEN } from "./palette";
import type { Lump } from "./solid";
import { scrap, Solid, toyMaterial } from "./solid";

// 내 아바타: 앞마당에서 기다리다가 차로 폴짝 달려가 어깨로 "으쌰" 밀고 제자리로 돌아오고, 막힌 쪽이면 미끄러져 엉덩방아를 찧고,
// 전화가 오면 받고, 길이 뚫리면 내 차 지붕에 올라타 나간다. 몸짓은 뼈를 직접 돌려 만든다

/** 몸짓: 서 있기 · 달려가기 · 밀기 · 엉덩방아 · 전화 받기 · 지붕에 앉아 가기 · 만세 */
export type HeroAct = "stand" | "dash" | "shove" | "flop" | "phone" | "ride" | "cheer";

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
  dash: { lean: 0.3, pivot: 1, lift: 0, thigh: 0.15, knee: -0.45, kick: 0.85, reach: 0.6, drop: 1.2, elbow: 1, head: 0.15, call: 0 }, // prettier-ignore
  shove: { lean: 0.6, pivot: 1, lift: 0, thigh: 0.2, knee: -0.3, kick: 0.5, reach: 1.5, drop: 1.32, elbow: 0.05, head: 0.4, call: 0 }, // prettier-ignore
  flop: { lean: -0.2, pivot: 0, lift: -0.4, thigh: 1.45, knee: -0.05, kick: 0, reach: -0.5, drop: 0.85, elbow: 0.1, head: -0.2, call: 0 }, // prettier-ignore
  phone: { lean: -0.05, pivot: 1, lift: 0, thigh: 0, knee: 0, kick: 0, reach: 0.1, drop: 1.15, elbow: 0.2, head: 0.1, call: 1 }, // prettier-ignore
  ride: { lean: -0.1, pivot: 0, lift: -0.4, thigh: 1.4, knee: -0.2, kick: 0.12, reach: 0.9, drop: 1.25, elbow: 0.2, head: 0.1, call: 0 }, // prettier-ignore
  cheer: { lean: 0, pivot: 1, lift: 0, thigh: 0.1, knee: -0.2, kick: 0.25, reach: 0.1, drop: -1.1, elbow: 0.2, head: 0.15, call: 0 }, // prettier-ignore
};
const PARTS = Object.keys(POSES.stand) as (keyof Pose)[];

/** 귀에 전화를 댄 오른팔: 앞으로 든 각·옆으로 내린 각·팔꿈치 */
const CALL_ARM = { reach: 0.2, drop: -0.8, elbow: 0.9 };
/** 몸의 크기(장난감 차들 사이의 거인 — 차보다 훨씬 크다) */
const BODY_SCALE = 1.6;
/** 달려가는 시간 · 미는 시간 · 엉덩방아로 앉아 있는 시간(초) */
const DASH_SECONDS = 0.15,
  SHOVE_SECONDS = 0.36,
  FLOP_SECONDS = 0.85;
/** 달려갈 때 뛰어오르는 높이 · 밀며 따라 나가는 거리 · 엉덩방아로 밀려나는 거리(m) */
const LEAP = 0.5,
  LUNGE = 0.34,
  SLIP = 0.3;
/** 밀고 나서 이만큼 지나면 앞마당의 제자리로 폴짝 돌아간다(초) · 돌아가는 시간(초) — 차들을 가리지 않게 */
const GO_HOME_AFTER = 0.35,
  GO_HOME_SECONDS = 0.3;
/** 내 차 뒤에서 기다릴 때 바라보는 쪽(카메라 쪽으로 비스듬히 — 얼굴이 보인다) */
const IDLE_FACING = 0.4;
/** 밀고 나서 이만큼 지나면 다시 카메라 쪽으로 돌아선다(초) */
const TURN_BACK_SECONDS = 0.45;
/** 위에서 떨어져 놓일 때의 높이(m)와 빠르기(m/초²) */
const DROP_FROM = 7,
  GRAVITY = 42;

/** 내 아바타 */
export class Hero {
  readonly root: THREE.Group;
  /** 머리 위(세계의 자리) — 말풍선이 여기 뜬다 */
  readonly head = new THREE.Vector3();
  private readonly tilt: THREE.Group;
  private readonly phone: Lump;
  private readonly now: Pose = { ...POSES.stand };
  private readonly from = new THREE.Vector3();
  private readonly goal = new THREE.Vector3();
  private readonly home = new THREE.Vector3();
  private dashSeconds = DASH_SECONDS;
  private readonly hand = new THREE.Vector3();
  private act: HeroAct = "stand";
  /** 지금 몸짓을 한 시간(초) */
  private since = 0;
  /** 달려가 하려는 것(밀기·엉덩방아). 다 했으면 null */
  private job: "shove" | "flop" | null = null;
  private facing = IDLE_FACING;
  private wantFacing = IDLE_FACING;
  private isCalling = false;
  private isRiding = false;
  private isCheering = false;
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

  /** 전화기(장면에 따로 넣는다 — 손을 따라다닌다) */
  get prop(): THREE.Object3D {
    return this.phone;
  }

  /** 그 자리로 달려가 민다. isFlop 이면 밀다가 미끄러져 엉덩방아를 찧는다 */
  shove(stance: Stance, isFlop: boolean) {
    this.from.copy(this.root.position);
    this.goal.set(stance.x, stance.y, stance.z);
    this.wantFacing = stance.facing;
    this.job = isFlop ? "flop" : "shove";
    this.isRiding = false;
    this.dashSeconds = DASH_SECONDS;
    this.begin("dash");
    if (REDUCED_MOTION) this.root.position.copy(this.goal);
  }

  /** 그 자리에 선다. isDropping 이면 위에서 떨어져 놓인다(새 판) */
  standAt(x: number, z: number, isDropping: boolean) {
    this.goal.set(x, 0, z);
    this.home.copy(this.goal);
    this.from.copy(this.goal);
    this.root.position.copy(this.goal);
    this.wantFacing = IDLE_FACING;
    this.facing = IDLE_FACING;
    this.job = null;
    this.isRiding = false;
    this.isCheering = false;
    this.isCalling = false;
    const falls = isDropping && !REDUCED_MOTION;
    this.drop = falls ? DROP_FROM : 0;
    this.dropSpeed = 0;
    this.begin("stand");
  }

  /** 전화를 받는다·끊는다 */
  setCalling(isCalling: boolean) {
    this.isCalling = isCalling;
  }

  /** 내 차 지붕에 올라탄다(자리는 update 가 받는다). isCheering 이면 지붕에서 만세를 한다 */
  ride(isCheering: boolean) {
    this.isRiding = true;
    this.isCheering = isCheering;
    this.job = null;
    this.dashSeconds = DASH_SECONDS * 1.6;
    this.from.copy(this.root.position);
    this.begin("dash");
  }

  /** 한 프레임. roof: 내 차 지붕(세계의 자리) */
  update(dt: number, roof: THREE.Vector3) {
    this.time += dt;
    this.since += dt;
    this.fall(dt);
    this.step(roof);
    const target = POSES[this.act],
      rate = this.act === "flop" || this.act === "shove" ? 26 : 14,
      mix = ease(rate, dt);
    for (const part of PARTS) this.now[part] += (target[part] - this.now[part]) * mix;
    this.squash *= 1 - ease(10, dt);
    let turn = this.wantFacing - this.facing;
    // 가까운 쪽으로 돈다
    const sine = Math.sin(turn),
      cosine = Math.cos(turn);
    turn = Math.atan2(sine, cosine);
    this.facing += turn * ease(22, dt);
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

  private begin(act: HeroAct) {
    this.act = act;
    this.since = 0;
  }

  private fall(dt: number) {
    if (this.drop <= 0) return;
    this.dropSpeed += GRAVITY * dt;
    this.drop -= this.dropSpeed * dt;
    if (this.drop > 0) return;
    this.drop = 0;
    this.squash = 1;
  }

  // 몸짓의 차례: 달려가기 → 밀기(→ 엉덩방아) → 서기. 차에 탔으면 지붕에 붙어 간다
  private step(roof: THREE.Vector3) {
    if (this.isRiding) {
      this.goal.copy(roof);
      this.wantFacing = Math.PI;
      if (this.act === "dash" && this.since < this.dashSeconds) return;
      const seated = this.isCheering ? "cheer" : "ride";
      if (this.act !== seated) this.begin(seated);
      return;
    }
    const arrived = this.job ? "shove" : "stand";
    if (this.act === "dash" && this.since >= this.dashSeconds) this.begin(arrived);
    const pushed = this.job === "flop" ? SHOVE_SECONDS * 0.4 : SHOVE_SECONDS;
    if (this.act === "shove" && this.since >= pushed) {
      const next = this.job === "flop" ? "flop" : "stand";
      this.job = null;
      this.begin(next);
    }
    if (this.act === "flop" && this.since >= FLOP_SECONDS) this.begin("stand");
    const idle = this.isCalling ? "phone" : "stand",
      isIdle = this.act === "stand" || this.act === "phone";
    // 할 일이 없으면 카메라 쪽으로 돌아선다(얼굴이 보인다)
    if (isIdle && this.since > TURN_BACK_SECONDS) this.wantFacing = IDLE_FACING;
    if (isIdle && this.act !== idle) this.begin(idle);
    const isAway = this.goal.distanceToSquared(this.home) > 0.01;
    if (!isIdle || !isAway || this.since < GO_HOME_AFTER) return;
    this.from.copy(this.root.position);
    this.goal.copy(this.home);
    this.wantFacing = IDLE_FACING;
    this.dashSeconds = GO_HOME_SECONDS;
    this.begin("dash");
  }

  // 몸을 놓는다: 달려가는 동안은 포물선으로, 밀 때는 차를 따라 나가고, 엉덩방아는 뒤로 밀려난다
  private place() {
    const { root, tilt, now, act, since } = this,
      forwardX = Math.sin(this.wantFacing),
      forwardZ = Math.cos(this.wantFacing);
    let along = 0,
      lift = 0;
    if (act === "dash") {
      const ratio = since / this.dashSeconds,
        t = Math.min(1, ratio),
        height = this.dashSeconds > DASH_SECONDS ? LEAP * 2.2 : LEAP;
      root.position.lerpVectors(this.from, this.goal, t);
      const arc = t * Math.PI;
      lift = Math.sin(arc) * height;
    } else root.position.copy(this.goal);
    if (act === "shove") {
      const ratio = since / SHOVE_SECONDS;
      along = Math.min(1, ratio) * LUNGE;
    }
    if (act === "flop") {
      const ratio = since / 0.18,
        slid = Math.min(1, ratio),
        bounced = since / 0.3,
        bouncePhase = Math.min(1, bounced) * Math.PI;
      along = LUNGE * 0.4 - slid * SLIP;
      lift = Math.sin(bouncePhase) * 0.16;
    }
    if (act === "cheer") {
      const hopPhase = this.time * 9;
      const wave = Math.sin(hopPhase);
      lift = Math.abs(wave) * 0.2;
    }
    if (REDUCED_MOTION) lift = 0;
    root.position.x += forwardX * along;
    root.position.z += forwardZ * along;
    root.position.y += lift + this.drop;
    root.rotation.y = this.facing;
    const centre = BODY_CENTER * (Math.cos(now.lean) * now.pivot + (1 - now.pivot)),
      back = BODY_CENTER * Math.sin(now.lean) * now.pivot,
      flat = 1 - this.squash * 0.2,
      wide = 1 + this.squash * 0.13;
    tilt.rotation.set(now.lean, 0, 0);
    const height = centre + now.lift;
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
    const apart = this.act === "flop" || this.act === "ride" ? 0.3 : 0.1,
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
