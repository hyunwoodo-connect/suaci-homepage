import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig } from "@/lib/avatar/rig-body";
import type { ArmSide } from "@/lib/avatar/rig-arm";
import { reachHand, shoulderAt } from "@/lib/avatar/rig-arm";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";
import { flop, FLOPPED } from "@/lib/game-kit/flop";
import { swing } from "@/lib/game-kit/maths";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { ShoeShape } from "./bootie";
import { measureShoe } from "./bootie";
import { HOME, SOFA_REST } from "./room";
import { ShoeTuck } from "./shoeTuck";

// 러그 뒤에 서서 양말 더미를 구경하는 내 아바타. 양말은 손님의 손가락이 고르고, 이 아이는 온몸으로 답한다:
// 짝이 맞으면 폴짝 뛰며 두 팔을 벌리고, 틀리면 갸웃하며 으쓱하고, 고양이가 서랍을 뒤지면 화들짝 놀란다.
// 마지막 한 짝의 짝을 못 찾으면 허리에 손을 얹고 갸웃거리다가 — 양말이 신긴 제 발을 들어 본다. 다 맞추면 소파에 벌렁 눕는다.
// 팔은 손이 갈 자리로 잡고(rig-arm) 어깨 위로는 들지 않는다 — 이 몸은 팔을 번쩍 들면 소매와 손이 깨진다

/** 몸짓 */
type HeroAct = "idle" | "cheer" | "shrug" | "gasp" | "scratch" | "foot" | "rest";

/** 뼈마다의 값: 한 몸짓은 이 표 하나다. 팔은 각도가 아니라 손이 갈 쪽으로 적는다(어깨에서 잰다) */
interface Pose {
  /** 허리를 앞으로 숙임 */
  lean: number;
  /** 고개를 숙임·돌림·갸웃 */
  nod: number;
  look: number;
  cock: number;
  /** 손이 갈 쪽: 그 팔의 바깥·위·앞, 그리고 팔 길이에 대한 거리(0..1) */
  leftOut: number;
  leftUp: number;
  leftFore: number;
  leftFar: number;
  rightOut: number;
  rightUp: number;
  rightFore: number;
  rightFar: number;
  /** 왼 다리: 허벅지를 앞으로 듦·무릎을 굽힘(음수) */
  leftThigh: number;
  leftKnee: number;
}

/** 두 손을 같은 쪽으로(바깥·위·앞·거리) */
function bothHands(out: number, up: number, fore: number, far: number): Partial<Pose> {
  return {
    leftOut: out,
    leftUp: up,
    leftFore: fore,
    leftFar: far,
    rightOut: out,
    rightUp: up,
    rightFore: fore,
    rightFar: far,
  };
}

/** 두 팔을 내리고 서 있다. 카메라가 위에서 내려다보므로 몸을 살짝 젖히고 고개를 들어 얼굴이 보이게 한다 */
const STAND: Pose = {
  lean: -0.12,
  nod: -0.32,
  look: 0,
  cock: 0,
  leftOut: 0.28,
  leftUp: -1,
  leftFore: 0.08,
  leftFar: 0.96,
  rightOut: 0.28,
  rightUp: -1,
  rightFore: 0.08,
  rightFar: 0.96,
  leftThigh: 0,
  leftKnee: 0,
};
const POSES: Record<Exclude<HeroAct, "idle" | "rest">, Partial<Pose>> = {
  /** 맞았다: 두 팔을 옆으로 활짝 벌리고 고개를 든다(어깨 위로는 안 올린다) */
  cheer: { ...bothHands(0.95, -0.2, 0.3, 0.9), lean: -0.1, nod: -0.18 },
  /** 틀렸다: 두 손을 옆으로 벌려 으쓱하며 갸웃 */
  shrug: { ...bothHands(0.75, -0.55, 0.35, 0.72), lean: -0.06, cock: 0.36 },
  /** 야!: 두 손을 몸 앞으로 내밀며 몸을 젖히고 서랍 쪽을 본다 */
  gasp: { ...bothHands(0.55, -0.3, 0.7, 0.8), lean: -0.2, nod: -0.15, look: -0.5 },
  /** 어디 갔지: 오른손을 허리에 얹고 고개를 갸웃거린다 */
  scratch: { nod: 0.05, cock: 0.3, rightOut: 0.55, rightUp: -0.75, rightFore: 0.25, rightFar: 0.6 },
  /** 내 발에 있었네: 양말이 신긴 왼발을 앞으로 들어 내려다본다. 두 팔은 옆으로 벌려 균형을 잡는다 */
  foot: {
    ...bothHands(0.85, -0.4, 0.2, 0.85),
    lean: 0.08,
    nod: 0.3,
    leftThigh: 1.05,
    leftKnee: -0.8,
  },
};

