import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig, SkinPoint } from "@/lib/avatar/rig-body";
import { followHand, handSkinPoints, palmCenter } from "@/lib/avatar/rig-hand";
import { pointArm } from "@/lib/avatar/rig-arm";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";

import { AXE_LONG, Axe } from "./axe";
import { STUMP_TOP } from "./camp";

// 장작 패는 내 아바타: 그루터기 뒤에 서서 누른 쪽으로 폴짝 옮겨 도끼를 내려친다. 옹이에 박히면 낑낑대며 당기고,
// 다람쥐에 놀라면 두 팔을 들고 허둥대고, 다 모으면 도끼를 그루터기에 꽂고 그 위에 앉아 불을 쬔다

/** 몸짓: 패기 · 도끼가 박혀 당기기 · 다람쥐에 놀라기 · 신나기 · 불 앞에 앉기 */
export type HeroAct = "chop" | "stuck" | "scared" | "cheer" | "sit";

/** 이번 프레임 */
export interface HeroFrame {
  dt: number;
  act: HeroAct;
  /** 도끼가 닿을 자리(세계) — 통나무의 꼭대기 */
  target: THREE.Vector3;
}

/** 서는 자리: 그루터기의 비스듬한 뒤(m)와, 누른 쪽으로 옮기는 거리(m) — 통나무 옆에 서야 도끼질이 통나무에 가리지 않는다 */
const STAND_Z = -0.5,
  STEP = 0.56;
/** 통나무 쪽으로 돌아선 각(라디안) */
const TURN = 0.6;
/** 내려치는 데 걸리는 시간·닿은 채 머무는 시간·다시 드는 시간(초) */
const STRIKE = 0.055,
  HOLD = 0.1,
  RECOVER = 0.2;
/** 앉았을 때 그루터기에서 엉덩이까지(m)와 앉는 깊이(m) — 앞 가장자리에 걸터앉아야 종아리가 그루터기 앞으로 내려온다 */
const SEAT = 0.27,
  SEAT_Z = 0.3;

/** 내 아바타와 도끼 */
export class Hero {
  readonly root: THREE.Group;
  readonly axe = new Axe();
  /** 머리 위(세계의 자리) — 말풍선이 뜨는 곳 */
  readonly crown = new THREE.Vector3();
  private readonly palms: readonly [SkinPoint[], SkinPoint[]];
  private readonly grip = new THREE.Vector3();
  private readonly palm = new THREE.Vector3();
  private readonly head = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private readonly raisedHead = new THREE.Vector3();
  private readonly blade = new THREE.Vector3();
  private readonly way = new THREE.Vector3();
  /** 누른 쪽(-1·1)과 지금 선 자리 */
  private side = 1;
  private x = STEP;
  /** 마지막으로 내려친 뒤(초)와 그때 든 정도 */
  private sinceSwing = 9;
  /** 도끼를 든 정도(1 = 머리 위, 0 = 통나무에 닿음) */
  private raise = 0.7;
  private stuck = 0;
  private scared = 0;
  private cheer = 0;
  private sit = 0;
  /** 폴짝 옮길 때의 눌림 */
  private hop = 0;
  private time = 0;

  constructor(private readonly actor: Actor) {
    this.root = actor.root;
    const { rig } = actor;
    this.palms = rig
      ? [handSkinPoints(rig, rig.leftDir), handSkinPoints(rig, -rig.leftDir)]
      : [[], []];
    this.root.position.set(0, 0, STAND_Z);
  }

  /** 누른 쪽에서 내려친다(바로 — 판정과 같은 프레임에 움직이기 시작한다) */
  swing(side: number) {
    if (side !== this.side) this.hop = 1;
    this.side = side;
    this.sinceSwing = 0;
  }

  /** 미리 눌러 뒀다: 그쪽으로 옮겨 도끼를 치켜든다 */
  ready(side: number) {
    if (side !== this.side) this.hop = 1;
    this.side = side;
  }

  /** 처음 자세로(한 번 더) */
  reset() {
    this.side = 1;
    this.x = STEP;
    this.sinceSwing = 9;
    this.raise = 0.7;
    this.stuck = 0;
    this.scared = 0;
    this.cheer = 0;
    this.sit = 0;
  }

