import * as THREE from "three";

import { pointArm, reachHand } from "@/lib/avatar/rig-arm";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";

import { BOWL_NEAR, SEAT_BACK, SUPPER_PULL } from "./props";
import { SUPPER } from "./stage";

// 냄비 앞의 사람: 손에 쥔 것이 없다 — 몸으로 답한다.
// 손은 손가락이 있는 그대로 둔다(쥘 것이 없으니 주먹을 쥐지 않는다) — 꼭 붙든 느낌은 팔과 무릎으로 낸다.
// 누르면(센 불) 두 손을 가슴 아래 앞으로 모으고 무릎을 굽혀 냄비를 들여다보고, 떼면(약한 불) 한 발 물러나 허리를 편다.
// 넘칠 듯하면 동동거리고, 넘치면 펄쩍 물러나고, 알맞으면 까딱까딱 박자를 탄다.
// 팔은 어깨 위로 들지 않고 가슴을 가로지르지 않으며, 팔꿈치는 직각보다 깊게 접지 않는다

type Way = readonly [number, number, number];

/** 팔이 뻗는 쪽(왼팔 기준: +x 바깥·+y 위·+z 앞)과 접는 정도 */
interface ArmPose {
  way: Way;
  bend: number;
}

/** 내린 팔 · 가슴 아래 앞으로 모은 두 손 · 놀라 벌린 팔 · 한 그릇 완성에 신난 팔 */
const DOWN: ArmPose = { way: [0.45, -0.95, 0.06], bend: 0.1 },
  GATHER: ArmPose = { way: [0.25, -0.47, 0.54], bend: 0.46 },
  STARTLED: ArmPose = { way: [0.85, -0.42, 0.2], bend: 0.22 },
  GLAD: ArmPose = { way: [0.7, -0.3, 0.5], bend: 0.3 };
/** 서 있는 자리(z) — 모은 두 손이 냄비 테두리와 거품에 닿지 않게 조금 물러서 있다. 불을 줄이고 물러나는 거리, 넘쳤을 때 물러나는 거리(m) */
const STAND = -0.03,
  STEP_BACK = 0.1,
  JUMP_BACK = 0.2;
/** 센 불에서 무릎을 굽혀 낮추는 높이(m) — 허리를 숙이는 대신이다(숙이면 앞머리가 눈을 덮는다) */
const CROUCH = 0.035;
/** 앉으며 내려가는 높이 */
const SEAT_DROP = 0.45;
/** 저녁상: 편 손의 손목을 얹는 자리 — 그릇 옆으로, 상 윗면에서 위로, 앉은 자리에서 앞으로(m) */
const REST = { x: 0.2, y: 0.045, z: SEAT_BACK - BOWL_NEAR - 0.1 } as const;
/** 다 먹고 뒤로 기댈 때 바닥을 짚는 자리 — 옆으로, 바닥에서 위로, 앉은 자리에서 뒤로(m) */
const PROP = { x: 0.3, y: 0.07, z: -0.2 } as const;
/** 다 먹고 뒤로 기대는 각(rad) */
const RECLINE = 0.28;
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
  /** 다 먹고 뒤로 기대어 풀어진 정도(0..1) */
  rest: number;
}

