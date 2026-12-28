import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig, SkinPoint } from "@/lib/avatar/rig-body";
import { followHand, handSkinPoints, palmCenter } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { BED_REST, HOME } from "./room";

// 거실 한가운데 서서 양말 한 짝을 들고 두리번거리는 내 아바타 — 이 게임의 손은 이 아이의 몸이다.
// 발끝을 잡으면 그 옆으로 뛰어가 두 손으로 양말을 쥐고, 손가락이 끄는 만큼 뒤로 젖혀 당긴다. 저쪽이 힘을 주면 부들부들 떨고,
// 놓치면 뒤로 엉덩방아를 찧는다. 내 발에 신긴 한 짝은 한 발을 들고 깡충거리며 당긴다.
// 뽑으면 두 짝을 말아 어깨 너머 서랍으로 던지고, 다른 무늬면 팔을 뻗어 들고 갸웃한다. 다 찾으면 침대에 벌렁 눕는다

/** 몸짓 */
export type HeroAct =
  | "idle"
  | "tug"
  | "hop"
  | "fall"
  | "show"
  | "junk"
  | "roll"
  | "throw"
  | "shrug"
  | "gasp"
  | "scratch"
  | "rest";

/** 뼈마다의 값: 한 몸짓은 이 표 하나다. 팔은 내 왼팔(화면 오른쪽, 서랍 쪽)과 오른팔 */
interface Pose {
  /** 허리를 앞으로 숙임·옆으로 기울임·돌림 */
  lean: number;
  side: number;
  twist: number;
  /** 고개를 숙임·돌림·갸웃 */
  nod: number;
  look: number;
  cock: number;
  /** 팔: 앞으로 듦·내림(음수면 머리 위로), 팔꿈치를 앞으로 접음. rightFold 는 든 오른팔의 팔꿈치를 머리 쪽으로 접음 */
  leftFront: number;
  leftDown: number;
  leftElbow: number;
  rightFront: number;
  rightDown: number;
  rightElbow: number;
  rightFold: number;
  /** 다리: 허벅지를 앞으로 듦·무릎을 굽힘(음수)·벌림 */
  leftThigh: number;
  rightThigh: number;
  leftKnee: number;
  rightKnee: number;
  split: number;
  /** 주저앉은 정도(0..1) */
  squat: number;
}

