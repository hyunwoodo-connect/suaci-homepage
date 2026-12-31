import * as THREE from "three";

import type { LookTab } from "./outfit";
import type { IsleId } from "./sets";
import { swingArm } from "./rig-arm";
import type { Rig } from "./rig-body";
import { followHand } from "./rig-hand";
import { poseBone } from "./rig-pose";

// 땅을 딛고 추는 춤. 떠 있는 몸짓(rig-pose)과 달리 발이 늘 땅에 붙는다 — 낮은 쪽 발에 맞춰 몸을 내리고 올린다.
// 팔은 어깨 위로 들지 않는다(소매가 깨져 보인다)

/** 팔 하나: 앞으로(sw)·내리기(low, 음수면 옆으로 든다)·팔꿈치 접기(bend) */
interface ArmStep {
  sw: number;
  low: number;
  bend: number;
}

/** 한 순간의 자세. 값이 모두 0 이면 차렷이다 */
export interface Step {
  /** 옆으로 옮긴 만큼(m) · 무릎을 굽힌 정도(라디안) */
  x: number;
  crouch: number;
  /** 골반을 옆으로·돌리기, 윗몸을 옆으로·돌리기 */
  hipSide: number;
  hipTurn: number;
  chestSide: number;
  chestTurn: number;
  nod: number;
  headSide: number;
  /** 다리를 앞으로 든 정도 */
  kickL: number;
  kickR: number;
  left: ArmStep;
  right: ArmStep;
}

/** 춤과 반응의 이름 */
export type Move =
  "stand" | "bounce" | "sway" | "twist" | "march" | "shoe" | "head" | "body" | IsleId;

/** 1초에 몇 박 */
const TEMPO = 1.8;
/** 춤 하나의 길이, 사이에 쉬는 길이, 옷을 골랐을 때의 반응 길이(초) */
const DANCE_SECONDS = 4.6,
  REST_SECONDS = 2.6,
  REACT_SECONDS = 1.5;
/** 자세가 바뀌는 데 걸리는 시간(초) */
const BLEND_SECONDS = 0.35;
/** 폴짝 한 번 */
interface Leap {
  height: number;
  seconds: number;
}
const HOP: Leap = { height: 0.2, seconds: 0.5 };
/** 의상을 입고 뛰는 법: 우주복은 달에서처럼 높고 느리게, 구름 정장은 떠올랐다가, 잠옷은 겨우 */
const LEAPS: Partial<Record<IsleId, Leap>> = {
  orbit: { height: 0.5, seconds: 1.5 },
  cloudtop: { height: 0.34, seconds: 1.1 },
  candy: { height: 0.28, seconds: 0.5 },
  moonlight: { height: 0.07, seconds: 0.6 },
};
const DANCES: readonly Move[] = ["bounce", "sway", "twist", "march"];

/** 춤의 차례를 맡는다: 추고 쉬기를 되풀이하고, 톡 누르면 뛰며 다음 춤, 옷을 고르면 그 자리를 보여 준다 */
export class Dancer {
  private isLively = true;
  /** 입은 의상의 섬 — 그 섬만의 춤을 사이사이에 춘다 */
  private isle: IsleId | null = null;
  move: Move = "stand";
  private beats = 0;
  private left = REST_SECONDS;
  private turn = 0;
  private from: Step | null = null;
  private blend = 1;
  private hop = 1;
  /** 지금 뛰는 높이(m)와 걸리는 시간(초) — 의상마다 다르다 */
  private leap: Leap = HOP;

  constructor(private readonly isStill: boolean) {}

  /** 저절로 춤출지 정한다. 끄면(옷장) 추던 춤도 멈추고 선다 */
  setLively(on: boolean) {
    this.isLively = on;
    if (!on) this.start("stand", REST_SECONDS);
  }

  /** 의상을 입었거나 벗었다. 새로 입었으면 바로 그 섬의 춤을 춘다 */
  setIsle(isle: IsleId | null) {
    if (isle === this.isle) return;
    this.isle = isle;
    this.leap = (isle && LEAPS[isle]) || HOP;
    if (!isle) return;
    this.start(isle, DANCE_SECONDS);
    this.hop = 0;
  }

