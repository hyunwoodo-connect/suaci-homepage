import type * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig } from "@/lib/avatar/rig-body";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";

import { drain, swing, unit } from "./maths";

// 뽁뽁이 뒤에 무릎 꿇고 앉은 사람: 내 아바타가 판을 붙잡고 이쪽을 본다. 터질 때마다 들썩이고,
// 줄줄이 터지면 두 주먹을 번갈아 흔들고, 큰 방울을 꾹 누르면 움츠리고, 고양이가 화내면 뒤로 넘어갈 뻔한다

const FULL_TURN = Math.PI * 2;
/** 무릎을 꿇으면 몸 가운데가 내려가는 만큼(m) */
const SIT_DROP = 0.3;
/** 팔 하나의 자세: 앞으로 든 정도·옆으로 내린 정도(음수면 위로)·팔꿈치 */
type Arm = readonly [number, number, number];
const REST: Arm = [0.75, 1.02, 0.35],
  PUMP_UP: Arm = [-0.2, -1.7, 1.1],
  PUMP_DOWN: Arm = [0.3, -0.8, 1.7],
  COVER: Arm = [0.25, -0.62, 2.25],
  THROWN: Arm = [-0.5, -1.25, 0.2],
  REACH: Arm = [1.25, 0.55, 0.1],
  HURRAY: Arm = [-0.3, -1.9, 0.3];

/** 이번 프레임 */
export interface HeroFrame {
  dt: number;
  /** 손가락이 있는 쪽(-1 왼쪽 .. 1 오른쪽, 없으면 0)과 먼 정도(0 아바타 앞 .. 1 판의 끝) */
  lookSide: number;
  lookFar: number;
  /** 큰 방울을 누른 정도(0..1) */
  hold: number;
  /** 판을 넘기는 중이면 그 진행(0..1), 아니면 -1 */
  turn: number;
  isWon: boolean;
  /** 앉는 자리(m)·몸을 돌린 각·다리를 벌린 각(rad) */
  seat: { x: number; z: number; turn: number; spread: number; chin: number; sink: number };
}

/** 내 아바타 */
export class Hero {
  readonly root: THREE.Group;
  private readonly tilt: THREE.Group;
  private time = 0;
  /** 들썩임(용수철) */
  private dip = 0;
  private dipSpeed = 0;
  /** 신난 정도·움츠린 정도·놀란 정도·만세(0..1) */
  private joy = 0;
  private brace = 0;
  private flinch = 0;
  private cheer = 0;
  private side = 0;
  private far = 0.5;

  constructor(private readonly actor: Actor) {
    this.root = actor.root;
    this.tilt = actor.tilt;
  }

  /** 방울이 터졌다 — 엉덩이가 들썩이고 신이 난다(power: 큰 방울은 크게) */
  bounce(power: number) {
    this.dipSpeed += 1.1 * power;
    const joy = this.joy + 0.16 * power;
    this.joy = unit(joy);
  }

  /** 고양이가 화냈다 — 뒤로 넘어갈 뻔한다 */
  startle() {
    this.flinch = 1;
    this.joy = 0;
    this.dipSpeed += 2.4;
  }

  /** 처음 자세로(한 번 더) */
  reset() {
    this.joy = 0;
    this.flinch = 0;
    this.cheer = 0;
    this.brace = 0;
  }

  update(frame: HeroFrame) {
    const { dt } = frame;
    this.time += dt;
    this.joy = drain(this.joy, 0.55, dt);
    this.flinch = drain(this.flinch, 1.1, dt);
    this.brace += (frame.hold - this.brace) * ease(14, dt);
    this.cheer += (Number(frame.isWon) - this.cheer) * ease(5, dt);
    this.side += (frame.lookSide - this.side) * ease(7, dt);
    this.far += (frame.lookFar - this.far) * ease(7, dt);
    this.dipSpeed += (-this.dip * 240 - this.dipSpeed * 13) * dt;
    this.dip += this.dipSpeed * dt;
    const { rig } = this.actor;
    if (!rig) return;
    this.actor.hideBoard();
    const sway = swing(this.time, 9),
      hop = Math.abs(sway) * 0.05 * this.cheer;
    this.tilt.position.y = BODY_CENTER - SIT_DROP + Math.max(-0.02, this.dip) * 0.6 + hop;
    this.tilt.scale.y = 1 + this.dip * 0.5;
    const rock = swing(this.time, 7.5) * 0.07 * this.joy;
    this.tilt.rotation.z = rock + sway * 0.06 * this.cheer;
    const { seat } = frame;
    this.root.position.set(seat.x, -seat.sink, seat.z);
    this.root.rotation.y = seat.turn + this.side * 0.12;
    this.pose(rig, frame.turn, seat);
  }