/** 몸짓이 이어지는 시간(초) */
const CHEER_SECONDS = 0.5,
  SHRUG_SECONDS = 0.65,
  GASP_SECONDS = 1;
/** 몸의 크기 */
const BODY_SCALE = 1.15;
/** 손은 어깨보다 이만큼은 아래에 있다(m) */
const BELOW_SHOULDER = 0.06;
/** 소파에 누웠을 때 말풍선이 뜨는 자리(세계) */
const REST_CROWN = new THREE.Vector3(-0.9, 1.25, -2);

/** 내 아바타 */
export class Hero {
  readonly root = new THREE.Group();
  /** 머리 위(세계) — 말풍선이 뜬다 */
  readonly crown = new THREE.Vector3();
  /** 양말이 신긴 발(왼발, 세계)과 그 발이 돌아간 정도 */
  readonly foot = new THREE.Vector3();
  readonly footTurn = new THREE.Quaternion();
  /** 그 발에 신긴 신발을 잰 것(처음 선 자세에서 한 번) — 덧신는 양말을 이 크기로 뜬다 */
  shoe: ShoeShape | null = null;
  /** 다른 발(오른발)의 같은 것들 — 다 맞추고 누우면 두 발에 다 신는다 */
  readonly otherFoot = new THREE.Vector3();
  readonly otherFootTurn = new THREE.Quaternion();
  otherShoe: ShoeShape | null = null;
  private tuck: ShoeTuck | null = null;
  private otherTuck: ShoeTuck | null = null;
  private readonly pose: Pose = { ...STAND };
  private readonly want: Pose = { ...STAND };
  private act: HeroAct = "idle";
  /** 지금 몸짓이 남은 시간(초) */
  private left = 0;
  /** 눕기 시작하고 지난 시간(초) */
  private rested = 0;
  private time = 0;
  /** 깡충 뛴 정도(저절로 잦아든다) */
  private bounce = 0;
  /** 팔 길이(어깨에서 손목까지, m) — 처음 한 번 잰다 */
  private armLong = 0;
  /** 서 있을 때 발뼈가 돌아가 있는 정도의 거꾸로 — 발이 얼마나 돌았는지 잰다 */
  private footRest: THREE.Quaternion | null = null;
  private otherFootRest: THREE.Quaternion | null = null;
  private readonly shoulder = new THREE.Vector3();
  private readonly way = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly lying = { from: HOME, to: SOFA_REST };

  constructor(private readonly actor: Actor) {
    this.root.add(actor.root);
    this.reset();
    this.update(0);
  }

  /** 짝이 맞았다: 폴짝 뛰며 두 팔을 벌린다 */
  cheer() {
    this.play("cheer", CHEER_SECONDS);
    this.bounce = 1;
  }

  /** 틀렸다: 갸웃하며 으쓱한다 */
  shrug() {
    this.play("shrug", SHRUG_SECONDS);
  }

  /** 깜짝 놀란다(고양이가 서랍을 뒤진다) */
  gasp() {
    this.play("gasp", GASP_SECONDS);
    this.bounce = 1;
  }

  /** 허리에 손을 얹고 갸웃거린다 */
  scratch(seconds: number) {
    this.play("scratch", seconds);
  }

