import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig } from "@/lib/avatar/rig-body";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { BED_REST, SEAT } from "./room";

// 러그에 다리를 뻗고 앉은 내 아바타. 화면 쪽을 보고 앉아 손짓마다 몸으로 답한다:
// 누른 양말 쪽으로 몸을 숙여 손을 뻗고, 맞추면 두 손으로 돌돌 말아 옆의 서랍에 넣고, 아까 본 걸 틀리면 머리를 긁는다.
// 고양이가 꺼내 가면 두 팔을 번쩍, 깔고 앉으면 휘휘 쫓는다. 다 개면 뒤의 침대로 벌렁 눕는다

/** 몸짓 */
export type HeroAct =
  "idle" | "reach" | "roll" | "tuck" | "scratch" | "puzzled" | "gasp" | "shoo" | "rest";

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
  /** 다리를 앞으로 뻗음(0 이면 몸과 한 줄)·벌림 */
  legs: number;
  split: number;
}

/** 앉아서 기다린다: 두 손은 무릎 앞에 */
const SIT: Pose = {
  lean: 0.04,
  side: 0,
  twist: 0,
  nod: -0.22,
  look: 0,
  cock: 0,
  leftFront: 0.75,
  leftDown: 1.2,
  leftElbow: 0.25,
  rightFront: 0.75,
  rightDown: 1.2,
  rightElbow: 0.25,
  rightFold: 0,
  legs: 1.5,
  split: 0.6,
};
/** 두 손을 가슴 앞에 모아 돌돌 만다 */
const ROLL: Partial<Pose> = {
  lean: 0.2,
  nod: 0.4,
  leftFront: 1.15,
  leftDown: 1.0,
  leftElbow: 1.0,
  rightFront: 1.15,
  rightDown: 1.0,
  rightElbow: 1.0,
};
/** 왼손으로 옆의 서랍에 쏙 넣는다 */
const TUCK: Partial<Pose> = {
  lean: 0.1,
  side: -0.3,
  twist: -0.35,
  look: -0.5,
  nod: 0.3,
  leftFront: 0.25,
  leftDown: 0.75,
  leftElbow: 0.05,
};
/** 머리를 긁는다: 오른손이 머리로, 고개는 갸웃 */
const SCRATCH: Partial<Pose> = {
  lean: 0,
  nod: 0.05,
  cock: 0.3,
  rightFront: 0,
  rightDown: -0.72,
  rightElbow: 0,
  rightFold: 1.9,
};
/** 어라: 고개만 갸웃 */
const PUZZLED: Partial<Pose> = { lean: 0.05, nod: 0.1, cock: -0.25 };
/** 야!: 두 팔을 번쩍 들고 몸을 젖힌다 */
const GASP: Partial<Pose> = {
  lean: -0.2,
  nod: -0.15,
  look: -0.4,
  leftFront: 0.2,
  leftDown: -0.9,
  leftElbow: 0.5,
  rightFront: 0.2,
  rightDown: -0.9,
  rightElbow: 0.5,
};
/** 누웠다: 팔다리를 대자로 */
const REST: Partial<Pose> = {
  lean: -0.05,
  nod: -0.1,
  side: 0,
  twist: 0,
  look: 0,
  leftFront: 0,
  leftDown: 0.25,
  leftElbow: 0.1,
  rightFront: 0,
  rightDown: 0.25,
  rightElbow: 0.1,
  legs: 0.08,
  split: 0.22,
};

/** 몸짓이 이어지는 시간(초) */
const REACH_SECONDS = 0.3,
  SHOO_SECONDS = 0.34,
  PUZZLED_SECONDS = 0.6,
  GASP_SECONDS = 1.3;
/** 앉았을 때 엉덩이 높이(m)와 몸의 크기 */
const HIP_HEIGHT = 0.31,
  BODY_SCALE = 1.3;
/** 침대로 넘어가 눕는 데 걸리는 시간(초) */
const FLOP_SECONDS = 0.75;
/** 누웠을 때 등에서 몸 가운데까지(m) — 등이 요에 닿게 그만큼 띄운다 */
const BACK_DEPTH = 0.2;

