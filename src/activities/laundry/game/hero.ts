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
// 다 넣으면 옷장에서 한 뼘 물러나 빈 바구니를 바닥에 내려놓고, 돗자리 위에서 빈손으로 기지개를 켠 뒤 다리를 편 채 뒤로 벌렁 누워 통 튄다(앉히면 치마가 깨진다).
// 팔은 어깨 위로 들지 않는다

/** 바구니를 든 자리(아바타 기준 m): 주먹의 높이와 앞 */
const HOLD = { y: 0.6, z: 0.3 } as const;
/** 옷장 앞에서 돌아서는 각(rad)과 다가서는 한 걸음(m) */
const FACE = 1.42,
  STEP = CLOSET.mouth - 0.01 - HOLD.z - 0.17;
/** 넣는 동안의 차례(걸리는 시간에 대한 몫): 바구니를 선반 높이로 · 더미가 미끄러져 들어감 · 바구니를 다시 내림 */
const LIFT = [0.2, 0.4] as const,
  SLIDE = [0.42, 0.74] as const,
  LOWER = [0.78, 0.97] as const;
/** 다 넣은 뒤(초): 허리를 숙여 바구니를 바닥에 내려놓는 동안, 카메라 쪽으로 돌아서는 때, 뒤로 눕기 시작하는 때 */
const PUT = [0.05, 0.4] as const,
  TURN_BACK = 0.6,
  REST = 2.25;
/** 뒤로 넘어가 등이 바닥에 닿기까지(초), 닿아서 통 튀는 동안(초)과 되튀는 정도(누운 정도의 몫) */
const DROP = { seconds: 0.8, bounce: 0.34, back: 0.1 } as const;
/** 다 넣은 뒤 등이 바닥에 닿는 때(초) */
const LANDED = REST + DROP.seconds;
/** 누운 뒤 카메라가 위로 올라가 내려다보는 동안(다 넣은 뒤 초). 움직임 줄이기에서는 그 사이 한 번에 바뀐다(컷) */
const RISE = [LANDED + 0.12, LANDED + 0.95] as const,
  RISE_CUT = LANDED + 0.4;
/** 다 넣은 뒤 바구니에서 손을 떼는 때(초) — 그 뒤로 바구니는 그 자리 바닥에 있다 */
export const LET_GO = 0.45;
/** 다 넣은 뒤 다 눕는 때(초) — 그 뒤로는 누워 쉰다 */
export const RESTED = LANDED + 0.55;
/** 빈손 기지개(다 넣은 뒤 초): 두 팔을 앞·비스듬히 위로 쭉 뻗는 동안(up) · 푸는 동안(done),
 * 그러면서 허리를 젖히는 각·엉덩이째 뒤로 젖히는 각·턱을 드는 각·좌우로 기우뚱거리는 각(rad) */
const STRETCH = {
  up: [0.9, 1.3],
  done: [1.95, 2.2],
  arch: 0.34,
  hips: 0.1,
  chin: 0.26,
  rock: 0.07,
} as const;
/** 바구니를 내려놓을 때: 엉덩이·등을 숙이는 각과 고개를 그만큼 되드는 각(rad), 옷장에서 물러서는 걸음과 바구니를 내미는 거리(m), 주먹이 내려가는 높이(m).
 * 숙인 머리(올림머리까지)가 선반 끝에 닿지 않게 한 뼘 넘게 물러서서 조금만 숙인다 */
const BOW = { hips: 0.36, spine: 0.22, head: 0.3, back: 0.26, forth: 0.1, low: 0.12 } as const;
/** 내려놓은 바구니 옆에 눕는 자리: 바구니 가운데에서 이만큼 떨어져(m) — 뻗은 다리와 벌린 팔이 바구니에 닿지 않는다 */
const BESIDE = 1;
/** 누울 때 발끝이 놓이는 자리(x, m) — 여기에 돗자리가 깔려 있다 */
export const LIE_X = STEP - BOW.back + HOLD.z + BOW.forth - BESIDE;
/** 빈 팔이 향하는 쪽(몸 기준, 왼팔 — 오른팔은 좌우를 뒤집는다): 방금 놓은 손 · 늘어뜨림 · 앞·비스듬히 위로 뻗음 · 누워서 옆으로 내려 벌림.
 * 뻗은 팔도 어깨보다 낮다(머리 위로 들지 않는다) */