/** 서서 한 짝을 가슴 아래 앞으로 내밀어 들고 있다(왼손) — 얼굴과 머리를 가리지 않는다 */
const STAND: Pose = {
  lean: 0,
  side: 0,
  twist: 0,
  nod: -0.08,
  look: 0,
  cock: 0,
  leftFront: 0.95,
  leftDown: 0.85,
  leftElbow: 0.55,
  rightFront: 0,
  rightDown: 0.95,
  rightElbow: 0.15,
  rightFold: 0,
  leftThigh: 0,
  rightThigh: 0,
  leftKnee: 0,
  rightKnee: 0,
  split: 0.07,
  squat: 0,
};
const ARMS_UP: Partial<Pose> = {
  leftFront: 0.15,
  leftDown: -2.05,
  leftElbow: 0.15,
  rightFront: 0.15,
  rightDown: -2.05,
  rightElbow: 0.15,
};
/** 두 손으로 양말을 쥐고 버틴다: 팔을 앞으로 뻗고 한 발을 내디딘다(젖히는 정도는 끄는 만큼 choose 가 더한다) */
const TUG: Partial<Pose> = {
  nod: -0.12,
  leftFront: 1.3,
  leftDown: 1.0,
  leftElbow: 0.2,
  rightFront: 1.3,
  rightDown: 1.0,
  rightElbow: 0.2,
  leftThigh: 0.4,
  rightThigh: -0.25,
  rightKnee: -0.3,
  split: 0.12,
};
/** 한 발을 들고 두 손으로 그 발의 양말을 잡아당긴다 */
const HOP: Partial<Pose> = {
  nod: 0.2,
  leftFront: 1.0,
  leftDown: 1.05,
  leftElbow: 0.25,
  rightFront: 1.0,
  rightDown: 1.05,
  rightElbow: 0.25,
  leftThigh: 1.35,
  leftKnee: -0.75,
  rightKnee: -0.15,
};
/** 찾았다: 찾은 짝을 오른손에 번쩍 */
const SHOW: Partial<Pose> = { rightFront: 0.2, rightDown: -2.05, rightElbow: 0.1, nod: -0.22 };
/** 다른 무늬다: 오른팔을 쭉 뻗어 들고 갸웃 */
const JUNK: Partial<Pose> = {
  lean: -0.1,
  nod: 0.06,
  cock: 0.34,
  look: 0.3,
  rightFront: 1.05,
  rightDown: 0.45,
  rightElbow: 0.2,
};
/** 두 손을 가슴 앞에 모아 돌돌 만다 */
const ROLL: Partial<Pose> = {
  lean: 0.12,
  nod: 0.14,
  leftFront: 1.15,
  leftDown: 1.0,
  leftElbow: 1.0,
  rightFront: 1.15,
  rightDown: 1.0,
  rightElbow: 1.0,
};
/** 어깨 너머 뒤의 서랍으로 휙 던진다: 왼팔을 머리 위로 넘기고 몸을 젖힌다 */
const THROW: Partial<Pose> = {
  lean: -0.28,
  side: -0.12,
  twist: -0.3,
  look: -0.55,
  nod: -0.2,
  leftFront: -0.35,
  leftDown: -1.9,
  leftElbow: 0.1,
  rightFront: 0.9,
  rightDown: 0.9,
  rightThigh: 0.5,
  rightKnee: -0.6,
};
/** 머리를 긁는다: 오른손이 머리로, 고개는 갸웃 */
const SCRATCH: Partial<Pose> = {
  nod: 0.05,
  cock: 0.3,
  rightFront: 0,
  rightDown: -0.72,
  rightElbow: 0,
  rightFold: 1.9,
};
/** 아니네: 두 손을 벌려 으쓱 */
const SHRUG: Partial<Pose> = {
  lean: -0.06,
  cock: -0.32,
  leftFront: 0.55,
  leftDown: 0.5,
  leftElbow: 1.1,
  rightFront: 0.55,
  rightDown: 0.5,
  rightElbow: 1.1,
};
/** 야!: 두 팔을 번쩍 들고 몸을 젖힌다 */
const GASP: Partial<Pose> = { ...ARMS_UP, lean: -0.2, nod: -0.15, look: -0.4 };
/** 엉덩방아: 뒤로 주저앉아 두 팔과 두 다리가 들린다 */
const FALL: Partial<Pose> = {
  squat: 1,
  lean: -0.38,
  nod: -0.3,
  leftFront: 0.3,
  leftDown: -0.9,
  leftElbow: 0.3,
  rightFront: 0.3,
  rightDown: -0.9,
  rightElbow: 0.3,
  leftThigh: 2.0,
  rightThigh: 1.7,
  leftKnee: -0.35,
  rightKnee: -0.2,
  split: 0.4,
};
/** 누웠다: 팔다리를 대자로 */
const REST: Partial<Pose> = {
  squat: 1,
  lean: -0.05,
  nod: -0.1,
  leftFront: 0,
  leftDown: 0.25,
  leftElbow: 0.1,
  rightFront: 0,
  rightDown: 0.25,
  rightElbow: 0.1,
  leftThigh: 0.08,
  rightThigh: 0.08,
  split: 0.22,
};
const POSES: Partial<Record<HeroAct, Partial<Pose>>> = {
  show: SHOW,
  junk: JUNK,
  roll: ROLL,
  throw: THROW,
  shrug: SHRUG,
  gasp: GASP,
  scratch: SCRATCH,
  fall: FALL,
  rest: REST,
};

/** 몸짓이 이어지는 시간(초) */
const THROW_SECONDS = 0.4,
  SHRUG_SECONDS = 0.5;
/** 몸의 크기와, 앉았을 때 몸 가운데의 높이(m) */
const BODY_SCALE = 1.15,
  HIP_HEIGHT = 0.31;
