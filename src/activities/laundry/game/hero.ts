import * as THREE from "three";

import type { ArmSide } from "@/lib/avatar/rig-arm";
import { pointArm, reachHand } from "@/lib/avatar/rig-arm";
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
// 다 넣으면 허리를 숙여 빈 바구니를 옆 바닥에 내려놓고, 빈손으로 기지개를 켠 뒤 털썩 앉아 쉰다. 팔은 어깨 위로 들지 않는다

/** 바구니를 든 자리(아바타 기준 m): 주먹의 높이와 앞 */
const HOLD = { y: 0.6, z: 0.3 } as const;
/** 옷장 앞에서 돌아서는 각(rad)과 다가서는 한 걸음(m) */
const FACE = 1.42,
  STEP = CLOSET.mouth - 0.01 - HOLD.z - 0.17;
/** 넣는 동안의 차례(걸리는 시간에 대한 몫): 바구니를 선반 높이로 · 더미가 미끄러져 들어감 · 바구니를 다시 내림 */
const LIFT = [0.2, 0.4] as const,
  SLIDE = [0.42, 0.74] as const,
  LOWER = [0.78, 0.97] as const;
/** 다 넣은 뒤(초): 허리를 숙여 바구니를 바닥에 내려놓는 동안, 카메라 쪽으로 돌아서는 때, 털썩 앉기 시작하는 때 */
const PUT = [0.05, 0.4] as const,
  TURN_BACK = 0.6,
  REST = 2.05;
/** 다 넣은 뒤 바구니에서 손을 떼는 때(초) — 그 뒤로 바구니는 그 자리 바닥에 있다 */
export const LET_GO = 0.45;
/** 다 넣은 뒤 털썩 앉기를 마치는 때(초) — 그 뒤로는 앉아 쉰다 */
export const RESTED = REST + 0.4;
/** 빈손 기지개(다 넣은 뒤 초): 두 팔을 옆으로 벌리는 동안(out) · 앞으로 모아 뻗는 동안(fore) · 푸는 동안(done),
 * 그러면서 허리를 젖히는 각과 좌우로 기우뚱거리는 각(rad) */
const STRETCH = {
  out: [0.9, 1.2],
  fore: [1.4, 1.65],
  done: [1.9, 2.1],
  arch: 0.14,
  rock: 0.09,
} as const;
/** 바구니를 내려놓을 때: 엉덩이·등을 숙이는 각과 고개를 그만큼 되드는 각(rad), 옷장에서 물러서는 걸음과 바구니를 내미는 거리(m), 주먹이 내려가는 높이(m) */
const BOW = { hips: 0.55, spine: 0.4, head: 0.45, back: 0.12, forth: 0.08, low: 0.12 } as const;
/** 내려놓은 바구니 옆에 앉는 자리: 바구니 가운데에서 이만큼 떨어져(m) — 뻗은 다리가 바구니에 닿지 않는다 */
const BESIDE = 0.72;
/** 빈 팔이 향하는 쪽(몸 기준, 왼팔 — 오른팔은 좌우를 뒤집는다): 방금 놓은 손 · 늘어뜨림 · 옆으로 벌림 · 앞으로 뻗음 · 앉아서 뒤로 짚음.
 * 옆과 앞은 어깨보다 낮다(머리 위로 들지 않는다) */