  /** 폴짝 뛰며 다음 춤을 춘다 */
  next() {
    const dance = this.pickDance();
    this.start(dance, DANCE_SECONDS);
    this.hop = 0;
  }

  /** 그 칸의 옷을 갈아입었다 */
  react(tab: LookTab) {
    const move = reactionTo(tab);
    this.start(move, REACT_SECONDS);
    this.hop = 0;
  }

  /** dt 초 뒤의 자세와 뛴 높이 */
  step(dt: number): { step: Step; lift: number } {
    if (this.isStill) return { step: stepOf("stand", 0), lift: 0 };
    this.beats += dt * TEMPO;
    this.left -= dt;
    if (this.left <= 0) this.wander();
    const blended = this.blend + dt / BLEND_SECONDS;
    this.blend = Math.min(1, blended);
    const hopped = this.hop + dt / this.leap.seconds;
    this.hop = Math.min(1, hopped);
    const arc = this.hop * Math.PI,
      wave = Math.sin(arc);
    return { step: this.now(), lift: wave * this.leap.height };
  }

  // 할 것이 끝났다: 춤 뒤에는 쉬고, 쉰 뒤에는 다음 춤(옷장에서는 계속 서 있는다)
  private wander() {
    if (this.move === "stand" && this.isLively) {
      const dance = this.pickDance();
      this.start(dance, DANCE_SECONDS);
      return;
    }
    if (this.move === "stand") this.left = REST_SECONDS;
    else this.start("stand", REST_SECONDS);
  }

  // 의상을 입은 사람은 두 번에 한 번 그 섬의 춤이다
  private pickDance(): Move {
    const turn = this.turn;
    this.turn += 1;
    if (this.isle && turn % 2 === 0) return this.isle;
    return DANCES[turn % DANCES.length];
  }

  private start(move: Move, seconds: number) {
    this.from = this.now();
    this.blend = 0;
    this.move = move;
    this.left = seconds;
  }

  private now(): Step {
    const step = stepOf(this.move, this.beats);
    return this.from && this.blend < 1 ? mix(this.from, step, this.blend) : step;
  }
}