/** 침대로 넘어가 눕는 데 걸리는 시간(초) */
const FLOP_SECONDS = 0.75;
/** 누웠을 때 등에서 몸 가운데까지(m) — 등이 요에 닿게 그만큼 띄운다 */
const BACK_DEPTH = 0.2;
/** 누워서 화면 쪽으로 돌아눕는 각(라디안) */
const SIDE_SLEEP = 0.95;
/** 이 빠르기(m/s)면 다리를 가장 크게 젓는다 */
const RUN_SPEED = 2.2;

/** 내 아바타 */
export class Hero {
  readonly root = new THREE.Group();
  /** 두 손이 모이는 자리(세계) — 켤레가 여기서 말린다 */
  readonly hands = new THREE.Vector3();
  /** 머리 위(세계) — 말풍선이 뜬다 */
  readonly crown = new THREE.Vector3();
  /** 두 손바닥(세계): 왼손은 내가 든 한 짝, 오른손은 꺼낸 것 */
  readonly leftPalm = new THREE.Vector3();
  readonly rightPalm = new THREE.Vector3();
  /** 양말이 신긴 발(세계) */
  readonly foot = new THREE.Vector3();
  private readonly pose: Pose = { ...STAND };
  private readonly want: Pose = { ...STAND };
  private act: HeroAct = "idle";
  /** 손가락이 끄는 정도(0..)와 저쪽이 주는 힘(0..1) */
  private pull = 0;
  private tension = 0;
  /** 지금 몸짓이 남은 시간(초)과 그다음에 이어질 몸짓 */
  private left = 0;
  private after: { act: HeroAct; seconds: number } | null = null;
  /** 선 자리와 가려는 자리(바닥), 다 가서 볼 쪽 */
  private readonly at = { x: HOME.x, z: HOME.z };
  private readonly goal = { x: HOME.x, z: HOME.z };
  private faceYaw = 0;
  private yaw = 0;
  /** 달리는 정도(0..1)와 걸음의 박자 */
  private run = 0;
  private stride = 0;
  private time = 0;
  /** 누운 정도(0..1)·눕기 시작한 자리·깡충 뛴 정도 */
  private lying = 0;
  private readonly flopFrom = new THREE.Vector3();
  private bounce = 0;
  /** 두 손의 살(점) — 손바닥이 어디 있는지 재는 데 쓴다 */
  private palms: { left: SkinPoint[]; right: SkinPoint[] } | null = null;

  constructor(private readonly actor: Actor) {
    actor.root.scale.setScalar(BODY_SCALE);
    this.root.add(actor.root);
    this.root.rotation.order = "YXZ";
    this.update(0);
  }

  /** 그 자리로 뛰어가 (toX, toZ) 쪽을 보고 두 손으로 양말을 쥔다. isOnFoot: 내 발의 양말이면 제자리에서 한 발을 든다 */
  grab(x: number, z: number, toX: number, toZ: number, isOnFoot: boolean) {
    this.goal.x = x;
    this.goal.z = z;
    const gapX = toX - x,
      gapZ = toZ - z,
      toward = Math.atan2(gapX, gapZ);
    this.faceYaw = isOnFoot ? 0 : toward;
    this.pull = 0;
    this.tension = 0;
    const act = isOnFoot ? "hop" : "tug";
    this.play(act, Infinity);
  }

  /** 당기는 중: 끄는 정도와 저쪽이 주는 힘 */
  strain(pull: number, tension: number) {
    this.pull = pull;
    this.tension = tension;
  }

  /** 양말을 놓는다(손가락을 뗐다) */
  letGo() {
    this.pull = 0;
    this.tension = 0;
    if (this.act === "tug" || this.act === "hop") this.play("idle", 0);
  }

  /** 놓쳐서 뒤로 엉덩방아를 찧는다 */
  fall(seconds: number) {
    this.pull = 0;
    this.tension = 0;
    this.play("fall", seconds);
    this.bounce = -1;
  }

  /** 찾은 짝을 번쩍 든다 */
  show(seconds: number) {
    this.faceYaw = 0;
    this.play("show", seconds);
    this.bounce = 1;
  }