  dispose() {
    this.actor.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private pose(rig: Rig, turn: number, seat: HeroFrame["seat"]) {
    const { leftDir } = rig;
    const { time, joy, brace, flinch, cheer } = this;
    const breath = swing(time, 2) * 0.02;
    // 판 넘기기: 앞 절반은 판을 뒤로 휙 던지고(fling), 뒤 절반은 새 판을 받으려 손을 뻗는다(reach)
    const arc = swing(turn, FULL_TURN),
      fling = turn >= 0 && turn < 0.5 ? arc : 0,
      reach = turn >= 0.5 ? -arc : 0;
    const lean =
      0.02 + breath - brace * 0.1 + flinch * 0.3 - reach * 0.1 + fling * 0.2 + cheer * 0.12;
    poseBone(rig, "Hips", lean, 0);
    const bow = -0.02 - reach * 0.06,
      twist = this.side * 0.2;
    poseBone(rig, "Spine01", bow, 0, twist);
    poseBone(rig, "neck", 0.05, 0);
    // 손가락을 따라 고개가 돈다. 놀라면 젖혀지고, 움츠리면 한쪽으로 기운다
    const beat = swing(time, 15);
    const nod = 0.2 + seat.chin - this.far * 0.12 + flinch * 0.3 + cheer * 0.12 + beat * 0.05 * joy,
      cringe = brace * 0.3,
      glance = this.side * 0.5;
    poseBone(rig, "Head", nod, cringe, glance);
    const kick = beat * 0.22 * joy + swing(time, 11) * 0.2 * cheer,
      lift = flinch * 0.5,
      spread = seat.spread * leftDir;
    const thigh = 0.12 + lift * 0.3,
      leftThigh = thigh + kick * 0.2,
      rightThigh = thigh - kick * 0.2;
    poseBone(rig, "LeftUpLeg", leftThigh, -spread);
    poseBone(rig, "RightUpLeg", rightThigh, spread);
    poseBone(rig, "LeftLeg", -1.7, 0);
    poseBone(rig, "RightLeg", -1.7, 0);
    poseBone(rig, "LeftFoot", 0.7, 0);
    poseBone(rig, "RightFoot", 0.7, 0);
    // 두 팔: 신나면 번갈아 위아래로
    const leftPump = (beat + 1) / 2,
      rightPump = 1 - leftPump;
    const weights = { joy, brace, flinch, fling, reach, cheer };
    const left = this.arm(leftPump, weights),
      right = this.arm(rightPump, weights);
    const wave = swing(time, 12) * 0.25 * cheer;
    const leftOut = (left[1] + wave) * leftDir,
      rightOut = -(right[1] - wave) * leftDir,
      leftBend = left[2] * leftDir,
      rightBend = right[2] * leftDir,
      leftCurl = left[2] * 0.4,
      rightCurl = right[2] * 0.4;
    poseBone(rig, "LeftArm", left[0], leftOut);
    poseBone(rig, "RightArm", right[0], rightOut);
    poseBone(rig, "LeftForeArm", leftCurl, -leftBend);
    poseBone(rig, "RightForeArm", rightCurl, rightBend);
    followHand(rig);
  }

  // 팔 하나의 자세를 지금 기분들로 섞는다(뒤에 오는 것이 앞의 것을 덮는다)
  private arm(pump: number, weights: Record<string, number>): number[] {
    const pumped = blend(PUMP_DOWN, PUMP_UP, pump);
    let pose = blend(REST, pumped, weights.joy);
    pose = blend(pose, COVER, weights.brace);
    const thrown = weights.flinch > weights.fling ? weights.flinch : weights.fling;
    pose = blend(pose, THROWN, thrown);
    pose = blend(pose, REACH, weights.reach);
    return blend(pose, HURRAY, weights.cheer);
  }
}

function blend(from: readonly number[], to: readonly number[], amount: number): number[] {
  const t = unit(amount);
  return from.map((value, i) => value + (to[i] - value) * t);
}
