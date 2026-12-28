import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig, SkinPoint } from "@/lib/avatar/rig-body";
import { followHand, handSkinPoints, palmCenter } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { BED_REST, SEAT } from "./room";
import type { FloorPoint } from "./spots";
import { AISLE, seatFor } from "./spots";

// 러그 한가운데 길에 다리를 뻗고 앉은 내 아바타 — 이 게임의 손은 이 아이의 손이다.
// 양말을 누르면 엉덩이로 그 줄까지 쓱 밀고 가서 몸을 기울여 제 손으로 그 양말을 짚는다(누름은 바로 먹고 몸이 뒤따라간다).
// 맞추면 두 손으로 돌돌 말아 어깨 너머 서랍으로 휙 던지고, 안 맞으면 어깨를 으쓱, 아까 본 걸 틀리면 머리를 긁는다.
// 고양이가 꺼내 가면 두 팔을 번쩍, 깔고 앉으면 휘휘 쫓는다. 다 개면 뒤의 침대로 벌렁 눕는다

/** 몸짓 */
export type HeroAct =
  "idle" | "reach" | "roll" | "throw" | "scratch" | "shrug" | "gasp" | "shoo" | "rest";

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
  lean: 0.1,
  nod: 0.12,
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
  leftDown: -1.15,
  leftElbow: 0.1,
  rightFront: 0.9,
  rightDown: 0.9,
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
/** 아니네: 두 손을 벌려 으쓱하고 고개를 갸웃 */
const SHRUG: Partial<Pose> = {
  lean: -0.06,
  nod: -0.05,
  cock: -0.32,
  leftFront: 0.55,
  leftDown: 0.5,
  leftElbow: 1.1,
  rightFront: 0.55,
  rightDown: 0.5,
  rightElbow: 1.1,
};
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
const REACH_SECONDS = 0.42,
  SHOO_SECONDS = 0.4,
  SHRUG_SECONDS = 0.55,
  THROW_SECONDS = 0.45,
  GASP_SECONDS = 1.3;
/** 앉았을 때 엉덩이 높이(m)와 몸의 크기 */
const HIP_HEIGHT = 0.31,
  BODY_SCALE = 1.3;
