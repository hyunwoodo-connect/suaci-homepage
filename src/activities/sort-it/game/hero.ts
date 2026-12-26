import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig } from "@/lib/avatar/rig-body";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Dir } from "./items";

// 분리수거하는 내 아바타: 네 통 한가운데 서서 두 손으로 물건을 들고 있다가, 민 쪽으로 온몸을 써서 던진다.
// 다음 물건은 머리에 이고 있다. 통이 뱉으면 움찔하고, 이어 맞히면 들썩이고, 다 비우면 만세를 한다

/** 몸짓의 바탕: 들고 서 있기 · 만세 · 놀라 굳기 · 팔을 떨구고 발 앞을 내려다보기(새 택배) */
export type HeroAct = "hold" | "cheer" | "frozen" | "stare";

/** 서 있는 몸의 크기 — 통들 사이에서 주인공으로 보이게 */
const BODY_SCALE = 1.3;
/** 두 손이 물건을 드는 자리(발밑 기준, m) */
const GRIP = new THREE.Vector3(0, 0.84, 0.62);
/** 던지는 몸짓이 풀리는 빠르기(초당) */
const FLING_FADE = 5.5;

/** 던지는 쪽으로 몸이 쏠리는 방향 */
const LEAN: Readonly<Record<Dir, readonly [number, number]>> = {
  left: [-1, 0],
  right: [1, 0],
  up: [0, 1],
  down: [0, -1],
};

/** 내 아바타 */
export class Hero {
  readonly root: THREE.Group;
  /** 손에 든 물건의 자리·머리 위 물건이 앉는 자리(세계의 자리) */
  readonly grip = new THREE.Vector3();
  readonly crown = new THREE.Vector3();
  private readonly tilt: THREE.Group;
  private readonly head = new THREE.Vector3();
  /** 머리뼈에서 머리 꼭대기까지(m) */
  private crownRise = 0.5;
  private time = 0;
  /** 던진 직후 1 에서 0 으로 풀린다. 쏠리는 쪽은 flingX(좌우)·flingY(위아래) */
  private fling = 0;
  private flingX = 0;
  private flingY = 0;
  private flinch = 0;
  private bounce = 0;
  private cheer = 0;
  private frozen = 0;
  private stare = 0;
  private reach = 0;
  /** 신나는 정도(이어 맞힌 만큼, 0..1) — 몸이 박자를 탄다 */
  private groove = 0;

  constructor(private readonly actor: Actor) {
    this.root = actor.root;
    this.tilt = actor.tilt;
    this.root.scale.setScalar(BODY_SCALE);
    const { rig } = actor;
    if (rig) {
      this.pose(rig);
      this.measureCrown(rig);
    }
    this.place();
  }

  /** dir 쪽으로 던진다 */
  throwTo(dir: Dir) {
    const [x, y] = LEAN[dir];
    this.fling = 1;
    this.flingX = x;
    this.flingY = y;
  }

  /** 통이 뱉은 것을 받으며 움찔한다 */
  recoil() {
    this.flinch = 1;
  }

  /** 한 손을 뻗어 만진다(라벨 떼기·쓰다듬기) */
  touch() {
    this.reach = 1;
  }

  /** 맞았다: 한 번 들썩인다 */
  hop() {
    this.bounce = 1;
  }

  /** 한 프레임. groove 는 이어 맞힌 정도(0..1) */
  update(dt: number, act: HeroAct, groove: number) {
    this.time += dt;
    this.fling *= 1 - ease(FLING_FADE, dt);
    this.flinch *= 1 - ease(6, dt);
    this.bounce *= 1 - ease(8, dt);
    this.reach *= 1 - ease(7, dt);
    this.cheer += (Number(act === "cheer") - this.cheer) * ease(10, dt);
    this.frozen += (Number(act === "frozen") - this.frozen) * ease(16, dt);
    this.stare += (Number(act === "stare") - this.stare) * ease(7, dt);
    this.groove += (groove - this.groove) * ease(3, dt);
    const { rig } = this.actor;
    if (!rig) return;
    this.actor.hideBoard();
    const { hand } = rig.worn;
    // 두 손은 재활용의 것이다
    if (hand) hand.visible = false;
    this.pose(rig);
    this.place();
  }

  /** 치운다 */
  dispose() {
    this.actor.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 머리 모양까지 얹은 머리 꼭대기 — 다음 물건이 거기 앉는다
  private measureCrown(rig: Rig) {
    this.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rig.hold, true);
    rig.B.Head.getWorldPosition(this.head);
    const rise = (box.max.y - this.head.y) / BODY_SCALE;
    this.crownRise = THREE.MathUtils.clamp(rise, 0.25, 0.9);
  }