/** 그 박(beats)의 자세 */
export function stepOf(move: Move, beats: number): Step {
  const phase = beats * Math.PI,
    half = phase / 2;
  const beat = Math.sin(phase),
    slow = Math.sin(half),
    down = Math.abs(beat);
  const step = stand(slow);
  if (move === "bounce") {
    step.crouch = 0.12 + 0.3 * down;
    step.nod = 0.12 * down;
    step.chestTurn = 0.16 * beat;
    step.left = { sw: 0.35 + 0.45 * beat, low: 0.25, bend: 1.0 };
    step.right = { sw: 0.35 - 0.45 * beat, low: 0.25, bend: 1.0 };
  } else if (move === "sway") {
    step.x = 0.09 * slow;
    step.crouch = 0.1 + 0.16 * (1 - Math.abs(slow));
    step.hipSide = 0.14 * slow;
    step.chestSide = -0.2 * slow;
    step.headSide = 0.16 * slow;
    step.left = { sw: 0.1, low: -0.15 - 0.4 * slow, bend: 0.35 };
    step.right = { sw: 0.1, low: -0.15 + 0.4 * slow, bend: 0.35 };
  } else if (move === "twist") {
    step.crouch = 0.22 + 0.1 * down;
    step.hipTurn = 0.38 * beat;
    step.chestTurn = -0.62 * beat;
    step.left = { sw: 0.45, low: 0.05, bend: 1.15 };
    step.right = { sw: 0.45, low: 0.05, bend: 1.15 };
  } else if (move === "march") {
    step.crouch = 0.06;
    step.kickL = Math.max(0, beat) * 0.75;
    step.kickR = Math.max(0, -beat) * 0.75;
    step.x = -0.035 * beat;
    step.headSide = 0.08 * beat;
    step.left = { sw: 0.1 - 0.6 * beat, low: 0.3, bend: 0.8 };
    step.right = { sw: 0.1 + 0.6 * beat, low: 0.3, bend: 0.8 };
  } else if (move === "holiday") {
    // 튜브를 끼고 헤엄친다: 두 팔을 번갈아 저으며 엉덩이를 돌린다
    step.crouch = 0.16 + 0.08 * down;
    step.hipSide = 0.16 * beat;
    step.hipTurn = 0.2 * slow;
    step.chestTurn = 0.3 * beat;
    step.left = { sw: 0.7 + 0.5 * beat, low: 0, bend: 0.5 };
    step.right = { sw: 0.7 - 0.5 * beat, low: 0, bend: 0.5 };
  } else if (move === "candy") {
    // 깡충깡충: 한 발씩 차며 고개를 까딱인다
    step.crouch = 0.3 * down;
    step.kickL = Math.max(0, slow) * 0.6;
    step.kickR = Math.max(0, -slow) * 0.6;
    step.headSide = 0.24 * slow;
    step.left = { sw: 0.2, low: -0.35, bend: 0.9 };
    step.right = { sw: 0.2, low: -0.35, bend: 0.9 };
  } else if (move === "moonlight") {
    // 꾸벅꾸벅: 졸다가 깜짝 고개를 든다
    step.nod = 0.42 * down;
    step.headSide = 0.12 * slow;
    step.crouch = 0.06 + 0.12 * down;
    step.x = 0.05 * slow;
    step.left = { sw: 0.15, low: 0.3, bend: 0.5 };
    step.right = { sw: 0.15, low: 0.3, bend: 0.5 };
  } else if (move === "cloudtop") {
    // 날갯짓: 두 팔을 옆으로 천천히 저으며 몸을 띄운다
    step.crouch = 0.05 + 0.1 * down;
    step.chestSide = 0.1 * slow;
    step.x = 0.07 * slow;
    step.left = { sw: 0, low: -0.35 + 0.35 * beat, bend: 0.2 };
    step.right = { sw: 0, low: -0.35 + 0.35 * beat, bend: 0.2 };
  } else if (move === "spa") {
    // 물기를 턴다: 어깨를 잘게 흔들고 고개를 뒤로 젖혀 쉰다
    step.crouch = 0.08 + 0.05 * down;
    const shake = phase * 2;
    step.chestTurn = 0.26 * Math.sin(shake);
    step.nod = -0.1 - 0.08 * slow;
    step.left = { sw: 0.25, low: 0.2, bend: 0.9 };
    step.right = { sw: 0.25, low: 0.2, bend: 0.9 };
  } else if (move === "camp") {
    // 산길을 씩씩하게: 무릎을 높이 들고 팔을 크게 젓는다
    step.crouch = 0.05 + 0.05 * down;
    step.kickL = Math.max(0, beat) * 0.95;
    step.kickR = Math.max(0, -beat) * 0.95;
    step.chestTurn = 0.2 * beat;
    step.nod = -0.06;
    step.left = { sw: 0.1 - 0.9 * beat, low: 0.25, bend: 0.9 };
    step.right = { sw: 0.1 + 0.9 * beat, low: 0.25, bend: 0.9 };
  } else if (move === "orbit") {
    // 달 걷기: 느리게 한 발씩 띄우고 두 팔을 벌려 균형을 잡는다
    step.crouch = 0.14 + 0.12 * Math.abs(slow);
    step.kickL = Math.max(0, slow) * 0.85;
    step.kickR = Math.max(0, -slow) * 0.85;
    step.x = -0.05 * slow;
    step.chestSide = 0.14 * slow;
    step.left = { sw: 0.2, low: -0.25 + 0.2 * slow, bend: 0.25 };
    step.right = { sw: 0.2, low: -0.25 - 0.2 * slow, bend: 0.25 };
  } else if (move === "shoe") {
    step.kickR = 0.7 + 0.1 * beat;
    step.nod = 0.28;
    step.chestSide = 0.08;
    step.left = { sw: 0, low: -0.1, bend: 0.3 };
    step.right = { sw: 0, low: -0.1, bend: 0.3 };
  } else if (move === "head") {
    step.headSide = 0.22 * beat;
    step.crouch = 0.08 + 0.08 * down;
    step.left = { sw: 0.5, low: -0.1, bend: 1.2 };
    step.right = { sw: 0.5, low: -0.1, bend: 1.2 };
  } else if (move === "body") {
    step.chestTurn = 0.34 * slow;
    step.hipTurn = 0.16 * slow;
    step.crouch = 0.1;
    step.left = { sw: 0, low: -0.3, bend: 0.3 };
    step.right = { sw: 0, low: -0.3, bend: 0.3 };
  }
  return step;
}

