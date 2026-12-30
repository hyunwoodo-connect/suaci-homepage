import * as THREE from "three";

import { pointArm, reachHand, shoulderAt } from "@/lib/avatar/rig-arm";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { BOWL_HELD, BOWL_NEAR, SEAT_BACK, SUPPER_PULL } from "./props";
import { SUPPER } from "./stage";

// 냄비 앞의 사람: 손에 쥔 것이 없다 — 몸으로 답한다.
// 손은 손가락이 있는 그대로 둔다(쥘 것이 없으니 주먹을 쥐지 않는다) — 꼭 붙든 느낌은 팔과 무릎으로 낸다.
// 누르면(센 불) 무릎을 굽히고 냄비 쪽으로 몸을 기울여 한 손으로 부채질하고, 떼면(약한 불) 한 발 물러나 허리를 펴고 두 손을 허리 옆에 얹는다.
// 넘칠 듯하면 동동거리고, 넘치면 펄쩍 물러나고, 알맞으면 까딱까딱 박자를 탄다.
// 팔은 어깨 위로 들지 않고 가슴을 가로지르지 않으며, 팔꿈치는 직각보다 깊게 접지 않는다

type Way = readonly [number, number, number];

/** 팔이 뻗는 쪽(왼팔 기준: +x 바깥·+y 위·+z 앞)과 접는 정도 */
interface ArmPose {
  way: Way;
  bend: number;
}

/** 허리 옆에 얹은 손 · 냄비 위에서 부채질하는 손 · 가슴 아래 앞으로 모은 두 손 · 놀라 벌린 팔 · 한 그릇 완성에 신난 팔 */
const HIPS: ArmPose = { way: [0.42, -0.9, -0.02], bend: 0.5 },
  FAN: ArmPose = { way: [0.3, -0.4, 0.62], bend: 0.3 },
  GATHER: ArmPose = { way: [0.25, -0.47, 0.54], bend: 0.46 },
  STARTLED: ArmPose = { way: [0.85, -0.42, 0.2], bend: 0.22 },
  GLAD: ArmPose = { way: [0.7, -0.3, 0.5], bend: 0.3 };
/** 서 있는 자리(z) — 모은 두 손이 냄비 테두리와 거품에 닿지 않게 조금 물러서 있다. 불을 줄이고 물러나는 거리, 넘쳤을 때 물러나는 거리(m) */
const STAND = -0.03,
  STEP_BACK = 0.13,
  JUMP_BACK = 0.2;
/** 센 불에서 무릎을 굽혀 낮추는 높이(m) — 허리를 숙이는 대신이다(숙이면 앞머리가 눈을 덮는다) */
const CROUCH = 0.07;
/** 부채질: 손이 좌우로 오가는 폭(방향의 옆 성분)과 빠르기(rad/초) */
const FLAP = { wide: 0.24, pace: 11 } as const;
/** 허리에 손을 얹었을 때 팔꿈치가 향하는 쪽(왼팔 기준: 바깥·조금 아래·조금 뒤)과 여느 때의 쪽 */
const ELBOW_OUT: Way = [1, -0.2, -0.4],
  ELBOW_DOWN: Way = [0.55, -1, -0.45];
/** 앉으며 내려가는 높이 */
const SEAT_DROP = 0.45;
/** 다 먹고 몸통을 뒤로 젖히는 각과 고개를 드는 각(rad) — 두 손은 상 위에 그대로 둔다(뒤로 짚으면 정면에서 팔이 사라진다) */
const RECLINE = 0.13,
  CHIN_UP = 0.13;
/** 그릇으로 숙이는 각(rad): 허리 · 고개 — 얕게 숙인다(깊으면 앞머리가 눈을 덮는다) */
const DIP = { hips: 0.11, head: 0.05 } as const;
/** 배부른 한숨: 젖힌 채 어깨가 한 번 크게 오르내리는 높이(m) */
const SIGH = 0.012;
/** 그릇 옆을 감싼 손목의 자리: 그릇 가운데에서 옆으로 · 그릇 바닥에서 위로 · 사람 쪽으로(m) — 저녁상 내내 두 손은 여기 있다 */
const CUP = { x: 0.135, y: 0.04, back: 0.035 } as const;
/** 그릇을 감싼 손: 손끝이 앞에서 안쪽(그릇 쪽)으로 모이는 정도, 손바닥이 그릇을 보게 손목을 돌리는 각(rad) */
const GRIP = { inward: 0.25, roll: -0.6 } as const;
/** 든 그릇: 입 쪽 테두리가 입보다 이만큼 아래(음수면 위 — 윗입술을 덮는다) · 입보다 이만큼 앞에 온다. 그릇 가운데는 입에서 이만큼 앞보다 안으로 오지 않는다(얼굴을 뚫지 않는다).
 * 그릇의 높이와 테두리의 반지름(m) */