  /** 양말이 신긴 발을 들어 보인다(그만둘 때까지) */
  liftFoot(isLifted: boolean) {
    if (isLifted && this.act !== "foot") this.play("foot", Infinity);
    if (!isLifted && this.act === "foot") this.play("idle", 0);
  }

  /** 양말을 덧신은 발의 신발을 오므린다(왼발 · 오른발) — 발목이 꺾여도 덧신 밖으로 나오지 않는다 */
  tuckShoes(left: boolean, right: boolean) {
    this.tuck?.set(left);
    this.otherTuck?.set(right);
  }

  /** 다 맞췄다: 소파로 폴짝 뛰어 벌렁 눕는다(새 판까지) */
  rest() {
    this.play("rest", Infinity);
    this.rested = 0;
  }

  /** 다 누웠나 */
  get isLaid(): boolean {
    return this.act === "rest" && this.rested >= FLOPPED;
  }

  /** 도로 제자리에 선다(새 판) */
  reset() {
    this.act = "idle";
    this.left = 0;
    this.bounce = 0;
    Object.assign(this.pose, STAND);
    const body = this.actor.root;
    body.position.set(0, 0, 0);
    body.rotation.set(0, 0, 0);
    body.scale.setScalar(BODY_SCALE);
    this.actor.tilt.position.set(0, BODY_CENTER, 0);
    this.actor.tilt.rotation.set(0, 0, 0);
    this.root.position.copy(HOME);
  }

  /** 한 프레임 */
  update(dt: number) {
    this.time += dt;
    this.left -= dt;
    if (this.left <= 0 && this.act !== "idle") this.act = "idle";
    const { rig } = this.actor;
    if (this.act === "rest") this.lie(dt, rig);
    else this.stand(dt, rig);
    this.root.updateMatrixWorld(true);
    if (rig) this.measure(rig);
  }