/** 내 아바타 */
export class Hero {
  readonly root: THREE.Group;
  /** 입의 자리(세계) — 후루룩 올라오는 면이 여기로 온다 */
  readonly mouthAt = new THREE.Vector3();
  /** 불의 세기(0..1) — 누르면 오른다 */
  fire = 0;
  private readonly tilt: THREE.Group;
  private readonly goal = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly way = new THREE.Vector3();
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
    const { dt, isDown, isRight, foam, mood, dip, rest } = frame;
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
      bounce = hop + stamp + leap + bob - crouch;
    this.tilt.position.y = BODY_CENTER + (isEating ? 0 : bounce);
    // 누르면 냄비 쪽으로 조금만 숙이고, 놀라면 뒤로 젖힌다. 뼈의 앞뒤 값은 음수가 앞으로 숙이는 쪽이다
    const swayPhase = time * (isGrooving ? 3.2 : 2.2),
      sway = Math.sin(swayPhase) * (isGrooving ? 0.06 : 0.02),
      cookBow = 0.02 + this.fire * 0.03 - this.fright * 0.14,
      // 먹을 때: 그릇으로 숙였다가 들고, 다 먹으면 뒤로 기댄다. 든 동안은 맛있어서 좌우로 흔들거린다
      eatBow = 0.02 + dip * 0.2 - rest * RECLINE,
      bow = isEating ? eatBow : cookBow * (1 - this.glad);
    const yumPhase = time * 5,
      yum = Math.sin(yumPhase) * 0.05 * (1 - dip) * (1 - rest),
      lean = isEating ? yum : sway;
    poseBone(rig, "Hips", -bow, lean);
    poseBone(rig, "Spine01", 0, 0);
    const turned = frame.isGlancing ? 1 : 0;
    this.look += (turned - this.look) * ease;
    const droop = mood === "cold" ? 0.16 : 0,
      peer = beat * 0.06 + droop - this.fire * 0.03 - this.fright * 0.12,
      // 먹을 때 든 얼굴은 조금 젖혀 눈이 보이게 한다
      eatNod = dip * 0.19 - 0.06 - rest * 0.08,
      nod = isEating ? eatNod : peer * (1 - this.glad) - 0.05;
    const tip = isEating ? -yum * 0.6 : -sway * 0.8,
      yaw = this.look * 0.7;
    poseBone(rig, "Head", -nod, tip, yaw);
    this.root.updateMatrixWorld(true);
    if (isEating) this.eat(rest);
    else this.cook(frame);
    followHand(rig);
    // 요리하는 동안 손가방은 내려놓는다
    const bag = rig.worn.hand;
    if (bag) bag.visible = false;
    this.root.updateMatrixWorld(true);
    const pitch = bow + nod;
    this.findMouth(pitch);
  }

  /* ─── 내부 ─────────────────────────── */

  // 끓인다: 누른 만큼 두 손을 가슴 아래 앞으로 모은다. 놀라면 팔을 벌리고, 한 그릇이 되면 들썩인다
  private cook({ mood }: HeroFrame) {
    const rig = this.actor.rig;
    if (!rig) return;
    const press = mood === "cook" ? this.fire : 0,
      shakePhase = this.time * 23,
      shake = Math.sin(shakePhase) * 0.07 * this.fuss,
      wavePhase = this.time * 8,
      wave = Math.sin(wavePhase) * 0.1 * this.glad,
      // 넘칠 듯하면 안 눌러도 두 손이 올라온다(어쩔 줄 모르는 손)
      fret = this.fuss * 0.8,
      held = Math.max(press, fret);
    for (const side of ["left", "right"] as const) {
      const out = side === "left" ? 1 : -1,
        lift = shake * out + wave;
      let bend = this.blend(DOWN, GATHER, held, out);
      bend += (STARTLED.bend - bend) * this.fright;
      this.lean(STARTLED, this.fright, out);
      bend += (GLAD.bend - bend) * this.glad;
      this.lean(GLAD, this.glad, out);
      this.way.y += lift;
      pointArm(rig, side, this.way, bend);
    }
  }

  // 먹는다: 편 두 손을 상 위, 그릇 양옆에 얹는다(얼굴만 그릇으로 오르내린다). 다 먹으면 두 손으로 뒤의 바닥을 짚고 기댄다
  private eat(rest: number) {
    const rig = this.actor.rig;
    if (!rig) return;
    const seat = this.root.position.z,
      x = REST.x + (PROP.x - REST.x) * rest,
      onTable = SUPPER.y + REST.y,
      // 상에서 바닥으로 옮기는 길에 손을 조금 든다(상 모서리를 스치지 않게)
      swing = rest * Math.PI,
      arc = Math.sin(swing) * 0.08,
      y = onTable + (PROP.y - onTable) * rest + arc,
      z = seat + REST.z + (PROP.z - REST.z) * rest;
    this.goal.set(x, y, z);
    reachHand(rig, "left", this.goal);
    this.goal.set(-x, y, z);
    reachHand(rig, "right", this.goal);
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
