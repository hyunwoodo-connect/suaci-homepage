import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig } from "@/lib/avatar/rig-body";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";

import { wave } from "./motion";

// 끌려가는 사람: 사이트의 내 아바타. 몸짓은 '자세' 몇 개(표)를 정해 두고 그 사이를 천천히 따라가며, 그 위에 발버둥과 미끄러짐을 얹는다

/** 몸짓: 기다리기 · 끌려가기 · 뛰어올라 연이 되기 · 누워 미끄러지기 · 폭주에 날려 가기 · 넘어져 앉기 · 신나기 */
export type HeroAct = "wait" | "drag" | "kite" | "slide" | "fly" | "sit" | "cheer";

/** 자세 하나(라디안). lean + 는 앞으로 엎드리기, 팔다리의 + 는 앞으로 뻗기 */
interface Pose {
  lean: number;
  /** 발밑을 축으로 기울이나(1) 몸 가운데를 축으로 기울이나(0) */
  pivot: number;
  /** 몸을 들거나 내리는 만큼(m) */
  lift: number;
  thigh: number;
  knee: number;
  /** 두 다리가 번갈아 버둥대는 정도 */
  kick: number;
  /** 팔을 앞으로 뻗는 각·몸 옆으로 내리는 각·팔꿈치 */
  reach: number;
  drop: number;
  elbow: number;
  head: number;
}

const POSES: Readonly<Record<HeroAct, Pose>> = {
  wait: { lean: 0, pivot: 1, lift: 0, thigh: 0, knee: 0, kick: 0, reach: 0.55, drop: 1.15, elbow: 0.75, head: 0.05 }, // prettier-ignore
  drag: { lean: -0.52, pivot: 1, lift: 0.02, thigh: 0.42, knee: -0.32, kick: 0.16, reach: 1.62, drop: 1.32, elbow: 0.05, head: -0.34 }, // prettier-ignore
  kite: { lean: 0.95, pivot: 0, lift: 0.12, thigh: -0.25, knee: -0.5, kick: 0.5, reach: 2.35, drop: 1.32, elbow: 0.05, head: 0.5 }, // prettier-ignore
  slide: { lean: -1.32, pivot: 0.35, lift: -0.37, thigh: 0.18, knee: -0.1, kick: 0.1, reach: 1.25, drop: 1.32, elbow: 0.05, head: -0.6 }, // prettier-ignore
  fly: { lean: 1.32, pivot: 0, lift: 0.62, thigh: -0.1, knee: -0.35, kick: 0.42, reach: 2.75, drop: 1.32, elbow: 0, head: 0.75 }, // prettier-ignore
  sit: { lean: -0.12, pivot: 0, lift: -0.4, thigh: 1.45, knee: -0.05, kick: 0, reach: -0.5, drop: 0.95, elbow: 0.1, head: -0.15 }, // prettier-ignore
  cheer: { lean: 0, pivot: 1, lift: 0, thigh: 0.1, knee: -0.2, kick: 0.25, reach: 0.1, drop: -1.1, elbow: 0.2, head: 0.15 }, // prettier-ignore
};
const PARTS = Object.keys(POSES.wait) as (keyof Pose)[];

/** 자세를 따라가는 빠르기(초당) */
const FOLLOW = 13;
/** 1m 끌려가는 동안 버둥대는 각(라디안) */
const SCURRY = 1.5;
/** 넘어져 한 바퀴 구르는 시간(초)과 튀어 오르는 높이(m) */
const TUMBLE_SECONDS = 0.5,
  TUMBLE_HEIGHT = 0.75;

/** 이번 프레임 */
export interface HeroFrame {
  dt: number;
  act: HeroAct;
  moved: number;
  s: number;
  x: number;
  y: number;
  /** 바라보는 쪽(라디안, π 가 길 앞) */
  facing: number;
  /** 넘어진 뒤로 지난 시간(초, 넘어지지 않았으면 null) */
  fallen: number | null;
}

/** 내 아바타 */
export class Hero {
  readonly root: THREE.Group;
  /** 목줄을 쥔 두 손의 가운데(세계) */
  readonly grip = new THREE.Vector3();
  private readonly tilt: THREE.Group;
  private readonly now: Pose = { ...POSES.wait };
  private readonly left = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private time = 0;
  private stride = 0;
  private lastX = 0;
  private roll = 0;
  /** 발버둥치는 때(가끔 한 번씩 발을 구른다) */
  private scurry = 0;
  private squash = 0;
  private facing = Math.PI;

  constructor(private readonly actor: Actor) {
    this.root = actor.root;
    this.tilt = actor.tilt;
    this.root.rotation.y = Math.PI;
  }

  /** 땅에 떨어져 눌린다 */
  land() {
    this.squash = 1;
  }