  /** 한 프레임 */
  update({ dt, act, target }: HeroFrame) {
    this.time += dt;
    this.sinceSwing += dt;
    this.hop *= 1 - ease(14, dt);
    this.stuck += (Number(act === "stuck") - this.stuck) * ease(20, dt);
    this.scared += (Number(act === "scared") - this.scared) * ease(16, dt);
    this.cheer += (Number(act === "cheer") - this.cheer) * ease(9, dt);
    this.sit += (Number(act === "sit") - this.sit) * ease(4.5, dt);
    this.raise = this.raiseNow(act);
    const stand = this.side * STEP * (1 - this.sit);
    this.x += (stand - this.x) * ease(30, dt);
    const { rig } = this.actor;
    if (!rig) return;
    this.actor.hideBoard();
    const { hand } = rig.worn;
    if (hand) hand.visible = false;
    this.place();
    this.pose(rig);
    this.hold(rig, target, act);
  }

  dispose() {
    this.axe.dispose();
    this.actor.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 도끼를 든 정도: 내려치고(0) → 잠깐 머물고 → 다시 든다. 박혀 있는 동안은 내려간 채다
  private raiseNow(act: HeroAct): number {
    if (act === "stuck") return 0;
    const t = this.sinceSwing;
    const rest = 0.72;
    if (t < STRIKE) return rest * (1 - t / STRIKE);
    if (t < STRIKE + HOLD) return 0;
    const back = (t - STRIKE - HOLD) / RECOVER,
      eased = Math.min(1, back);
    // 다시 들 때는 살짝 더 들었다 내려온다
    const swing = eased * Math.PI,
      over = Math.sin(swing) * 0.22;
    return rest * eased + over;
  }

  private place() {
    const { root, sit, hop, cheer, time } = this;
    const { tilt } = this.actor;
    const jumpPhase = time * 10,
      jumpWave = Math.sin(jumpPhase),
      jump = Math.abs(jumpWave) * 0.2 * cheer * (1 - sit);
    const shiverPhase = time * 46,
      shiver = Math.sin(shiverPhase) * 0.02 * this.scared;
    // 앉으러 갈 때는 그루터기 위로 올라선다
    const z = STAND_Z + (SEAT_Z - STAND_Z) * sit,
      y = STUMP_TOP * sit;
    const x = this.x + shiver,
      lifted = y + hop * 0.1;
    root.position.set(x, lifted, z);
    const inward = -(this.x / STEP) * TURN;
    root.rotation.y = inward * (1 - sit);
    const struck = this.sinceSwing / (STRIKE + HOLD),
      strike = 1 - Math.min(1, struck),
      squash = hop * 0.14 + strike * 0.1 * (1 - sit);
    const hips = BODY_CENTER + (SEAT - BODY_CENTER) * sit;
    tilt.position.y = hips * (1 - squash * 0.5) + jump;
    const wide = 1 + squash * 0.5,
      tall = 1 - squash;
    tilt.scale.set(wide, tall, wide);
  }

  private pose(rig: Rig) {
    const { raise, stuck, scared, cheer, sit, time, side } = this;
    const cheering = cheer * (1 - sit),
      up = Math.max(scared, cheering);
    const breathPhase = time * 2.4,
      breath = Math.sin(breathPhase) * 0.03;
    const tugPhase = time * 13,
      tug = Math.sin(tugPhase) * stuck;
    // 몸통: 내려칠 때 앞으로 숙이고, 박히면 뒤로 젖혀 당긴다
    const chopLean = -0.3 * (1 - raise) + 0.1 * raise,
      lean = chopLean * (1 - up) * (1 - sit) + 0.28 * stuck + tug * 0.08 - 0.12 * sit;
    const sway = -side * 0.08 * (1 - up) * (1 - sit);
    poseBone(rig, "Hips", lean, sway);
    const spine = breath + lean * 0.4;
    poseBone(rig, "Spine01", spine, sway);
    poseBone(rig, "neck", 0, 0);
    // 숙여 내려칠 때도 얼굴은 들어 화면을 본다(큰 머리가 얼굴을 가리지 않게)
    const nod = 0.3 * (1 - raise) * (1 - up) + 0.3 * up - 0.1 * sit;
    poseBone(rig, "Head", nod, 0);
    this.poseLegs(rig);
    // 팔: 두 손을 가슴 앞에 모아 들었다가(raise) 앞 아래로 내려친다. 놀라거나 신나면 위로 들고 흔들고, 앉으면 불 쪽으로 내민다
    const wavePhase = time * 16,
      wave = Math.sin(wavePhase) * 0.3 * up;
    const busy = (1 - up) * (1 - sit),
      seated = sit * (1 - up);
    const chopHeight = 0.05 * raise - 0.8 * (1 - raise) - tug * 0.1,
      height = chopHeight * busy + 1 * up - 0.3 * seated,
      forward = 1 * busy + 0.15 * up + 1 * seated,
      apart = -0.42 * busy + 0.55 * up - 0.1 * seated,
      bend = (0.2 + 0.4 * raise) * busy + 0.2 * up + 0.35 * seated;
    const leftAcross = apart + wave,
      rightAcross = wave - apart;
    this.way.set(leftAcross, height, forward);
    pointArm(rig, "left", this.way, bend);
    this.way.set(rightAcross, height, forward);
    pointArm(rig, "right", this.way, bend);
    followHand(rig);
  }

  private poseLegs(rig: Rig) {
    const { sit, stuck, cheer, time, raise } = this;
    const kickPhase = time * 10,
      kick = Math.sin(kickPhase) * cheer * (1 - sit);
    const brace = 0.25 * stuck + 0.12 * (1 - raise) * (1 - sit),
      thigh = 1.3 * sit + brace,
      knee = -1.15 * sit - brace * 1.6;
    const spread = 0.12 * rig.leftDir * (1 - sit);
    const leftThigh = thigh + kick * 0.3,
      rightThigh = thigh - kick * 0.3;
    poseBone(rig, "LeftUpLeg", leftThigh, spread);
    poseBone(rig, "RightUpLeg", rightThigh, -spread);
    poseBone(rig, "LeftLeg", knee, 0);
    poseBone(rig, "RightLeg", knee, 0);
    const foot = 0.15 * sit;
    poseBone(rig, "LeftFoot", foot, 0);
    poseBone(rig, "RightFoot", foot, 0);
  }

  // 도끼를 두 손에: 들었을 때는 손에서 위(조금 뒤)로 뻗고, 내려칠수록 날이 통나무에 가 닿는다
  private hold(rig: Rig, target: THREE.Vector3, act: HeroAct) {
    this.root.updateMatrixWorld(true);
    this.grip.set(0, 0, 0);
    for (const points of this.palms) {
      if (points.length === 0) continue;
      palmCenter(rig, points, this.palm).applyMatrix4(rig.av.matrixWorld);
      this.grip.addScaledVector(this.palm, 0.5);
    }
    rig.B.Head.getWorldPosition(this.crown);
    this.crown.y += 0.55;
    const { axe } = this;
    const isPlanted = act === "cheer" || act === "sit";
    if (isPlanted) {
      // 다 팼다 — 도끼는 그루터기 뒤 바닥에 꽂아 둔다
      this.head.set(0.74, 0.1, -0.62);
      this.along.set(-0.3, -1, 0.1);
      axe.aim(this.head, this.along);
      return;
    }
    const lift = THREE.MathUtils.clamp(this.raise, 0, 1),
      hit = 1 - lift;
    // 치켜든 도끼는 누른 쪽 어깨 너머로 비스듬히 선다 — 큰 머리에 가리지 않고, 어느 쪽에서 칠지도 보인다
    const outward = this.side * 0.92,
      reach = AXE_LONG * 0.8;
    this.along.set(outward, 0.36, 0.2).normalize();
    this.raisedHead.copy(this.grip).addScaledVector(this.along, reach);
    // 날은 통나무 꼭대기의 누른 쪽 가장자리에 박힌다
    this.blade.copy(target);
    this.blade.x += this.side * 0.08;
    this.blade.y += 0.04;
    const sunk = hit * hit;
    this.head.copy(this.raisedHead).lerp(this.blade, sunk);
    // 닿을 때는 손에서 날 쪽을 가리킨다
    this.palm.copy(this.blade).sub(this.grip);
    this.palm.normalize();
    this.along.lerp(this.palm, hit).normalize();
    axe.aim(this.head, this.along);
  }
}