  /** 다른 무늬를 팔을 뻗어 들고 갸웃한 뒤 으쓱한다 */
  frown(seconds: number) {
    this.faceYaw = 0;
    this.play("junk", seconds);
    this.after = { act: "shrug", seconds: SHRUG_SECONDS };
  }

  /** 두 손으로 말아(rollSeconds) 어깨 너머 서랍으로 던지고 제자리로 돌아간다 */
  rollAndThrow(rollSeconds: number) {
    this.faceYaw = 0;
    this.play("roll", rollSeconds);
    this.after = { act: "throw", seconds: THROW_SECONDS };
  }

  /** 머리를 긁는다 */
  scratch(seconds: number) {
    this.play("scratch", seconds);
  }

  /** 두 팔을 번쩍 든다(고양이가 꺼내 간다, 물고 달아난다) */
  gasp(seconds: number) {
    this.play("gasp", seconds);
    this.bounce = 1;
  }

  /** 그 자리(바닥)로 간다 */
  goTo(x: number, z: number) {
    this.goal.x = x;
    this.goal.z = z;
    this.faceYaw = 0;
  }

  /** 침대로 넘어가 눕는다(침대 옆에서 뛰어든다) */
  rest() {
    this.flopFrom.copy(BED_REST);
    this.flopFrom.x += 0.9;
    this.flopFrom.y = 0;
    this.flopFrom.z += 1.3;
    this.play("rest", Infinity);
  }

  /** 도로 방 한가운데 선다(새 판) */
  reset() {
    this.act = "idle";
    this.after = null;
    this.left = 0;
    this.lying = 0;
    this.yaw = 0;
    this.faceYaw = 0;
    this.goal.x = this.at.x = HOME.x;
    this.goal.z = this.at.z = HOME.z;
    Object.assign(this.pose, STAND);
  }

  /** 한 프레임 */
  update(dt: number) {
    this.time += dt;
    this.left -= dt;
    if (this.left <= 0 && this.act !== "idle") {
      const next = this.after;
      this.after = null;
      this.act = next?.act ?? "idle";
      this.left = next?.seconds ?? 0;
    }
    const isThere = this.settle(dt);
    this.choose(isThere);
    const isSnappy =
        this.act === "tug" || this.act === "hop" || this.act === "throw" || this.act === "show",
      rate = isSnappy ? 20 : 13;
    const { pose, want } = this;
    for (const key of Object.keys(pose) as (keyof Pose)[])
      pose[key] += (want[key] - pose[key]) * ease(rate, dt);
    this.bounce *= 1 - ease(7, dt);
    this.place(dt);
    const { rig } = this.actor;
    if (!rig) return;
    this.emptyHands(rig);
    this.apply(rig);
    this.root.updateMatrixWorld(true);
    this.measure(rig);
  }

