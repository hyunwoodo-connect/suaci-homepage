import * as THREE from "three";

import type { ArmSide } from "@/lib/avatar/rig-arm";
import { reachHand } from "@/lib/avatar/rig-arm";
import type { Rig } from "@/lib/avatar/rig-body";
import { fistCenter, gripHand } from "@/lib/avatar/rig-grip";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { CLOSET } from "./closet";
import { GRIP, PILE_LIFT } from "./props";
import type { Phase } from "./rules";
import { FALL, REFOLD, STOW } from "./rules";

// 나르는 사람: 내 아바타가 빨래 바구니의 두 손잡이를 주먹으로 쥐고 카메라 쪽으로 걸어온다.
// 탑이 기울면 몸도 그쪽으로 휘청한다. 엎으면 주저앉았다가 다시 개고, 옷장 앞에서는 옆으로 돌아 바구니를 선반 높이로 내민다.
// 다 넣으면 빈 바구니를 내려놓고 폴짝 뛴다. 팔은 어깨 위로 들지 않는다

/** 바구니를 든 자리(아바타 기준 m): 주먹의 높이와 앞 */
const HOLD = { y: 0.6, z: 0.3 } as const;
/** 옷장 앞에서 돌아서는 각(rad)과 다가서는 한 걸음(m) */
const FACE = 1.42,
  STEP = CLOSET.mouth - 0.01 - HOLD.z - 0.17;
/** 넣는 동안의 차례(걸리는 시간에 대한 몫): 바구니를 선반 높이로 · 더미가 미끄러져 들어감 · 바구니를 다시 내림 */
const LIFT = [0.2, 0.4] as const,
  SLIDE = [0.42, 0.74] as const,
  LOWER = [0.78, 0.97] as const;
/** 다 넣은 뒤(초): 바구니를 내려놓는 때, 카메라 쪽으로 돌아서는 때, 뛰기 시작하는 때 */
const TURN_BACK = 0.5,
  HOP = 0.75,
  REST = 1.35;
/** 다 넣은 뒤 털썩 앉기를 마치는 때(초) — 그 뒤로는 앉아 쉰다 */
export const RESTED = REST + 0.4;
/** 앉아 쉬는 몸짓(앉은 뒤 초): 빈 바구니를 가슴께로 들어 올리며 고개를 젖히는 기지개의 시작·끝, 들어 올리는 높이(m),
 * 그러면서 몸을 좌우로 기우뚱거리는 각(rad) */
const STRETCH = { from: 0.2, full: 0.7, hold: 1.4, done: 2, lift: 0.13, rock: 0.2 } as const;
/** 주저앉을 때: 두 다리를 앞으로 뻗는 각과 옆으로 벌리는 각(rad), 바구니를 무릎 위로 드는 높이(m) */
const SIT = { thigh: 1.35, apart: 0.3, lap: -0.05, reach: 0.14 } as const;
const SIDES: readonly ArmSide[] = ["left", "right"];

/** 이번 프레임 */
export interface HeroFrame {
  dt: number;
  /** 복도를 걸어온 거리(m)와 걸음(m/s) */
  dist: number;
  pace: number;
  lean: number;
  phase: Phase;
  /** 지금 단계에 들어선 뒤(초) */
  since: number;
  /** 휘청임(0..1)과 그 쪽 */
  stumble: number;
  stumbleSide: number;
  /** 신이 난 정도(0..1) */
  zest: number;
  /** 넣는 중: 더미의 밑이 올라가야 할 높이(세계 m) */
  shelfY: number;
}

/** a 에서 b 까지 가는 동안 0 에서 1 로 부드럽게 */
function ramp(value: number, a: number, b: number): number {
  return THREE.MathUtils.smoothstep(value, a, b);
}

/** 넣는 동안 더미가 선반으로 들어간 정도(0..1). since: 넣기 시작한 뒤(초) */
export function slideShare(since: number): number {
  const progress = since / STOW;
  return ramp(progress, SLIDE[0], SLIDE[1]);
}

/** 내 아바타 */
export class Hero {
  readonly root: THREE.Group;
  /** 두 주먹의 가운데(세계 자리) — 바구니가 여기에 걸린다 */
  readonly left = new THREE.Vector3();
  readonly right = new THREE.Vector3();
  private readonly tilt: THREE.Group;
  private readonly want = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly fist = new THREE.Vector3();
  private readonly legLong: number;
  private time = 0;
  private stride = 0;
  private turn = 0;
  private near = 0;