const SIP = { under: -0.03, gap: 0.012, front: 0.13, tall: 0.077, wide: 0.11 } as const;
/** 그릇을 드는 동안 손을 옆으로 더 벌리는 거리(m) — 엄지 끝이 그릇 벽을 뚫고 국물 위로 솟지 않는다 */
const THUMB = 0.037;
/** 마실 때 그릇을 기울이는 각(rad)과, 기울인 만큼 그릇 가운데가 앞으로 나와도 되는 거리(m) — 입 쪽 테두리가 제자리에 있다 */
const SIP_TIP = { turn: 0.56, front: 0.02 } as const;
/** 마시려고 몸과 고개를 그릇으로 내미는 각(얕게 — 깊으면 앞머리가 눈을 덮는다), 기울일수록 고개가 젖혀지는 각, "크아" 하며 몸과 고개를 젖히는 각(rad) */
const SIP_BOW = { hips: 0.16, head: 0.06, back: 0.14 } as const,
  AAH = { hips: 0.04, head: 0.05 } as const;
/** 그릇을 든 손목이 어깨 관절보다 이만큼 위까지만 오른다(m) — 손이 입 높이에서 멈춘다 */
const WRIST_TOP = 0.05;
const X_AXIS = new THREE.Vector3(1, 0, 0);
/** 움직임 줄이기가 켜져 있으면 0: 폴짝·동동·까딱·흔들거림을 멈춘다(누름/뗌 자세와 불은 그대로 바뀐다) */
const LIVELY = REDUCED_MOTION ? 0 : 1;
/** 머리뼈에서 입까지(머리 기준: 위·앞, m) */
const MOUTH = { up: 0.058, front: 0.2 } as const;

/** 이번 프레임 */
export interface HeroFrame {
  dt: number;
  /** 누르고 있는가, 지금 띠 안인가 */
  isDown: boolean;
  isRight: boolean;
  /** 넘침 거품(0..1) — 찰수록 동동거린다 */
  foam: number;
  /** 전화에 한눈파는 중인가 */
  isGlancing: boolean;
  /** 끓이는 중 · 넘쳤다 · 식었다 · 그릇에 담는 중 · 저녁상에서 먹는 중 */
  mood: "cook" | "spill" | "cold" | "serve" | "eat";
  /** 먹는 중: 그릇으로 얼굴을 숙인 정도(0 = 들었다, 1 = 그릇 앞) */
  dip: number;
  /** 다 먹고 몸을 젖혀 풀어진 정도(0..1) */
  rest: number;
  /** 국물 마시기: 두 손이 그릇 옆을 받친 정도 · 그릇을 든 정도 · 기울인 정도 · "크아" 하고 젖힌 정도(모두 0..1) */
  hold: number;
  lift: number;
  tip: number;
  aah: number;
}

/** 내 아바타 */
export class Hero {
  readonly root: THREE.Group;
  /** 입의 자리(세계) — 후루룩 올라오는 면이 여기로 온다 */
  readonly mouthAt = new THREE.Vector3();
  /** 먹는 그릇이 놓일 자리(세계, 그릇 바닥의 가운데)와 기울인 각 — 두 손이 받친 만큼(carry) 그릇이 이 자리를 따른다 */
  readonly bowlAt = new THREE.Vector3();
  bowlTip = 0;
  carry = 0;
  /** 불의 세기(0..1) — 누르면 오른다 */
  fire = 0;
  private readonly tilt: THREE.Group;
  private readonly goal = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly way = new THREE.Vector3();
  private readonly bent = { elbow: new THREE.Vector3() };
  private readonly wrist = new THREE.Vector3();
  private readonly spin = new THREE.Quaternion();
  private readonly roll = new THREE.Quaternion();
  private readonly base = new THREE.Quaternion();
  private time = 0;
  private fuss = 0;
  private fright = 0;
  private glad = 0;
  private look = 0;
  private startle = 0;

  constructor(private readonly actor: Actor) {
    this.root = actor.root;
    this.tilt = actor.tilt;
  }

  /** 움찔 놀란다(넘쳤을 때, 불이 확 올랐을 때) */
  flinch() {
    this.startle = 1;
  }