  dispose() {
    this.root.removeFromParent();
    this.actor.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private play(act: HeroAct, seconds: number) {
    // 누운 뒤에는 일어나지 않는다
    if (this.act === "rest") return;
    this.act = act;
    this.left = seconds;
    this.after = null;
  }

  // 가려는 자리로 뛴다. 다 갔으면 true
  private settle(dt: number): boolean {
    const { at, goal } = this;
    const drawn = ease(11, dt),
      pull = REDUCED_MOTION ? 1 : drawn,
      gapX = goal.x - at.x,
      gapZ = goal.z - at.z,
      gap = Math.hypot(gapX, gapZ),
      stepX = gapX * pull,
      stepZ = gapZ * pull;
    at.x += stepX;
    at.z += stepZ;
    const step = Math.hypot(stepX, stepZ),
      speed = dt > 0 ? step / dt : 0,
      pace = speed / RUN_SPEED,
      hurry = Math.min(1, pace);
    this.run += (hurry - this.run) * ease(16, dt);
    this.stride += dt * (9 + speed * 2.2);
    // 뛰는 동안은 가는 쪽을, 다 가면 볼 쪽을 본다
    const isFar = gap > 0.22,
      heading = isFar ? Math.atan2(gapX, gapZ) : this.faceYaw,
      turn = heading - this.yaw,
      sine = Math.sin(turn),
      cosine = Math.cos(turn),
      shortest = Math.atan2(sine, cosine);
    this.yaw += shortest * ease(16, dt);
    return !isFar;
  }

  // 이번 프레임에 가려는 몸짓을 want 에 담는다
  private choose(isThere: boolean) {
    const { want, act, time } = this;
    Object.assign(want, STAND);
    const lookPhase = time * 1.6;
    // 두리번거린다
    if (act === "idle") want.look = Math.sin(lookPhase) * 0.4;
    const drawn = Math.min(1.3, this.pull);
    if (act === "tug" && isThere) {
      Object.assign(want, TUG);
      // 끄는 만큼 뒤로 젖히고 무릎을 굽혀 버틴다
      want.lean = -0.1 - drawn * 0.5;
      want.nod = -0.12 - drawn * 0.2;
      want.leftKnee = -drawn * 0.25;
      want.rightKnee = -0.3 - drawn * 0.4;
    }
    if (act === "hop") {
      Object.assign(want, HOP);
      want.lean = 0.3 - drawn * 0.55;
      want.leftThigh = 1.35 + drawn * 0.3;
    }
    const posed = POSES[act];
    if (posed) Object.assign(want, posed);
    if (act === "scratch") {
      const rubPhase = time * 22;
      want.rightFold += Math.sin(rubPhase) * 0.14;
    }
  }

  // 몸이 놓인 자리와 기울기: 서서 뛰어다니고, 당길 때는 끄는 만큼 뒤로 물러나 부들거리고, 끝에는 포물선으로 침대에 넘어가 눕는다
  private place(dt: number) {
    const { root, at } = this;
    const still = REDUCED_MOTION ? 0 : 1,
      isResting = this.act === "rest",
      isHopping = this.act === "hop",
      hopPhase = this.time * 11,
      hopWave = Math.sin(hopPhase),
      hop = isHopping ? Math.abs(hopWave) * 0.14 * still : 0,
      stepPhase = this.stride * 2,
      stepWave = Math.sin(stepPhase),
      trot = Math.abs(stepWave) * 0.06 * this.run * still,
      // 끄는 만큼 뒤로 물러나고, 저쪽이 힘을 주면 부들부들 떤다
      back = Math.min(1.3, this.pull) * (isHopping ? 0.1 : 0.32),
      shiverPhase = this.time * 46,
      shiver = Math.sin(shiverPhase) * 0.014 * this.tension * still,
      x = at.x - Math.sin(this.yaw) * back + shiver,
      y = hop + trot + Math.max(0, this.bounce) * 0.12,
      z = at.z - Math.cos(this.yaw) * back;
    const stride = REDUCED_MOTION ? 1 : dt / FLOP_SECONDS,
      lain = this.lying + stride;
    if (isResting) this.lying = Math.min(1, lain);
    const along = this.lying,
      eased = along * along * (3 - 2 * along),
      swing = along * Math.PI,
      arc = Math.sin(swing) * 0.55,
      landed = BED_REST.y + BACK_DEPTH;
    if (isResting) {
      root.position.lerpVectors(this.flopFrom, BED_REST, eased);
      root.position.y = eased * landed + arc;
    } else root.position.set(x, y, z);
    // 머리가 베개(오른쪽 끝)로 가게 눕는다
    const quarter = Math.PI / 2,
      yaw = this.yaw * (1 - eased) - quarter * eased,
      pitch = -quarter * eased;
    root.rotation.set(pitch, yaw, 0);
    // 누우면 화면 쪽으로 돌아눕는다 — 얼굴이 보인다
    this.actor.root.rotation.y = SIDE_SLEEP * eased;
  }

  private apply(rig: Rig) {
    const { pose, time, bounce, run } = this;
    const { faceDir, leftDir } = rig;
    const still = REDUCED_MOTION ? 0.3 : 1;
    const breathPhase = time * 2.1,
      breath = Math.sin(breathPhase) * 0.025;
    const swayPhase = time * 1.3,
      sway = Math.sin(swayPhase) * 0.03 * still;
    const { tilt } = this.actor;
    const dip = Math.min(0, bounce) * 0.08 * still,
      center = BODY_CENTER + (HIP_HEIGHT - BODY_CENTER) * pose.squat + dip;
    tilt.position.set(0, center, 0);
    tilt.rotation.set(0, 0, 0);
    const hipSide = (pose.side + sway) * leftDir,
      hipTwist = pose.twist * faceDir * leftDir;
    const runLean = run * 0.22,
      hipLean = -(pose.lean + runLean) * 0.45,
      hipTilt = hipSide * 0.4;
    poseBone(rig, "Hips", hipLean, hipTilt);
    const spineLean = breath - (pose.lean + runLean) * 0.6,
      spineSide = hipSide * 0.6;
    poseBone(rig, "Spine01", spineLean, spineSide, hipTwist);
    const neckSide = pose.cock * leftDir;
    poseBone(rig, "neck", 0, neckSide);
    const headTurn = pose.look * faceDir * leftDir;
    poseBone(rig, "Head", -pose.nod, 0, headTurn);
    // 다리: 뛰면 번갈아 젓는다
    const swing = Math.sin(this.stride) * run,
      bend = Math.cos(this.stride) * run,
      leftBend = Math.max(0, bend),
      rightBend = Math.max(0, -bend),
      leftThigh = pose.leftThigh + swing * 0.8 + pose.lean * 0.4,
      rightThigh = pose.rightThigh - swing * 0.8 + pose.lean * 0.4,
      leftKnee = pose.leftKnee - leftBend,
      rightKnee = pose.rightKnee - rightBend,
      spread = pose.split * leftDir;
    poseBone(rig, "LeftUpLeg", leftThigh, spread);
    poseBone(rig, "RightUpLeg", rightThigh, -spread);
    poseBone(rig, "LeftLeg", leftKnee, 0);
    poseBone(rig, "RightLeg", rightKnee, 0);
    const wigglePhase = time * 9,
      wiggle = Math.sin(wigglePhase) * 0.3 * pose.squat * still;
    poseBone(rig, "LeftFoot", wiggle, 0);
    poseBone(rig, "RightFoot", 0, 0);
    const leftSide = pose.leftDown * leftDir,
      rightSide = -pose.rightDown * leftDir,
      rightFront = pose.rightFront + swing * 0.6;
    poseBone(rig, "LeftArm", pose.leftFront, leftSide);
    poseBone(rig, "RightArm", rightFront, rightSide);
    poseBone(rig, "LeftForeArm", pose.leftElbow, 0);
    const rightFold = pose.rightFold * leftDir;
    poseBone(rig, "RightForeArm", pose.rightElbow, rightFold);
    followHand(rig);
  }

  // 손·머리·발이 세계의 어디에 있나
  private measure(rig: Rig) {
    this.hands.set(0, 0.95, 0.42).applyMatrix4(this.root.matrixWorld);
    const top = 1.5 * BODY_SCALE - (BODY_CENTER - HIP_HEIGHT) * this.pose.squat * BODY_SCALE;
    this.crown.set(0, top, 0).applyMatrix4(this.root.matrixWorld);
    this.palms ??= {
      left: handSkinPoints(rig, rig.leftDir),
      right: handSkinPoints(rig, -rig.leftDir),
    };
    if (this.palms.left.length > 0) {
      palmCenter(rig, this.palms.left, this.leftPalm);
      rig.av.localToWorld(this.leftPalm);
    }
    if (this.palms.right.length > 0) {
      palmCenter(rig, this.palms.right, this.rightPalm);
      rig.av.localToWorld(this.rightPalm);
    }
    rig.B.LeftFoot?.getWorldPosition(this.foot);
  }

  // 두 손은 양말의 것이다 — 들고 있던 것과 보드는 내려놓는다(늦게 끼워질 수 있어 프레임마다)
  private emptyHands(rig: Rig) {
    this.actor.hideBoard();
    const { hand } = rig.worn;
    if (hand) hand.visible = false;
  }
}