  /** 한 프레임 */
  update(frame: HeroFrame) {
    const { dt, act, moved, s, x, y, facing, fallen } = frame;
    this.time += dt;
    this.stride += moved * SCURRY;
    const { now, tilt } = this;
    const target = POSES[act];
    const rate = act === "sit" ? 30 : FOLLOW,
      mix = ease(rate, dt);
    for (const part of PARTS) now[part] += (target[part] - now[part]) * mix;
    this.squash *= 1 - ease(11, dt);

    // 줄을 바꾸면 물 위의 스키처럼 몸이 반대로 눕는다
    const drift = dt > 0 ? (x - this.lastX) / dt : 0;
    this.lastX = x;
    const swept = drift * 0.05,
      wantedRoll = THREE.MathUtils.clamp(swept, -0.55, 0.55);
    this.roll += (wantedRoll - this.roll) * ease(12, dt);

    // 끌려가며 통통 튄다. 가끔은 못 이겨 발을 마구 구른다
    const struggle = wave(this.time, 1.15) > 0.55 && act === "drag";
    this.scurry += (Number(struggle) - this.scurry) * ease(9, dt);
    const bump = wave(this.stride, 1.7),
      hop = wave(this.time, 8);
    const rattle = act === "drag" ? Math.abs(bump) * 0.05 : 0;
    const sway = act === "fly" || act === "kite" ? hop * 0.1 : 0;
    const cheer = act === "cheer" ? Math.abs(hop) * 0.24 : 0;
    const tumble = tumbleAt(fallen);

    const lean = now.lean + this.scurry * 0.22 + tumble.turn;
    const centre = BODY_CENTER * (Math.cos(now.lean) * now.pivot + (1 - now.pivot));
    this.root.position.set(x, y, -s);
    this.facing += (facing - this.facing) * ease(6, dt);
    this.root.rotation.y = this.facing - drift * 0.02;
    const roll = this.roll + sway;
    tilt.rotation.set(lean, 0, roll);
    const height = centre + now.lift + rattle + cheer + tumble.lift;
    const back = BODY_CENTER * Math.sin(now.lean) * now.pivot;
    tilt.position.set(0, height, back);
    const flat = 1 - this.squash * 0.2,
      wide = 1 + this.squash * 0.13;
    tilt.scale.set(wide, flat, wide);

    const { rig } = this.actor;
    if (!rig) return;
    this.actor.hideBoard();
    this.pose(rig, act);
    this.holdLeash(rig);
  }

  /** 치운다 */
  dispose() {
    this.actor.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private pose(rig: Rig, act: HeroAct) {
    const { now, time } = this;
    const isAloft = act === "fly" || act === "kite" || act === "cheer";
    const beat = isAloft ? time * 17 : this.stride * 1.6;
    const kick = Math.sin(beat) * (now.kick + this.scurry * 0.75);
    const breath = wave(time, 2.4) * 0.03;
    poseBone(rig, "Hips", 0, 0);
    poseBone(rig, "Spine01", breath, 0);
    poseBone(rig, "neck", 0, 0);
    // 넘어지면 별이 돌듯 고개를 돌린다
    const dizzy = act === "sit" ? wave(time, 9) * 0.22 : 0;
    const nod = now.head + breath;
    poseBone(rig, "Head", nod, dizzy);
    const thigh = now.thigh - this.scurry * 0.3;
    const leftThigh = thigh + kick,
      rightThigh = thigh - kick,
      apart = act === "sit" ? 0.3 : 0.1,
      leftOut = -apart * rig.leftDir,
      rightOut = apart * rig.leftDir;
    poseBone(rig, "LeftUpLeg", leftThigh, leftOut);
    poseBone(rig, "RightUpLeg", rightThigh, rightOut);
    const bend = Math.cos(beat) * (now.kick + this.scurry);
    const leftKnee = now.knee - Math.max(0, bend),
      rightKnee = now.knee - Math.max(0, -bend);
    poseBone(rig, "LeftLeg", leftKnee, 0);
    poseBone(rig, "RightLeg", rightKnee, 0);
    // 끌려갈 때는 발꿈치로 버틴다
    const heel = act === "drag" ? 0.35 : 0;
    poseBone(rig, "LeftFoot", heel, 0);
    poseBone(rig, "RightFoot", heel, 0);
    const flap = act === "cheer" ? wave(time, 15) * 0.25 : 0;
    const leftSide = (now.drop + flap) * rig.leftDir,
      rightSide = -(now.drop - flap) * rig.leftDir;
    poseBone(rig, "LeftArm", now.reach, leftSide);
    poseBone(rig, "RightArm", now.reach, rightSide);
    poseBone(rig, "LeftForeArm", now.elbow, 0);
    poseBone(rig, "RightForeArm", now.elbow, 0);
    followHand(rig);
  }

  private holdLeash(rig: Rig) {
    this.root.updateMatrixWorld(true);
    rig.B.LeftHand?.getWorldPosition(this.left);
    rig.B.RightHand?.getWorldPosition(this.right);
    this.grip.addVectors(this.left, this.right).multiplyScalar(0.5);
  }
}

/* ─── 내부 ─────────────────────────── */

// 앞으로 한 바퀴 구르며 튀어 오르는 만큼
function tumbleAt(fallen: number | null): { turn: number; lift: number } {
  if (fallen === null || fallen > TUMBLE_SECONDS) return { turn: 0, lift: 0 };
  const t = fallen / TUMBLE_SECONDS;
  const turned = 1 - (1 - t) * (1 - t);
  const turn = turned * Math.PI * 2,
    lift = wave(t, Math.PI) * TUMBLE_HEIGHT;
  return { turn, lift };
}