const ARM = {
  low: new THREE.Vector3(0.3, -1, 0.55),
  down: new THREE.Vector3(0.22, -1, 0.05),
  out: new THREE.Vector3(1, -0.22, 0.12),
  fore: new THREE.Vector3(0.3, -0.18, 1),
  prop: new THREE.Vector3(0.75, -1, -0.1),
} as const;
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
  private readonly way = new THREE.Vector3();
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
    // 옷장 앞에서는 옷장 쪽으로 돌아 한 걸음 다가선다. 다 넣으면 반 걸음 물러서 바구니를 내려놓고, 카메라 쪽으로 돌아서며 바구니 옆으로 비켜선다
    const isAtCloset = isStowing || (isDone && since < TURN_BACK),
      facing = isAtCloset ? FACE : 0,
      putAt = STEP - BOW.back,
      sitAt = putAt + HOLD.z + BOW.forth - BESIDE,
      doneAt = since < TURN_BACK ? putAt : sitAt,
      endAt = isDone ? doneAt : 0,
      close = isStowing ? STEP : endAt,
      fast = dt * 8,
      quick = Math.min(1, fast);
    this.turn += (facing - this.turn) * quick;
    this.near += (close - this.near) * quick;
    // 엎으면 다시 갤 때까지 주저앉는다. 다 넣으면 허리를 숙여 바구니를 내려놓고(put), 기지개를 켠 뒤 털썩 앉는다
    const rise = REFOLD - 0.35,
      slump = ramp(since, 0.15, 0.5) - ramp(since, rise, REFOLD),
      rest = ramp(since, REST, RESTED),
      sit = isSpilt ? slump : isDone ? rest : 0,
      upAt = LET_GO + 0.05,
      upBy = LET_GO + 0.35,
      bowed = ramp(since, PUT[0], PUT[1]) - ramp(since, upAt, upBy),
      put = isDone ? bowed : 0;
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
    this.tilt.position.y = BODY_CENTER + bob - drop;
    this.tilt.rotation.z = -heavy * 0.14 - trip * 0.1 + shake;
    // 빈손 기지개: 두 팔을 옆으로 벌렸다가 앞으로 모아 뻗으며 허리를 젖힌다. 앉은 뒤로는 고개를 까딱이며 발끝을 흔든다(팔은 어깨 위로 안 간다)
    const sat = isDone ? since - RESTED : 0,
      wide =
        ramp(since, STRETCH.out[0], STRETCH.out[1]) - ramp(since, STRETCH.fore[0], STRETCH.fore[1]),
      ahead =
        ramp(since, STRETCH.fore[0], STRETCH.fore[1]) -
        ramp(since, STRETCH.done[0], STRETCH.done[1]),
      out = isDone ? wide : 0,
      fore = isDone ? ahead : 0,
      stretch = out + fore,
      loose = ramp(sat, 0.2, 0.6),
      lollPhase = sat * 1.7,
      loll = Math.sin(lollPhase) * 0.14 * loose,
      rockPhase = since * 5.2,
      rock = Math.sin(rockPhase) * STRETCH.rock * out;
    const sway = -tip * 0.1 + trip * 0.22,
      bow = sit * 0.06,
      bend = bow + put * BOW.spine - stretch * STRETCH.arch - loose * 0.06,
      crouch = -0.06 - zest * 0.05 - bow - put * BOW.hips + loose * 0.1;
    poseBone(rig, "Hips", crouch, sway);
    const waist = sway * 0.5 - heavy * 0.12 + rock;
    poseBone(rig, "Spine01", -bend, waist);
    poseBone(rig, "neck", 0, 0);
    const peek = tip * 0.3 + loll + rock * 0.8,
      nod = 0.08 + sit * 0.04 - stretch * 0.25 + put * BOW.head;
    poseBone(rig, "Head", nod, peek);
    const tapPhase = sat * 5.2,
      tap = Math.sin(tapPhase) * 0.07 * loose,
      upright = put * BOW.hips;
    this.legs(rig, { pace, sit, tap, upright });
    this.root.updateMatrixWorld(true);
    // 주저앉으면 바구니를 무릎 앞 낮은 데로 내민다(더미가 얼굴을 가리지 않게). 다 넣은 뒤에는 바닥까지 내려 내민다
    const lower = drop - sit * SIT.lap,
      held = HOLD.y - lower,
      level = held + (BOW.low - held) * put,
      forth = sit * SIT.reach + put * BOW.forth;
    if (isDone && since >= LET_GO) this.free({ since, out, fore, sit });
    else this.grip(rig, frame, level, forth);
    followHand(rig);
    const bag = rig.worn.hand;
    if (bag) bag.visible = false;
  }

  /* ─── 내부 ─────────────────────────── */

  // 두 주먹으로 손잡이를 쥔다: 주먹이 갈 자리를 정하고, 팔을 풀고, 주먹이 실제로 간 자리를 읽어 둔다(바구니가 거기에 걸린다)
  private grip(rig: Rig, frame: HeroFrame, level: number, forth: number) {
    const { lean, phase, since, shelfY } = frame;
    const progress = phase === "stow" ? since / STOW : 0,
      raise = ramp(progress, LIFT[0], LIFT[1]) - ramp(progress, LOWER[0], LOWER[1]),
      shelfFist = shelfY - PILE_LIFT,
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

  // 바구니를 놓은 빈 두 팔: 방금 놓은 자리에서 늘어뜨렸다가, 옆으로 벌리고(out), 앞으로 뻗고(fore), 앉으면(sit) 뒤로 짚는다
  private free(arms: { since: number; out: number; fore: number; sit: number }) {
    const rig = this.actor.rig;
    if (!rig) return;
    const { since, out, fore, sit } = arms;
    const dropBy = LET_GO + 0.3,
      hung = ramp(since, LET_GO, dropBy),
      bend = 0.3 - (out + fore) * 0.25;
    for (const side of SIDES) {
      const sign = side === "left" ? 1 : -1;
      this.way.copy(ARM.low).lerp(ARM.down, hung);
      this.way.lerp(ARM.out, out).lerp(ARM.fore, fore).lerp(ARM.prop, sit);
      this.way.x *= sign;
      gripHand(rig, side, 0);
      pointArm(rig, side, this.way, bend);
    }
  }

  // 걷는 다리. 주저앉으면(sit 0..1) 두 다리를 앞으로 뻗고 조금 벌린다. tap: 앉아서 발끝을 번갈아 까딱이는 정도(rad),
  // upright: 허리를 숙인 만큼 다리를 되돌려 곧게 세우는 각(rad)
  private legs(rig: Rig, pose: { pace: number; sit: number; tap: number; upright: number }) {
    const { pace, sit, tap, upright } = pose;
    const reach = Math.min(1, pace) * 0.5,
      swing = Math.sin(this.stride) * reach,
      lift = Math.cos(this.stride),
      leftLift = Math.max(0, -lift),
      rightLift = Math.max(0, lift),
      thigh = sit * SIT.thigh + upright,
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