const ARM = {
  low: new THREE.Vector3(0.3, -1, 0.55),
  down: new THREE.Vector3(0.22, -1, 0.05),
  fore: new THREE.Vector3(0.5, -0.02, 1),
  flat: new THREE.Vector3(1, -0.62, 0.1),
} as const;
/** 누웠을 때: 등이 바닥에 닿는 높이(m), 두 다리를 벌리는 각·턱을 당기는 각(rad),
 * 눕기 전에 몸을 돌려 서는 각(rad) — 카메라에 옆모습을 비스듬히 보이며 넘어간다(머리가 그만큼 옷장 쪽으로 간다) */
export const LIE = { y: 0.225, apart: 0.2, nod: 0.1, yaw: -0.3 } as const;
/** 주저앉을 때: 두 다리를 앞으로 뻗는 각과 옆으로 벌리는 각(rad), 바구니를 무릎 위로 드는 높이(m) */
const LIE_SIN = Math.sin(LIE.yaw),
  LIE_COS = Math.cos(LIE.yaw);
/** 누운 몸이 뻗은 쪽(발끝에서 머리로, 바닥 위의 단위 벡터) */
export const LIE_BACK = { x: -LIE_SIN, z: -LIE_COS } as const;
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
  /** 누운 뒤 카메라가 위에서 내려다보는 정도(0..1) */
  flat = 0;
  /** 뒤로 넘어간 정도(0 섬..1 누움) — 카메라가 넘어가는 몸을 살짝 따라 본다 */
  down = 0;

  constructor(private readonly actor: Actor) {
    this.root = actor.root;
    this.tilt = actor.tilt;
    // 몸을 돌려 선 채(y) 그 뒤쪽으로 넘어간다(x)
    this.root.rotation.order = "YXZ";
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
    // 옷장 앞에서는 옷장 쪽으로 돌아 한 걸음 다가선다. 다 넣으면 한 뼘 넘게 물러서 바구니를 내려놓고, 카메라 쪽으로 돌아서며 바구니 옆으로 비켜선다
    const isAtCloset = isStowing || (isDone && since < TURN_BACK),
      turned = isDone ? LIE.yaw : 0,
      facing = isAtCloset ? FACE : turned,
      putAt = STEP - BOW.back,
      doneAt = since < TURN_BACK ? putAt : LIE_X,
      endAt = isDone ? doneAt : 0,
      close = isStowing ? STEP : endAt,
      fast = dt * 8,
      quick = Math.min(1, fast);
    this.turn += (facing - this.turn) * quick;
    this.near += (close - this.near) * quick;
    // 엎으면 다시 갤 때까지 주저앉는다. 다 넣으면 허리를 숙여 바구니를 내려놓고(put), 기지개를 켠 뒤 다리를 편 채 뒤로 눕는다(lie)
    const rise = REFOLD - 0.35,
      slump = ramp(since, 0.15, 0.5) - ramp(since, rise, REFOLD),
      flop = this.flop(since),
      sit = isSpilt ? slump : 0,
      lie = isDone ? flop : 0,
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
    // 발끝을 축으로 뒤로 넘어가 등을 바닥에 댄다(머리가 복도 안쪽, 얼굴이 위)
    const laidY = LIE.y * lie,
      fall = (-Math.PI / 2) * lie;
    const risen = ramp(since, RISE[0], RISE[1]),
      cut = since >= RISE_CUT ? 1 : 0,
      lifted = REDUCED_MOTION ? cut : risen;
    this.flat = isDone ? lifted : 0;
    this.down = lie;
    this.root.position.set(standX, laidY, dist);
    this.root.rotation.set(fall, this.turn, 0);
    this.tilt.position.y = BODY_CENTER + bob - drop;
    this.tilt.rotation.z = -heavy * 0.14 - trip * 0.1 + shake;
    // 빈손 기지개: 두 팔을 앞·비스듬히 위로 쭉 뻗으며 허리를 젖힌다. 누운 뒤로는 고개를 까딱이며 발끝을 흔든다(팔은 어깨 위로 안 간다)
    const sat = isDone ? since - RESTED : 0,
      ahead =
        ramp(since, STRETCH.up[0], STRETCH.up[1]) - ramp(since, STRETCH.done[0], STRETCH.done[1]),
      stretch = isDone ? ahead : 0,
      loose = ramp(sat, 0.2, 0.6),
      lollPhase = sat * 1.7,
      loll = Math.sin(lollPhase) * 0.1 * loose,
      rockPhase = since * 5.2,
      rock = Math.sin(rockPhase) * STRETCH.rock * stretch;
    const sway = -tip * 0.1 + trip * 0.22,
      bow = sit * 0.06,
      bend = bow + put * BOW.spine - stretch * STRETCH.arch,
      back = stretch * STRETCH.hips,
      crouch = -0.06 - zest * 0.05 - bow - put * BOW.hips + back;
    poseBone(rig, "Hips", crouch, sway);
    const waist = sway * 0.5 - heavy * 0.12 + rock;
    poseBone(rig, "Spine01", -bend, waist);
    poseBone(rig, "neck", 0, 0);
    const peek = tip * 0.3 + loll + rock * 0.8,
      nod = 0.08 + sit * 0.04 + stretch * STRETCH.chin + put * BOW.head - lie * LIE.nod;
    poseBone(rig, "Head", nod, peek);
    const tapPhase = sat * 5.2,
      tap = Math.sin(tapPhase) * 0.07 * loose,
      upright = put * BOW.hips - back;
    this.legs(rig, { pace, sit, lie, tap, upright });
    this.root.updateMatrixWorld(true);
    // 주저앉으면 바구니를 무릎 앞 낮은 데로 내민다(더미가 얼굴을 가리지 않게). 다 넣은 뒤에는 바닥까지 내려 내민다
    const lower = drop - sit * SIT.lap,
      held = HOLD.y - lower,
      level = held + (BOW.low - held) * put,
      forth = sit * SIT.reach + put * BOW.forth;
    if (isDone && since >= LET_GO) this.free({ since, stretch, lie });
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

  // 뒤로 넘어간 정도(0..1): 천천히 기울다 털썩 닿고, 닿은 자리에서 한 번 통 튄다. 움직임 줄이기에서는 튀지 않는다
  private flop(since: number): number {
    const fell = (since - REST) / DROP.seconds,
      share = THREE.MathUtils.clamp(fell, 0, 1),
      dropped = share ** 2.4,
      after = (since - LANDED) / DROP.bounce,
      spring = THREE.MathUtils.clamp(after, 0, 1),
      swing = spring * Math.PI,
      arc = Math.sin(swing) * (1 - spring),
      rebound = REDUCED_MOTION ? 0 : arc * DROP.back;
    return dropped - rebound;
  }

  // 바구니를 놓은 빈 두 팔: 방금 놓은 자리에서 늘어뜨렸다가, 앞·비스듬히 위로 뻗고(stretch), 누우면(lie) 옆으로 내려 벌린다
  private free(arms: { since: number; stretch: number; lie: number }) {
    const rig = this.actor.rig;
    if (!rig) return;
    const { since, stretch, lie } = arms;
    const dropBy = LET_GO + 0.3,
      hung = ramp(since, LET_GO, dropBy),
      bend = 0.3 - stretch * 0.3 - lie * 0.12;
    for (const side of SIDES) {
      const sign = side === "left" ? 1 : -1;
      this.way.copy(ARM.low).lerp(ARM.down, hung);
      this.way.lerp(ARM.fore, stretch).lerp(ARM.flat, lie);
      this.way.x *= sign;
      gripHand(rig, side, 0);
      pointArm(rig, side, this.way, bend);
    }
  }

  // 걷는 다리. 주저앉으면(sit 0..1) 두 다리를 앞으로 뻗고 조금 벌린다. 누우면(lie 0..1) 편 채로 조금 벌린다.
  // tap: 누워서 발끝을 번갈아 까딱이는 정도(rad), upright: 허리를 숙인 만큼 다리를 되돌려 곧게 세우는 각(rad)
  private legs(
    rig: Rig,
    pose: { pace: number; sit: number; lie: number; tap: number; upright: number },
  ) {
    const { pace, sit, lie, tap, upright } = pose;
    const reach = Math.min(1, pace) * 0.5,
      swing = Math.sin(this.stride) * reach,
      lift = Math.cos(this.stride),
      leftLift = Math.max(0, -lift),
      rightLift = Math.max(0, lift),
      thigh = sit * SIT.thigh + upright,
      apart = sit * SIT.apart + lie * LIE.apart,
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