  dispose() {
    this.root.removeFromParent();
    this.actor.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private play(act: HeroAct, seconds: number) {
    // 누운 뒤에는 다른 몸짓을 하지 않는다
    if (this.act === "rest") return;
    this.act = act;
    this.left = seconds;
  }

  // 소파로 뛰어 눕는다: 자리와 몸짓은 모두 flop 이 잡는다(몸을 세계에 바로 놓는다)
  private lie(dt: number, rig: Rig | null) {
    this.rested += dt;
    this.root.position.set(0, 0, 0);
    flop(this.actor.root, rig, this.lying, this.rested, BODY_SCALE);
    this.crown.copy(REST_CROWN);
  }

  private stand(dt: number, rig: Rig | null) {
    const { pose, want, act, time } = this;
    Object.assign(want, STAND);
    // 가만히 있을 때는 더미를 이리저리 훑어본다
    if (act === "idle") want.look = swing(time, 1.3) * 0.32;
    if (act !== "idle" && act !== "rest") Object.assign(want, POSES[act]);
    if (act === "scratch") want.cock += swing(time, 9) * 0.12;
    const rate = act === "cheer" || act === "gasp" ? 20 : 12;
    for (const key of Object.keys(pose) as (keyof Pose)[])
      pose[key] += (want[key] - pose[key]) * ease(rate, dt);
    this.bounce *= 1 - ease(7, dt);
    const still = REDUCED_MOTION ? 0 : 1,
      hop = this.bounce * 0.14 * still,
      top = hop + 1.5 * BODY_SCALE;
    this.root.position.set(HOME.x, hop, HOME.z);
    this.crown.set(HOME.x, top, HOME.z);
    if (rig) this.apply(rig);
  }

  private apply(rig: Rig) {
    const { pose, time } = this,
      { faceDir, leftDir } = rig,
      still = REDUCED_MOTION ? 0.3 : 1,
      breath = swing(time, 2.1) * 0.025,
      sway = swing(time, 1.3) * 0.03 * still * leftDir,
      hipSway = sway * 0.4,
      spineSway = sway * 0.6,
      legOut = 0.07 * leftDir,
      hipLean = -pose.lean * 0.45,
      spineLean = breath - pose.lean * 0.6,
      neckSide = pose.cock * leftDir,
      headTurn = pose.look * faceDir * leftDir,
      // 든 발끝을 까딱인다 — 거기 양말이 있다
      lifted = pose.leftThigh > 1 ? 1 : pose.leftThigh,
      wiggle = swing(time, 10) * 0.35 * lifted * still;
    poseBone(rig, "Hips", hipLean, hipSway);
    poseBone(rig, "Spine01", spineLean, spineSway, 0);
    poseBone(rig, "neck", 0, neckSide);
    poseBone(rig, "Head", -pose.nod, 0, headTurn);
    poseBone(rig, "LeftUpLeg", pose.leftThigh, legOut);
    poseBone(rig, "RightUpLeg", 0, -legOut);
    poseBone(rig, "LeftLeg", pose.leftKnee, 0);
    poseBone(rig, "RightLeg", 0, 0);
    poseBone(rig, "LeftFoot", wiggle, 0);
    poseBone(rig, "RightFoot", 0, 0);
    this.root.updateMatrixWorld(true);
    this.armLong ||= armLength(rig);
    this.reach(rig, "left", pose.leftOut, pose.leftUp, pose.leftFore, pose.leftFar);
    this.reach(rig, "right", pose.rightOut, pose.rightUp, pose.rightFore, pose.rightFar);
    followHand(rig);
    // 두 손은 비워 둔다 — 들고 있던 것은 내려놓는다(늦게 끼워질 수 있어 프레임마다)
    if (rig.worn.hand) rig.worn.hand.visible = false;
  }

  // 손을 어깨에서 (바깥·위·앞) 쪽으로 팔 길이의 far 만큼 보낸다 — 어깨 위로는 가지 않는다
  private reach(rig: Rig, side: ArmSide, out: number, up: number, fore: number, far: number) {
    const sign = side === "left" ? 1 : -1,
      long = this.armLong * far,
      outward = out * sign;
    shoulderAt(rig, side, this.shoulder);
    this.way.set(outward, up, fore).normalize();
    this.spot.copy(this.shoulder).addScaledVector(this.way, long);
    const highest = this.shoulder.y - BELOW_SHOULDER;
    if (this.spot.y > highest) this.spot.y = highest;
    reachHand(rig, side, this.spot);
  }

  // 두 발이 세계의 어디에 있나. 처음(서 있는 자세)에는 신발도 잰다
  private measure(rig: Rig) {
    const bone = rig.B.LeftFoot,
      other = rig.B.RightFoot;
    if (!bone || !other) return;
    bone.getWorldPosition(this.foot);
    bone.getWorldQuaternion(this.turn);
    const isFirst = this.footRest === null;
    this.footRest ??= this.turn.clone().invert();
    this.footTurn.copy(this.turn).multiply(this.footRest);
    if (isFirst) this.shoe = measureShoe(rig, bone, this.foot, this.footTurn);
    other.getWorldPosition(this.otherFoot);
    other.getWorldQuaternion(this.turn);
    this.otherFootRest ??= this.turn.clone().invert();
    this.otherFootTurn.copy(this.turn).multiply(this.otherFootRest);
    if (!isFirst) return;
    this.otherShoe = measureShoe(rig, other, this.otherFoot, this.otherFootTurn);
    // 다 잰 뒤에 — 오므린 신발을 재지 않는다
    this.tuck = new ShoeTuck(rig, bone);
    this.otherTuck = new ShoeTuck(rig, other);
  }
}

/* ─── 내부 ─────────────────────────── */

// 어깨에서 손목까지의 길이(m)
function armLength(rig: Rig): number {
  const upper = rig.B.LeftArm,
    fore = rig.B.LeftForeArm,
    hand = rig.B.LeftHand;
  if (!upper || !fore || !hand) return 0.4;
  const top = new THREE.Vector3().setFromMatrixPosition(upper.matrixWorld),
    joint = new THREE.Vector3().setFromMatrixPosition(fore.matrixWorld),
    wrist = new THREE.Vector3().setFromMatrixPosition(hand.matrixWorld);
  return top.distanceTo(joint) + joint.distanceTo(wrist);
}