  constructor(private readonly actor: Actor) {
    this.root = actor.root;
    this.tilt = actor.tilt;
    this.legLong = this.measureLeg();
  }

  update(frame: HeroFrame) {
    const rig = this.actor.rig;
    if (!rig) return;
    const { dt, dist, pace, lean, phase, since, stumble, stumbleSide, zest } = frame;
    this.time += dt;
    this.stride += pace * dt * 4.6;
    const isStowing = phase === "stow",
      isSpilt = phase === "spill",
      isDone = phase === "done";
    // 옷장 앞에서는 옷장 쪽으로 돌아 한 걸음 다가선다. 다 넣고 바구니를 내려놓으면 카메라 쪽으로 돌아서며 바구니에서 한 발 물러선다
    const isAtCloset = isStowing || (isDone && since < TURN_BACK),
      facing = isAtCloset ? FACE : 0,
      close = isAtCloset ? STEP : isDone ? STEP * 0.35 : 0,
      fast = dt * 8,
      quick = Math.min(1, fast);
    this.turn += (facing - this.turn) * quick;
    this.near += (close - this.near) * quick;
    // 엎으면 다시 갤 때까지 주저앉는다. 다 넣으면 허리를 숙여 바구니를 내려놓는다
    const rise = REFOLD - 0.35,
      slump = ramp(since, 0.15, 0.5) - ramp(since, rise, REFOLD),
      rest = ramp(since, REST, RESTED),
      sit = isSpilt ? slump : isDone ? rest : 0;
    const hopPhase = (since - HOP) * 7.5,
      bounce = Math.sin(hopPhase),
      spring = Math.abs(bounce),
      isHopping = isDone && since > HOP && since < REST,
      hop = isHopping ? spring * 0.11 : 0;
    const step = Math.sin(this.stride),
      brisk = Math.min(1, pace),
      bob = Math.abs(step) * 0.025 * brisk,
      drop = sit * this.legLong * (1 - Math.cos(SIT.thigh));
    // 탑이 기울면 몸도 그쪽으로 쏠리고 발이 따라 나간다. 넘어가기 직전에는 떨린다
    const tip = isSpilt || isStowing || isDone ? 0 : lean / FALL,
      heavy = tip * Math.abs(tip),
      over = Math.abs(tip) - 0.6,
      alarm = Math.max(0, over) / 0.4,
      shakePhase = this.time * 30,
      tremble = REDUCED_MOTION ? 0 : 0.012,
      shake = Math.sin(shakePhase) * tremble * alarm,
      trip = stumble * stumbleSide,
      stagger = heavy * 0.1 + trip * 0.05;
    const standX = this.near + stagger;
    this.root.position.set(standX, 0, dist);
    this.root.rotation.y = this.turn;
    this.tilt.position.y = BODY_CENTER + bob + hop - drop;
    this.tilt.rotation.z = -heavy * 0.14 - trip * 0.1 + shake;
    // 앉아 쉰다: 빈 바구니를 가슴께로 들며 좌우로 기우뚱 기지개를 켜고, 그 뒤로는 고개를 까딱이며 발끝을 흔든다(팔은 어깨 위로 안 간다)
    const sat = isDone ? since - RESTED : 0,
      stretch = ramp(sat, STRETCH.from, STRETCH.full) - ramp(sat, STRETCH.hold, STRETCH.done),
      looseBy = STRETCH.done + 0.4,
      loose = ramp(sat, STRETCH.done, looseBy),
      lollPhase = sat * 1.7,
      loll = Math.sin(lollPhase) * 0.14 * loose,
      rockPhase = sat * 3.6,
      rock = Math.sin(rockPhase) * STRETCH.rock * stretch;
    const sway = -tip * 0.1 + trip * 0.22,
      bow = sit * 0.06,
      bend = bow - stretch * 0.1,
      crouch = -0.06 - zest * 0.05 - bow;
    poseBone(rig, "Hips", crouch, sway);
    const waist = sway * 0.5 - heavy * 0.12 + rock;
    poseBone(rig, "Spine01", -bend, waist);
    poseBone(rig, "neck", 0, 0);
    const peek = tip * 0.3 + loll + rock * 0.8,
      nod = 0.08 + sit * 0.04 - stretch * 0.25;
    poseBone(rig, "Head", nod, peek);
    const tapPhase = sat * 5.2,
      tap = Math.sin(tapPhase) * 0.07 * loose;
    this.legs(rig, pace, sit, tap);
    this.root.updateMatrixWorld(true);
    // 주저앉으면 바구니를 무릎 앞 낮은 데로 내민다(더미가 얼굴을 가리지 않게)
    const lower = drop - sit * SIT.lap - stretch * STRETCH.lift,
      forth = sit * SIT.reach;
    this.grip(rig, frame, lower, forth);
    followHand(rig);
    const bag = rig.worn.hand;
    if (bag) bag.visible = false;
  }