const foot = new THREE.Vector3(),
  root = new THREE.Vector3();

/** 자세를 몸에 옮긴다. 낮은 쪽 발바닥이 ground(틀 기준 높이)에 닿게 몸을 두고, lift 만큼 띄운다 */
export function danceFrame(rig: Rig, step: Step, ground: number, lift: number) {
  const { leftDir, faceDir, hold, tiltG } = rig;
  const bend = step.crouch;
  const hipSide = step.hipSide * faceDir,
    chestSide = step.chestSide * faceDir,
    headSide = step.headSide * faceDir;
  poseBone(rig, "Hips", 0, hipSide, step.hipTurn);
  poseBone(rig, "Spine01", 0, chestSide, step.chestTurn);
  poseBone(rig, "neck", 0, 0);
  poseBone(rig, "Head", -step.nod, headSide);
  const out = 0.05 * leftDir;
  poseLeg(rig, "Left", bend, step.kickL, out);
  poseLeg(rig, "Right", bend, step.kickR, -out);
  const { left, right } = step;
  const leftLow = left.low * leftDir,
    rightLow = -right.low * leftDir;
  swingArm(rig, "left", left.sw, leftLow, 0, left.bend, 0);
  swingArm(rig, "right", right.sw, rightLow, 0, right.bend, 0);
  hold.position.set(step.x, 0, 0);
  hold.updateWorldMatrix(true, true);
  tiltG.getWorldPosition(root);
  let lowest = Infinity;
  for (const name of ["LeftFoot", "RightFoot"]) {
    const bone = rig.B[name];
    if (!bone) continue;
    foot.setFromMatrixPosition(bone.matrixWorld);
    const height = foot.y - root.y;
    lowest = Math.min(lowest, height);
  }
  if (Number.isFinite(lowest)) hold.position.y = ground + rig.sole - lowest + lift;
  followHand(rig);
}

/* ─── 내부 ─────────────────────────── */

function stand(slow: number): Step {
  const breath = 0.03 * slow;
  return {
    x: 0,
    crouch: 0.04 + breath,
    hipSide: 0.02 * slow,
    hipTurn: 0,
    chestSide: 0,
    chestTurn: 0,
    nod: breath,
    headSide: 0.04 * slow,
    kickL: 0,
    kickR: 0,
    left: { sw: 0.06, low: 0.42 + breath, bend: 0.3 },
    right: { sw: 0.06, low: 0.42 + breath, bend: 0.3 },
  };
}

// 무릎을 굽히면 허벅지는 앞으로, 정강이는 그 두 배 뒤로, 발은 땅과 나란하게. 드는 다리(kick)는 무릎을 덜 접는다
function poseLeg(rig: Rig, side: "Left" | "Right", bend: number, kick: number, out: number) {
  const thigh = bend + kick,
    knee = -2 * bend - kick * 0.7,
    ankle = -(thigh + knee);
  poseBone(rig, `${side}UpLeg`, thigh, out);
  poseBone(rig, `${side}Leg`, knee, 0);
  poseBone(rig, `${side}Foot`, ankle, -out);
}

function mix(a: Step, b: Step, t: number): Step {
  const k = t * t * (3 - 2 * t);
  const arm = (p: ArmStep, q: ArmStep): ArmStep => ({
    sw: p.sw + (q.sw - p.sw) * k,
    low: p.low + (q.low - p.low) * k,
    bend: p.bend + (q.bend - p.bend) * k,
  });
  const out = { ...b, left: arm(a.left, b.left), right: arm(a.right, b.right) };
  const keys = ["x", "crouch", "hipSide", "hipTurn", "chestSide", "chestTurn"] as const;
  const rest = ["nod", "headSide", "kickL", "kickR"] as const;
  for (const key of [...keys, ...rest]) out[key] = a[key] + (b[key] - a[key]) * k;
  return out;
}

function reactionTo(tab: LookTab): Move {
  if (tab === "shoe" || tab === "board") return "shoe";
  if (tab === "hair" || tab === "hat" || tab === "face" || tab === "ear") return "head";
  return "body";
}