  // 손과 머리 위의 자리를 지금 몸짓에 맞춘다
  private place() {
    const { rig } = this.actor;
    const push = this.fling * 0.22,
      back = this.flinch * 0.16,
      lifted = this.cheer * 0.5;
    this.grip.copy(GRIP);
    this.grip.x += this.flingX * push;
    this.grip.y += this.flingY * push + lifted + this.tilt.position.y - BODY_CENTER;
    this.grip.z -= back;
    this.grip.multiplyScalar(BODY_SCALE).add(this.root.position);
    if (!rig) return;
    this.root.updateMatrixWorld(true);
    rig.B.Head.getWorldPosition(this.head);
    this.crown.copy(this.head);
    this.crown.y += this.crownRise * BODY_SCALE;
  }

  private pose(rig: Rig) {
    const { fling, flingX, flingY, flinch, cheer, frozen, stare, groove, time } = this;
    const still = REDUCED_MOTION ? 0.3 : 1;
    const breathPhase = time * 2.2,
      breath = Math.sin(breathPhase),
      beatPhase = time * 12.56,
      beat = Math.sin(beatPhase) * groove * still;
    const jumpPhase = time * 10,
      jumpSwing = Math.sin(jumpPhase),
      jumpWave = Math.abs(jumpSwing),
      jump = jumpWave * 0.2 * cheer * still;
    const shiverPhase = time * 52,
      shiver = Math.sin(shiverPhase) * 0.014 * frozen * still;
    // 던질 때 몸이 늘어나고, 받거나 맞히면 눌린다
    const stretch = 1 + fling * 0.07 * still - (flinch * 0.08 + this.bounce * 0.07) * still;
    const thin = 1 / stretch;
    this.tilt.scale.set(thin, stretch, thin);
    const lift = jump + beat * 0.025 + fling * Math.max(0, flingY) * 0.08,
      height = BODY_CENTER * stretch + lift,
      yaw = flingX * fling * 0.55,
      roll = -flingX * fling * 0.16;
    this.tilt.position.set(shiver, height, 0);
    this.tilt.rotation.set(0, yaw, roll);

    const lean = -0.06 - fling * flingY * 0.3 + flinch * 0.22 + cheer * 0.14 - stare * 0.07;
    poseBone(rig, "Hips", lean, 0);
    const chest = 0.03 * breath + beat * 0.05;
    poseBone(rig, "Spine01", chest, 0);
    poseBone(rig, "neck", 0, 0);
    const nod =
        -0.1 + fling * flingY * 0.35 + cheer * 0.3 + flinch * 0.25 - beat * 0.07 - stare * 0.4,
      look = flingX * fling * 0.5;
    poseBone(rig, "Head", nod, 0, look);
    const stance = 0.09 * rig.leftDir,
      knee = -0.1 - this.bounce * 0.25 - frozen * 0.2,
      thigh = 0.06 + this.bounce * 0.14 + frozen * 0.1;
    poseBone(rig, "LeftUpLeg", thigh, stance);
    poseBone(rig, "RightUpLeg", thigh, -stance);
    poseBone(rig, "LeftLeg", knee, 0);
    poseBone(rig, "RightLeg", knee, 0);
    poseBone(rig, "LeftFoot", 0, 0);
    poseBone(rig, "RightFoot", 0, 0);
    this.poseArms(rig);
    followHand(rig);
  }

  // 두 손을 앞으로 모아 들고 있다가: 던지면 그쪽으로 뻗고, 신나거나 놀라면 번쩍 든다
  private poseArms(rig: Rig) {
    const { fling, flingX, flingY, cheer, frozen, stare, reach, time } = this;
    const up = Math.max(cheer, frozen),
      held = 1 - up;
    const wavePhase = time * 15,
      wave = Math.sin(wavePhase) * 0.2 * cheer;
    const thrown = fling * held,
      upward = thrown * Math.max(0, flingY),
      downward = thrown * Math.max(0, -flingY);
    // 양수면 내리고 음수면 든다
    const down = (1.14 - upward * 1.9 + downward * 0.3) * held - 1.5 * up,
      // 내려다볼 때는 든 것 없이 두 팔이 축 처진다
      forward = (1.02 + thrown * 0.25 - upward * 0.5) * held * (1 - stare);
    const leftOpen = thrown * Math.max(0, -flingX) * 0.9,
      rightOpen = thrown * Math.max(0, flingX) * 0.9,
      poke = reach * 0.3 * held;
    const leftSide = (down - leftOpen + wave) * rig.leftDir,
      rightSide = -(down - rightOpen - wave - poke) * rig.leftDir;
    const rightForward = forward + poke;
    poseBone(rig, "LeftArm", forward, leftSide);
    poseBone(rig, "RightArm", rightForward, rightSide);
    const elbow = (0.5 - thrown * 0.4) * held * (1 - stare);
    poseBone(rig, "LeftForeArm", elbow, 0);
    poseBone(rig, "RightForeArm", elbow, 0);
  }
}