/** 내 아바타 */
export class Hero {
  readonly root = new THREE.Group();
  /** 두 손이 모이는 자리(세계) — 맞춘 양말이 여기로 모인다 */
  readonly hands = new THREE.Vector3();
  /** 머리 위(세계) — 말풍선이 여기 뜬다 */
  readonly crown = new THREE.Vector3();
  private readonly pose: Pose = { ...SIT };
  private readonly want: Pose = { ...SIT };
  private act: HeroAct = "idle";
  /** 지금 몸짓이 남은 시간(초)과 그다음에 이어질 몸짓 */
  private left = 0;
  private after: { act: HeroAct; seconds: number } | null = null;
  /** 손을 뻗는 곳(내 몸 기준: 옆·앞) */
  private readonly aim = { side: 0, ahead: 1 };
  private time = 0;
  /** 앉은 채로 보는 쪽(라디안) */
  private facing = 0;
  /** 누운 정도(0..1)와 깡충 뛴 정도 */
  private lying = 0;
  private bounce = 0;
  private readonly local = new THREE.Vector3();

  constructor(private readonly actor: Actor) {
    actor.root.scale.setScalar(BODY_SCALE);
    this.root.add(actor.root);
    this.root.rotation.order = "YXZ";
    this.root.position.copy(SEAT);
    this.update(0);
  }

  /** 앉은 채로 몸을 그쪽으로 돌린다(눕힌 화면에서는 옆에 놓인 더미를 본다) */
  face(yaw: number) {
    this.facing = yaw;
  }

  /** 그 자리(세계)의 양말로 손을 뻗는다 */
  reach(at: THREE.Vector3) {
    this.local.copy(at);
    this.root.worldToLocal(this.local);
    this.aim.side = this.local.x;
    this.aim.ahead = Math.max(0.2, this.local.z);
    this.play("reach", REACH_SECONDS);
  }

  /** 두 손으로 말아(rollSeconds) 서랍에 넣는다(tuckSeconds) */
  rollAndTuck(rollSeconds: number, tuckSeconds: number) {
    this.play("roll", rollSeconds);
    this.after = { act: "tuck", seconds: tuckSeconds };
    this.bounce = 1;
  }

  /** 머리를 긁는다 */
  scratch(seconds: number) {
    this.play("scratch", seconds);
  }

  /** 갸웃한다(처음 보는 둘이 안 맞았다) */
  wonder() {
    if (this.act === "idle" || this.act === "reach") this.play("puzzled", PUZZLED_SECONDS);
  }

  /** 고양이가 꺼내 간다: 두 팔을 번쩍 */
  gasp() {
    this.play("gasp", GASP_SECONDS);
  }

  /** 깔고 앉은 고양이를 쫓는다(그 자리로 손을 휘휘) */
  shoo(at: THREE.Vector3) {
    this.reach(at);
    this.play("shoo", SHOO_SECONDS);
  }

  /** 침대로 넘어가 눕는다 */
  rest() {
    this.play("rest", Infinity);
  }