  /* ─── 내부 ─────────────────────────── */

  // 두 주먹으로 손잡이를 쥔다: 주먹이 갈 자리를 정하고, 팔을 풀고, 주먹이 실제로 간 자리를 읽어 둔다(바구니가 거기에 걸린다)
  private grip(rig: Rig, frame: HeroFrame, lower: number, forth: number) {
    const { lean, phase, since, shelfY } = frame;
    const progress = phase === "stow" ? since / STOW : 0,
      raise = ramp(progress, LIFT[0], LIFT[1]) - ramp(progress, LOWER[0], LOWER[1]),
      shelfFist = shelfY - PILE_LIFT,
      level = HOLD.y - lower,
      y = level + (shelfFist - level) * raise,
      roll = phase === "walk" ? -lean * 0.16 : 0,
      tipped = Math.sin(roll) * GRIP,
      shift = phase === "walk" ? lean * 0.05 : 0,
      z = HOLD.z + forth;
    for (const side of SIDES) {
      const sign = side === "left" ? 1 : -1,
        out = side === "left" ? this.left : this.right,
        x = sign * GRIP + shift,
        height = y + sign * tipped;
      gripHand(rig, side, 1);
      this.want.set(x, height, z);
      this.root.localToWorld(this.want);
      this.aim.copy(this.want);
      // 팔은 손목을 옮긴다 — 주먹이 그 자리에 오도록 두 번 고쳐 푼다
      for (let pass = 0; pass < 3; pass += 1) {
        reachHand(rig, side, this.aim);
        fistCenter(rig, side, this.fist);
        this.aim.add(this.want).sub(this.fist);
      }
      reachHand(rig, side, this.aim);
      fistCenter(rig, side, out);
    }
  }

  // 걷는 다리. 주저앉으면(sit 0..1) 두 다리를 앞으로 뻗고 조금 벌린다. tap: 앉아서 발끝을 번갈아 까딱이는 정도(rad)
  private legs(rig: Rig, pace: number, sit: number, tap = 0) {
    const reach = Math.min(1, pace) * 0.5,
      swing = Math.sin(this.stride) * reach,
      lift = Math.cos(this.stride),
      leftLift = Math.max(0, -lift),
      rightLift = Math.max(0, lift),
      thigh = sit * SIT.thigh,
      apart = sit * SIT.apart,
      leftKnee = leftLift * reach * 1.4,
      rightKnee = rightLift * reach * 1.4,
      leftTap = Math.max(0, tap),
      rightTap = Math.max(0, -tap),
      leftThigh = thigh - swing + leftTap,
      rightThigh = thigh + swing + rightTap,
      rightApart = -apart;
    poseBone(rig, "LeftUpLeg", leftThigh, apart);
    poseBone(rig, "RightUpLeg", rightThigh, rightApart);
    poseBone(rig, "LeftLeg", leftKnee, 0);
    poseBone(rig, "RightLeg", rightKnee, 0);
  }

  // 엉덩이에서 발목까지(m) — 주저앉을 때 몸이 내려가는 만큼을 센다
  private measureLeg(): number {
    const bones = this.actor.rig?.B;
    const hip = bones?.LeftUpLeg,
      knee = bones?.LeftLeg,
      ankle = bones?.LeftFoot;
    if (!hip || !knee || !ankle) return 0.4;
    this.root.updateMatrixWorld(true);
    hip.getWorldPosition(this.want);
    knee.getWorldPosition(this.aim);
    ankle.getWorldPosition(this.fist);
    return this.want.distanceTo(this.aim) + this.aim.distanceTo(this.fist);
  }
}
