import type * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig } from "@/lib/avatar/rig-body";
import { followHand } from "@/lib/avatar/rig-hand";
import { swingArm } from "@/lib/avatar/rig-arm";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";
import { swing } from "@/lib/game-kit/maths";

import type { Flight } from "./flight";

// 종이비행기에 엎드려 탄 사람: 사이트의 내 아바타. 몸짓은 '자세' 몇 개(표)를 정해 두고 그 사이를 따라가며, 그 위에 발차기와 들썩임을 얹는다

/** 몸짓: 기다리기 · 날기 · 오르기 · 내려가기 · 바람 가득 · 부딪힘 · 섬에 내려 만세 · 손사래 치며 대답 */
export type HeroAct = "ready" | "cruise" | "climb" | "dive" | "zoom" | "ouch" | "cheer" | "reply";

/** 자세 하나(라디안). lean + 는 앞으로 엎드리기, 팔다리의 + 는 앞으로 뻗기 */
interface Pose {
  lean: number;
  /** 몸을 들거나 내리는 만큼(m) */
  lift: number;
  thigh: number;
  knee: number;
  /** 두 다리가 번갈아 차는 정도 */
  kick: number;
  /** 팔을 앞으로 뻗는 각·몸 옆으로 내리는 각·팔꿈치 */
  reach: number;
  drop: number;
  elbow: number;
  head: number;
}

const POSES: Readonly<Record<HeroAct, Pose>> = {
  ready: { lean: 1.3, lift: 0, thigh: -0.05, knee: -0.5, kick: 0.12, reach: 2.5, drop: 1.25, elbow: 0.25, head: 0.7 }, // prettier-ignore
  cruise: { lean: 1.36, lift: 0, thigh: -0.08, knee: -0.3, kick: 0.25, reach: 2.6, drop: 1.25, elbow: 0.15, head: 0.8 }, // prettier-ignore
  climb: { lean: 1.12, lift: 0.05, thigh: 0.12, knee: -0.55, kick: 0.1, reach: 2.35, drop: 1.2, elbow: 0.4, head: 0.5 }, // prettier-ignore
  dive: { lean: 1.2, lift: 0.1, thigh: -0.2, knee: -0.2, kick: 0.4, reach: 2.7, drop: 1.3, elbow: 0.1, head: 0.75 }, // prettier-ignore
  zoom: { lean: 1.4, lift: 0.02, thigh: -0.15, knee: -0.2, kick: 0.5, reach: 1.9, drop: 0.25, elbow: 0.05, head: 0.85 }, // prettier-ignore
  ouch: { lean: 0.85, lift: 0.3, thigh: 0.7, knee: -0.9, kick: 0.9, reach: 0.9, drop: 0.2, elbow: 0.7, head: 0.1 }, // prettier-ignore
  cheer: { lean: 0, lift: 0, thigh: 0.1, knee: -0.2, kick: 0.25, reach: 0.1, drop: -1.1, elbow: 0.2, head: 0.15 }, // prettier-ignore
  reply: { lean: -0.08, lift: 0, thigh: 0.05, knee: -0.1, kick: 0, reach: 0.9, drop: -0.35, elbow: 1.1, head: -0.1 }, // prettier-ignore
};
const PARTS = Object.keys(POSES.cruise) as (keyof Pose)[];
/** 엎드린 몸의 가운데가 놓이는 자리: 날개 위로·꼬리 쪽으로(m) */
const SEAT_UP = 0.3,
  SEAT_BACK = -0.3;
/** 섬에 내려 서는 자리: 비행기 옆으로(m, 카메라 쪽) */
const STAND_ASIDE = 1.15;

/** 이번 프레임 */
export interface HeroFrame {
  dt: number;
  act: HeroAct;
  /** 빠른 정도(0..1) — 발차기가 빨라진다 */
  rush: number;
}

/** 판이 하는 중: 첫 손길 기다리기 · 날기 · 다 모아 섬에 내리기 */
export type Phase = "ready" | "play" | "landing";

/** 섬에서의 일: 비행기에서 내려섰다 · 대답하는 중이다 */
export interface Ashore {
  isOff: boolean;
  isReplying: boolean;
}

/** 지금 지을 몸짓 */
export function actOf(flight: Flight, phase: Phase, ashore: Ashore): HeroAct {
  if (phase === "ready") return "ready";
  if (phase === "landing" && ashore.isReplying) return "reply";
  if (phase === "landing") return ashore.isOff ? "cheer" : "cruise";
  if (flight.daze > 0) return "ouch";
  if (flight.wind > 0.98) return "zoom";
  if (flight.isHolding) return "climb";
  return flight.slope < -0.5 ? "dive" : "cruise";
}

/** 내 아바타 */
export class Hero {
  readonly root: THREE.Group;
  private readonly tilt: THREE.Group;
  private readonly now: Pose = { ...POSES.ready };
  private time = 0;
  private beat = 0;
  private squash = 0;
  /** 비행기에서 내려선 정도(0..1) */
  private off = 0;