  update(frame: HeroFrame) {
    const rig = this.actor.rig;
    if (!rig) return;
    const { dt, isDown, isRight, foam, mood, dip, rest, hold, lift, tip, aah } = frame;
    this.time += dt;
    const { time } = this;
    const isEating = mood === "eat",
      quick = dt * 9,
      ease = Math.min(1, quick),
      snap = dt * 14,
      fast = Math.min(1, snap),
      calm = this.startle - dt * 2.2;
    this.startle = Math.max(0, calm);
    this.fire += ((isDown ? 1 : 0) - this.fire) * fast;
    // 넘칠 듯하면 동동거리고, 넘치면 펄쩍 물러난다. 한 그릇이 되면 폴짝
    const over = (foam - 0.4) / 0.4,
      brim = mood === "cook" ? THREE.MathUtils.clamp(over, 0, 1) : 0,
      scared = mood === "spill" ? 1 : this.startle * 0.5,
      happy = mood === "serve" ? 1 : 0;
    this.fuss += (brim - this.fuss) * ease;
    this.fright += (scared - this.fright) * ease;
    this.glad += (happy - this.glad) * ease;
    const hopPhase = time * 8,
      stampPhase = time * 17,
      leapArc = this.startle * Math.PI,
      hopWave = Math.sin(hopPhase),
      stampWave = Math.sin(stampPhase),
      hop = Math.abs(hopWave) * 0.05 * this.glad,
      stamp = Math.abs(stampWave) * 0.022 * this.fuss,
      leap = Math.sin(leapArc) * 0.07 * this.fright,
      // 알맞게 붙들고 있으면 까딱까딱 박자를 탄다
      isGrooving = isRight && mood === "cook",
      beatPhase = time * 6.4,
      beat = isGrooving ? Math.sin(beatPhase) : 0,
      bob = Math.abs(beat) * 0.014,
      eased = (1 - this.fire) * STEP_BACK * (1 - this.glad),
      back = eased + this.fright * JUMP_BACK,
      seatZ = SUPPER.z + SUPPER_PULL - SEAT_BACK;
    const y = isEating ? -SEAT_DROP : 0,
      z = isEating ? seatZ : STAND - back;
    this.root.position.set(0, y, z);
    // 누르면 무릎을 굽혀 냄비 높이로 낮춘다(다리는 조리대 뒤에 있다)
    const crouch = this.fire * CROUCH * (1 - this.glad) * (1 - this.fright),
      bounce = (hop + stamp + leap + bob) * LIVELY - crouch;
    // 국물을 넘길 때마다 어깨가 꿀꺽꿀꺽 들썩인다
    const sighPhase = rest * Math.PI,
      gulpPhase = time * 13,
      gulp = Math.sin(gulpPhase) * 0.005 * tip * LIVELY,
      sigh = Math.sin(sighPhase) * SIGH * LIVELY + gulp;
    this.tilt.position.y = BODY_CENTER + (isEating ? sigh : bounce);
    // 누르면 냄비 쪽으로 조금만 숙이고, 놀라면 뒤로 젖힌다. 뼈의 앞뒤 값은 음수가 앞으로 숙이는 쪽이다
    const swayPhase = time * (isGrooving ? 3.2 : 2.2),
      swing = isGrooving ? 0.06 : 0.02,
      sway = Math.sin(swayPhase) * swing * LIVELY,
      cookBow = this.fire * 0.12 - 0.02 - this.fright * 0.14,
      // 먹을 때: 그릇으로 숙였다가 들고, 국물을 마시고, 다 먹으면 몸통만 살짝 젖힌다. 든 동안은 맛있어서 좌우로 흔들거린다
      sipBow = lift * SIP_BOW.hips - aah * AAH.hips,
      eatBow = 0.02 + dip * DIP.hips + sipBow - rest * RECLINE,
      bow = isEating ? eatBow : cookBow * (1 - this.glad);
    const yumPhase = time * 5,
      yum = Math.sin(yumPhase) * 0.05 * (1 - dip) * (1 - rest) * (1 - hold) * LIVELY,
      // 다 먹고 기댄 뒤에도 배부르게 느릿느릿 흔들린다(멈춘 그림이 되지 않는다)
      fullPhase = time * 1.7,
      full = Math.sin(fullPhase) * 0.03 * rest * LIVELY,
      lean = isEating ? yum + full : sway;
    poseBone(rig, "Hips", -bow, lean);
    poseBone(rig, "Spine01", 0, 0);
    const turned = frame.isGlancing ? 1 : 0;
    this.look += (turned - this.look) * ease;
    const droop = mood === "cold" ? 0.16 : 0,
      peer = beat * 0.06 * LIVELY + droop - this.fire * 0.08 - this.fright * 0.12,
      // 먹을 때 든 얼굴은 조금 젖혀 눈이 보이게 한다. 그릇을 기울일수록 고개가 젖혀지고, "크아" 에서 한 번 크게 젖힌다
      sipNod = lift * SIP_BOW.head - tip * SIP_BOW.back - aah * AAH.head,
      eatNod = dip * DIP.head - 0.06 + sipNod - rest * CHIN_UP,
      nod = isEating ? eatNod : peer * (1 - this.glad) - 0.05;
    const roll = isEating ? -yum * 0.6 - full * 0.8 : -sway * 0.8,
      yaw = this.look * 0.7,
      pitch = bow + nod;
    poseBone(rig, "Head", -nod, roll, yaw);
    this.root.updateMatrixWorld(true);
    this.findMouth(pitch);
    this.carry = isEating ? hold : 0;
    if (isEating) this.eat(frame);
    else this.cook(frame);
    followHand(rig);
    // 요리하는 동안 손가방은 내려놓는다
    const bag = rig.worn.hand;
    if (bag) bag.visible = false;
    this.root.updateMatrixWorld(true);
  }