/** 침대로 넘어가 눕는 데 걸리는 시간(초) */
const FLOP_SECONDS = 0.75;
/** 누웠을 때 등에서 몸 가운데까지(m) — 등이 요에 닿게 그만큼 띄운다 */
const BACK_DEPTH = 0.2;
/** 누워서 화면 쪽으로 돌아눕는 각(라디안) */
const SIDE_SLEEP = 0.95;
/** 엉덩이로 밀고 갈 때 이 빠르기(m/s)면 몸이 가장 크게 뒤뚱거린다 */
const SCOOT_SPEED = 2.4;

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
  /** 짚으려는 것(세계)과 그쪽(+1 이면 화면 오른쪽 — 내 왼손) */
  private readonly touch = new THREE.Vector3();
  private reachSide = 1;
  /** 가려는 자리와 지금 앉은 자리(바닥) */
  private readonly goal: FloorPoint = { x: SEAT.x, z: SEAT.z };
  private readonly seat: FloorPoint = { x: SEAT.x, z: SEAT.z };
  /** 밀고 가는 빠르기(0..1)와 몸을 튼 각 */
  private scoot = 0;
  private yaw = 0;
  private time = 0;
  /** 누운 정도(0..1)·눕기 시작한 자리·깡충 뛴 정도 */
  private lying = 0;
  private readonly flopFrom = new THREE.Vector3();
  private bounce = 0;
  /** 두 손의 살(점): 왼손·오른손 — 손끝이 어디 있는지 재는 데 쓴다 */
  private palms: { left: SkinPoint[]; right: SkinPoint[] } | null = null;
  private readonly palm = new THREE.Vector3();

  constructor(private readonly actor: Actor) {
    actor.root.scale.setScalar(BODY_SCALE);
    this.root.add(actor.root);
    this.root.rotation.order = "YXZ";
    this.root.position.copy(SEAT);
    this.update(0);
  }

  /** 그 자리(세계)의 양말까지 엉덩이로 다가가 손으로 짚는다 */
  reach(at: THREE.Vector3) {
    this.aimAt(at);
    this.play("reach", REACH_SECONDS);
  }

  /** 두 손으로 말아(rollSeconds) 어깨 너머 서랍으로 던진다 */
  rollAndThrow(rollSeconds: number) {
    this.play("roll", rollSeconds);
    this.after = { act: "throw", seconds: THROW_SECONDS };
    this.bounce = 1;
  }

  /** 머리를 긁는다 */
  scratch(seconds: number) {
    this.play("scratch", seconds);
  }

  /** 으쓱한다(처음 보는 둘이 안 맞았다) */
  shrug() {
    this.play("shrug", SHRUG_SECONDS);
    this.bounce = -0.6;
  }

  /** 두 팔을 번쩍 든다(고양이가 꺼내 간다, 없어진 한 짝을 찾았다) */
  gasp(seconds = GASP_SECONDS) {
    this.play("gasp", seconds);
    this.bounce = 1;
  }

  /** 그 자리(세계)로 손을 휘휘 젓는다(깔고 앉은 고양이를 쫓는다, 숨을 만한 곳을 뒤진다) */
  shoo(at: THREE.Vector3) {
    this.aimAt(at);
    this.play("shoo", SHOO_SECONDS);
  }

  /** 침대로 넘어가 눕는다 */
  rest() {
    this.flopFrom.copy(this.root.position);
    this.play("rest", Infinity);
  }

  /** 도로 러그에 앉는다(새 판) */
  sit() {
    this.act = "idle";
    this.after = null;
    this.left = 0;
    this.lying = 0;
    this.yaw = 0;
    this.goal.x = this.seat.x = SEAT.x;
    this.goal.z = this.seat.z = SEAT.z;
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
    const isSnappy = this.act === "reach" || this.act === "shoo" || this.act === "throw",
      rate = isSnappy ? 22 : 13;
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
    this.followTouch(rig, dt);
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

  // 짚을 것을 정한다: 길을 따라 그 줄까지 가서, 그쪽 손을 뻗는다
  private aimAt(at: THREE.Vector3) {
    if (this.act === "rest") return;
    this.touch.copy(at);
    const seat = seatFor(at);
    this.goal.x = seat.x;
    this.goal.z = seat.z;
    this.reachSide = at.x >= seat.x ? 1 : -1;
  }

  // 이번 프레임에 가려는 몸짓을 want 에 담는다
  private choose() {
    const { want, act, time } = this;
    Object.assign(want, SIT);
    if (act === "roll") Object.assign(want, ROLL);
    if (act === "throw") Object.assign(want, THROW);
    if (act === "shrug") Object.assign(want, SHRUG);
    if (act === "gasp") Object.assign(want, GASP);
    if (act === "rest") Object.assign(want, REST);
    if (act === "scratch") {
      Object.assign(want, SCRATCH);
      const rubPhase = time * 22;
      want.rightFold += Math.sin(rubPhase) * 0.14;
    }
    if (act !== "reach" && act !== "shoo") return;
    // 그쪽 손을 옆으로 쭉 뻗고 몸을 기울인다: 멀수록 더 눕는다. 얼굴은 화면에 남게 고개는 조금만 돌린다
    const side = this.reachSide,
      dx = this.touch.x - this.seat.x,
      dz = this.touch.z - this.seat.z,
      span = (Math.hypot(dx, dz) - 0.35) / 0.6,
      far = THREE.MathUtils.clamp(span, 0, 1),
      // 바닥보다 높은 것(바구니 속)은 팔을 든다
      raised = this.touch.y / 0.6,
      high = THREE.MathUtils.clamp(raised, 0, 1);
    want.lean = 0.04;
    want.side = -side * (0.28 + far * 0.4) * (1 - high * 0.6);
    want.twist = -side * 0.12;
    want.look = -side * 0.35;
    // 몸이 누운 만큼 고개를 도로 세운다 — 얼굴이 화면에 남는다
    want.nod = -0.12;
    want.cock = -want.side * 0.8;
    const wavePhase = time * 30,
      wave = act === "shoo" ? Math.sin(wavePhase) * 0.28 : 0;
    const front = 0.28 + wave,
      down = 0.62 - far * 0.3 - high * 0.7;
    if (side > 0) {
      want.leftFront = front;
      want.leftDown = down;
      want.leftElbow = 0.04;
    } else {
      want.rightFront = front;
      want.rightDown = down;
      want.rightElbow = 0.04;
    }
  }

  // 몸이 놓인 자리: 길 위를 엉덩이로 밀고 다니다가, 누우면 포물선으로 침대에 넘어가 눕는다
  private settle(dt: number) {
    const { root, seat, goal } = this;
    const isResting = this.act === "rest",
      isReaching = this.act === "reach" || this.act === "shoo";
    const rate = isReaching ? 15 : 8,
      drawn = ease(rate, dt),
      pull = REDUCED_MOTION ? 1 : drawn,
      stepX = (goal.x - seat.x) * pull,
      stepZ = (goal.z - seat.z) * pull;
    seat.x += stepX;
    seat.z += stepZ;
    const speed = dt > 0 ? Math.hypot(stepX, stepZ) / dt : 0,
      pace = speed / SCOOT_SPEED,
      hurry = Math.min(1, pace);
    this.scoot += (hurry - this.scoot) * ease(14, dt);
    // 손을 뻗는 쪽으로 몸을 조금 튼다 — 다 짚은 뒤에도 그쪽을 보고 있다
    const turned = isReaching ? this.reachSide * 0.18 : this.yaw * 0.985;
    this.yaw += (turned - this.yaw) * ease(10, dt);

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
    } else root.position.set(seat.x, 0, seat.z);
    // 머리가 베개(오른쪽 끝)로 가게 눕는다. 밀고 갈 때는 엉덩이를 뒤뚱거린다
    const still = REDUCED_MOTION ? 0 : 1,
      waddlePhase = this.time * 21,
      waddle = Math.sin(waddlePhase) * 0.11 * this.scoot * still * (1 - eased),
      yaw = this.yaw * (1 - eased) - (Math.PI / 2) * eased,
      pitch = (-Math.PI / 2) * eased;
    root.rotation.set(pitch, yaw, waddle);
    // 누우면 화면 쪽으로 돌아눕는다 — 얼굴이 보인다
    this.actor.root.rotation.y = SIDE_SLEEP * eased;
  }

  // 뻗은 손이 그 양말에 닿도록 앉은 자리를 고친다(뼈의 각만으로는 손끝이 조금씩 빗나간다) — 길 밖으로는 나가지 않는다
  private followTouch(rig: Rig, dt: number) {
    if (this.act !== "reach" && this.act !== "shoo") return;
    this.palms ??= {
      left: handSkinPoints(rig, rig.leftDir),
      right: handSkinPoints(rig, -rig.leftDir),
    };
    const points = this.reachSide > 0 ? this.palms.left : this.palms.right;
    if (points.length === 0) return;
    palmCenter(rig, points, this.palm);
    rig.av.localToWorld(this.palm);
    const nudge = ease(12, dt),
      limit = AISLE.side + 0.12,
      x = this.goal.x + (this.touch.x - this.palm.x) * nudge,
      z = this.goal.z + (this.touch.z - this.palm.z) * nudge;
    this.goal.x = THREE.MathUtils.clamp(x, -limit, limit);
    const front = AISLE.frontZ + 0.2;
    this.goal.z = THREE.MathUtils.clamp(z, AISLE.backZ, front);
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