  constructor(private readonly actor: Actor) {
    this.root = actor.root;
    this.tilt = actor.tilt;
    // 비행기의 코(+x)를 본다
    this.root.rotation.y = Math.PI / 2;
  }

  /** 들썩 — 도장을 낚거나 땅에 닿을 때 */
  bounce(power: number) {
    this.squash = Math.max(this.squash, power);
  }

  /** 한 프레임 */
  update(frame: HeroFrame) {
    const { dt, act, rush } = frame;
    this.time += dt;
    this.beat += dt * (6 + rush * 9);
    const { now, tilt } = this;
    const target = POSES[act],
      // 부딪힌 순간은 화들짝 빠르게
      quick = act === "ouch" ? 26 : 11,
      mix = ease(quick, dt);
    for (const part of PARTS) now[part] += (target[part] - now[part]) * mix;
    this.squash *= 1 - ease(9, dt);
    const isOff = act === "cheer" || act === "reply";
    this.off += (Number(isOff) - this.off) * ease(5, dt);

    // 비행기에서 내려 카메라를 보고 선다: 훌쩍 뛰어 옆에 내려앉는다
    const arc = this.off * Math.PI,
      hop = Math.sin(arc) * 0.7,
      jump = swing(this.time, 8),
      cheer = act === "cheer" ? Math.abs(jump) * 0.2 * this.off : 0;
    this.root.rotation.y = (Math.PI / 2) * (1 - this.off) - 0.5 * this.off;
    const height = hop + cheer - 0.42 * this.off;
    this.root.position.set(-0.2, 0, STAND_ASIDE).multiplyScalar(this.off);
    this.root.position.y = height;
    const upright = Math.cos(now.lean),
      centre = BODY_CENTER * upright + SEAT_UP * (1 - upright),
      shiver = act === "ouch" ? swing(this.time, 38) * 0.08 : 0,
      breath = swing(this.time, 2.6) * 0.012;
    const lean = now.lean + shiver,
      roll = shiver * 0.6,
      seatY = centre + now.lift + breath,
      seatZ = SEAT_BACK * (1 - upright);
    tilt.rotation.set(lean, 0, roll);
    tilt.position.set(0, seatY, seatZ);
    const flat = 1 - this.squash * 0.16,
      wide = 1 + this.squash * 0.1;
    tilt.scale.set(wide, flat, wide);

    const { rig } = this.actor;
    if (!rig) return;
    this.pose(rig, act);
  }

  /** 치운다 */
  dispose() {
    this.actor.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private pose(rig: Rig, act: HeroAct) {
    const { now, time, beat } = this;
    const kick = Math.sin(beat) * now.kick,
      breath = swing(time, 2.6) * 0.03;
    poseBone(rig, "Hips", 0, 0);
    // 든 고개는 등·목·머리가 나눠 든다
    const spine = breath - now.head * 0.25,
      neck = now.head * 0.3,
      head = now.head * 0.7;
    poseBone(rig, "Spine01", spine, 0);
    poseBone(rig, "neck", neck, 0);
    // 부딪히면 별이 돌듯 고개를 흔든다
    const dizzy = act === "ouch" ? swing(time, 13) * 0.3 : swing(time, 1.3) * 0.06,
      // 대답할 때는 고개를 젓고 손사래를 친다
      shake = act === "reply" ? swing(time, 8) * 0.32 : dizzy,
      brush = act === "reply" ? swing(time, 11) * 0.45 : 0;
    poseBone(rig, "Head", head, shake);
    const apart = 0.12,
      leftOut = -apart * rig.leftDir,
      rightOut = apart * rig.leftDir,
      leftThigh = now.thigh + kick,
      rightThigh = now.thigh - kick;
    poseBone(rig, "LeftUpLeg", leftThigh, leftOut);
    poseBone(rig, "RightUpLeg", rightThigh, rightOut);
    const bend = Math.cos(beat) * now.kick,
      leftKnee = now.knee - Math.max(0, bend),
      rightKnee = now.knee - Math.max(0, -bend);
    poseBone(rig, "LeftLeg", leftKnee, 0);
    poseBone(rig, "RightLeg", rightKnee, 0);
    poseBone(rig, "LeftFoot", -0.5, 0);
    poseBone(rig, "RightFoot", -0.5, 0);
    const flap = act === "cheer" || act === "zoom" ? swing(time, 14) * 0.18 : brush,
      leftSide = (now.drop + flap) * rig.leftDir,
      rightSide = -(now.drop - flap) * rig.leftDir;
    swingArm(rig, "left", now.reach, leftSide, 0, now.elbow);
    swingArm(rig, "right", now.reach, rightSide, 0, now.elbow);
    followHand(rig);
  }
}