  /* ─── 내부 ─────────────────────────── */

  // 끓인다: 누른 만큼 오른손이 냄비 위로 나와 부채질하고(왼손은 허리에 그대로), 떼면 두 손을 허리 옆에 얹는다.
  // 넘칠 듯하면 두 손이 앞으로 모이고, 놀라면 팔을 벌리고, 한 그릇이 되면 들썩인다
  private cook({ mood }: HeroFrame) {
    const rig = this.actor.rig;
    if (!rig) return;
    const press = mood === "cook" ? this.fire : 0,
      shakePhase = this.time * 23,
      shake = Math.sin(shakePhase) * 0.07 * this.fuss * LIVELY,
      wavePhase = this.time * 8,
      wave = Math.sin(wavePhase) * 0.1 * this.glad * LIVELY,
      flapPhase = this.time * FLAP.pace,
      flap = Math.sin(flapPhase) * FLAP.wide * LIVELY,
      // 넘칠 듯하면 안 눌러도 두 손이 올라온다(어쩔 줄 모르는 손)
      fret = this.fuss * 0.8,
      calm = (1 - this.fright) * (1 - this.glad);
    for (const side of ["left", "right"] as const) {
      const out = side === "left" ? 1 : -1,
        fan = side === "right" ? press : 0,
        lift = shake * out + wave,
        akimbo = (1 - fan) * (1 - fret) * calm;
      let bend = this.blend(HIPS, FAN, fan, out);
      bend += (GATHER.bend - bend) * fret;
      this.lean(GATHER, fret, out);
      bend += (STARTLED.bend - bend) * this.fright;
      this.lean(STARTLED, this.fright, out);
      bend += (GLAD.bend - bend) * this.glad;
      this.lean(GLAD, this.glad, out);
      this.way.y += lift;
      this.way.x += flap * fan * (1 - fret) * calm;
      const { elbow } = this.bent;
      elbow.fromArray(ELBOW_DOWN);
      this.aim.fromArray(ELBOW_OUT);
      elbow.lerp(this.aim, akimbo);
      elbow.x *= out;
      pointArm(rig, side, this.way, bend, this.bent);
    }
  }