  /** 도로 러그에 앉는다(새 판) */
  sit() {
    this.act = "idle";
    this.after = null;
    this.left = 0;
    this.lying = 0;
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
    this.choose();
    const isSnappy = this.act === "reach" || this.act === "shoo" || this.act === "tuck",
      rate = isSnappy ? 24 : 13;
    const { pose, want } = this;
    for (const key of Object.keys(pose) as (keyof Pose)[])
      pose[key] += (want[key] - pose[key]) * ease(rate, dt);
    this.bounce *= 1 - ease(7, dt);
    this.settle(dt);
    const { rig } = this.actor;
    if (!rig) return;
    this.emptyHands(rig);
    this.apply(rig);
    this.root.updateMatrixWorld(true);
    this.hands.set(0, 0.62, 0.5).applyMatrix4(this.root.matrixWorld);
    this.crown.set(0, 1.5, 0).applyMatrix4(this.root.matrixWorld);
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

  // 이번 프레임에 가려는 몸짓을 want 에 담는다
  private choose() {
    const { want, act, time } = this;
    Object.assign(want, SIT);
    if (act === "roll") Object.assign(want, ROLL);
    if (act === "tuck") Object.assign(want, TUCK);
    if (act === "puzzled") Object.assign(want, PUZZLED);
    if (act === "gasp") Object.assign(want, GASP);
    if (act === "rest") Object.assign(want, REST);
    if (act === "scratch") {
      Object.assign(want, SCRATCH);
      const rubPhase = time * 22;
      want.rightFold += Math.sin(rubPhase) * 0.14;
    }
    if (act !== "reach" && act !== "shoo") return;
    // 누른 쪽 손을 그 양말로 뻗는다: 멀수록 더 숙이고, 옆이면 몸을 튼다
    const { side, ahead } = this.aim,
      turn = Math.atan2(side, ahead),
      span = ahead / 2.6,
      far = THREE.MathUtils.clamp(span, 0, 1);
    want.lean = 0.3 + far * 0.4;
    want.twist = turn * 0.5;
    want.look = turn * 0.6;
    want.nod = 0.45;
    const wavePhase = time * 30,
      wave = act === "shoo" ? Math.sin(wavePhase) * 0.3 : 0;
    const front = 1.25 + wave,
      down = 0.72 - far * 0.2 + Math.abs(turn) * 0.25;
    if (side >= 0) {
      want.leftFront = front;
      want.leftDown = down;
      want.leftElbow = 0;
    } else {
      want.rightFront = front;
      want.rightDown = down;
      want.rightElbow = 0;
    }
  }

  // 몸이 놓인 자리: 앉아 있다가, 누우면 포물선으로 침대에 넘어가 눕는다
  private settle(dt: number) {
    const isResting = this.act === "rest",
      stride = REDUCED_MOTION ? 1 : dt / FLOP_SECONDS;
    const lain = this.lying + stride;
    if (isResting) this.lying = Math.min(1, lain);
    const along = this.lying,
      eased = along * along * (3 - 2 * along),
      swing = along * Math.PI,
      arc = Math.sin(swing) * 0.55,
      landed = BED_REST.y + BACK_DEPTH;
    const { root } = this;
    root.position.lerpVectors(SEAT, BED_REST, eased);
    root.position.y = eased * landed + arc;
    // 머리가 베개(오른쪽 끝)로 가게 눕는다
    const yaw = this.facing * (1 - eased) - (Math.PI / 2) * eased,
      pitch = (-Math.PI / 2) * eased;
    root.rotation.set(pitch, yaw, 0);
  }

  private apply(rig: Rig) {
    const { pose, time, bounce } = this;
    const { faceDir, leftDir } = rig;
    const still = REDUCED_MOTION ? 0.3 : 1;
    const breathPhase = time * 2.1,
      breath = Math.sin(breathPhase) * 0.025;
    const swayPhase = time * 1.3,
      sway = Math.sin(swayPhase) * 0.03 * still;
    const { tilt } = this.actor;
    const seated = HIP_HEIGHT + bounce * 0.07 * still;
    tilt.position.set(0, seated, 0);
    tilt.rotation.set(0, 0, 0);
    const hipSide = (pose.side + sway) * leftDir,
      hipTwist = pose.twist * faceDir * leftDir;
    const hipLean = -pose.lean * 0.45,
      hipTilt = hipSide * 0.4;
    poseBone(rig, "Hips", hipLean, hipTilt);
    const spineLean = breath - pose.lean * 0.6,
      spineSide = hipSide * 0.6;
    poseBone(rig, "Spine01", spineLean, spineSide, hipTwist);
    const neckSide = pose.cock * leftDir;
    poseBone(rig, "neck", 0, neckSide);
    const headTurn = pose.look * faceDir * leftDir;
    poseBone(rig, "Head", -pose.nod, 0, headTurn);
    // 숙인 만큼 다리를 더 들어야 다리가 바닥에 남는다
    const wigglePhase = time * 2.6,
      wiggle = Math.sin(wigglePhase) * 0.05 * still,
      thigh = pose.legs + pose.lean * 0.45,
      spread = pose.split * leftDir;
    poseBone(rig, "LeftUpLeg", thigh, spread);
    poseBone(rig, "RightUpLeg", thigh, -spread);
    poseBone(rig, "LeftLeg", -0.12, 0);
    poseBone(rig, "RightLeg", -0.12, 0);
    poseBone(rig, "LeftFoot", wiggle, 0);
    poseBone(rig, "RightFoot", -wiggle, 0);
    const leftSide = pose.leftDown * leftDir,
      rightSide = -pose.rightDown * leftDir;
    poseBone(rig, "LeftArm", pose.leftFront, leftSide);
    poseBone(rig, "RightArm", pose.rightFront, rightSide);
    poseBone(rig, "LeftForeArm", pose.leftElbow, 0);
    const rightFold = pose.rightFold * leftDir;
    poseBone(rig, "RightForeArm", pose.rightElbow, rightFold);
    followHand(rig);
  }

  // 두 손은 양말의 것이다 — 들고 있던 것과 보드는 내려놓는다(늦게 끼워질 수 있어 프레임마다)
  private emptyHands(rig: Rig) {
    this.actor.hideBoard();
    const { hand } = rig.worn;
    if (hand) hand.visible = false;
  }
}