  // 먹는다: 두 손은 상 위에서 그릇 양옆을 감싸고 있다(얼굴만 그릇으로 오르내린다). 국물을 마실 때는 그대로 그릇을 턱 높이까지 들어
  // 입 쪽 테두리를 입에 대고 기울인다 — 손목은 어깨보다 낮게 둔다. 그릇은 늘 두 손목 사이에 있다(손을 떠나 혼자 움직이지 않는다)
  private eat({ hold, lift, tip }: HeroFrame) {
    const rig = this.actor.rig;
    if (!rig) return;
    const { lerp } = THREE.MathUtils,
      bowlZ = SUPPER.z + SUPPER_PULL - BOWL_NEAR,
      turn = -tip * SIP_TIP.turn,
      sin = Math.sin(turn),
      cos = Math.cos(turn),
      // 든 그릇은 커진다 — 손과 테두리의 자리도 그만큼 벌어진다
      big = 1 + (BOWL_HELD - 1) * hold,
      tall = SIP.tall * big,
      wide = SIP.wide * big,
      cupX = CUP.x + (SIP.wide * (BOWL_HELD - 1) + THUMB) * hold,
      // 기울인 그릇을 따라 돈 자리(그릇 바닥의 가운데에서): 손목 · 입 쪽 테두리
      gripY = CUP.y * cos + CUP.back * sin,
      gripZ = CUP.y * sin - CUP.back * cos,
      rimY = tall * cos + wide * sin,
      rimZ = tall * sin - wide * cos,
      lowY = SUPPER.y + CUP.y,
      lowZ = bowlZ - CUP.back;
    shoulderAt(rig, "left", this.aim);
    const ceiling = this.aim.y + WRIST_TOP,
      lipY = this.mouthAt.y - SIP.under,
      lipZ = this.mouthAt.z + SIP.gap,
      raised = lipY - rimY + gripY,
      highY = Math.min(raised, ceiling),
      highZ = lipZ - rimZ + gripZ,
      y = lerp(lowY, highY, lift),
      z = lerp(lowZ, highZ, lift);
    this.goal.set(cupX, y, z);
    reachHand(rig, "left", this.goal);
    this.goal.set(-cupX, y, z);
    reachHand(rig, "right", this.goal);
    this.cup("left", turn);
    this.cup("right", turn);
    // 그릇은 두 손목 사이에 있다(손이 닿은 자리를 따른다). 얼굴 앞보다 안으로는 들어오지 않고 상 아래로도 내려가지 않는다
    const left = rig.B.LeftHand,
      right = rig.B.RightHand;
    if (!left || !right) return;
    left.updateWorldMatrix(true, false);
    right.updateWorldMatrix(true, false);
    this.wrist.setFromMatrixPosition(left.matrixWorld);
    this.aim.setFromMatrixPosition(right.matrixWorld);
    this.wrist.add(this.aim).multiplyScalar(0.5);
    const face = this.mouthAt.z + SIP.front + tip * SIP_TIP.front,
      heldY = this.wrist.y - gripY,
      heldZ = this.wrist.z - gripZ,
      bowlY = Math.max(SUPPER.y, heldY),
      near = Math.max(face, heldZ);
    this.bowlAt.set(this.wrist.x, bowlY, near);
    this.bowlTip = turn;
  }

  // 손을 그릇 옆에 붙인다: 손끝은 앞으로 나가 그릇을 감싸고 손바닥은 그릇을 본다. turn: 그릇을 기울인 각 — 손도 같이 돈다
  private cup(side: "left" | "right", turn: number) {
    const rig = this.actor.rig,
      fore = rig?.B[side === "left" ? "LeftForeArm" : "RightForeArm"],
      hand = rig?.B[side === "left" ? "LeftHand" : "RightHand"];
    if (!fore || !hand || !hand.parent) return;
    const out = side === "left" ? 1 : -1,
      inward = -out * GRIP.inward,
      roll = out * GRIP.roll;
    fore.updateWorldMatrix(true, true);
    this.aim.setFromMatrixPosition(fore.matrixWorld);
    this.way.setFromMatrixPosition(hand.matrixWorld).sub(this.aim).normalize();
    this.goal.set(inward, 0, 1).normalize().applyAxisAngle(X_AXIS, turn);
    this.spin.setFromUnitVectors(this.way, this.goal);
    this.roll.setFromAxisAngle(this.goal, roll);
    this.spin.premultiply(this.roll);
    hand.parent.getWorldQuaternion(this.base);
    hand.quaternion.premultiply(this.base).premultiply(this.spin);
    this.base.invert();
    hand.quaternion.premultiply(this.base);
  }

  // way 에 from → to 를 share 만큼 섞어 담고(out: 왼팔 1 · 오른팔 -1) 접는 정도를 돌려준다
  private blend(from: ArmPose, to: ArmPose, share: number, out: number): number {
    this.way.fromArray(from.way);
    this.way.x *= out;
    this.lean(to, share, out);
    return from.bend + (to.bend - from.bend) * share;
  }

  // way 를 그 자세 쪽으로 share 만큼 옮긴다
  private lean(to: ArmPose, share: number, out: number) {
    const x = to.way[0] * out;
    this.aim.set(x, to.way[1], to.way[2]);
    this.way.lerp(this.aim, share);
  }

  // 입의 자리: 머리뼈에서 얼굴이 보는 쪽으로 조금 나온 곳(pitch: 몸과 고개를 앞으로 숙인 각)
  private findMouth(pitch: number) {
    const head = this.actor.rig?.B.Head;
    if (!head) return;
    head.getWorldPosition(this.mouthAt);
    const sin = Math.sin(pitch),
      cos = Math.cos(pitch),
      up = MOUTH.up * cos - MOUTH.front * sin,
      front = MOUTH.up * sin + MOUTH.front * cos;
    this.mouthAt.y += up;
    this.mouthAt.z += front;
  }
}
