import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig } from "@/lib/avatar/rig-body";
import type { ArmSide } from "@/lib/avatar/rig-arm";
import { reachHand, shoulderAt } from "@/lib/avatar/rig-arm";
import { fistCenter, gripHand } from "@/lib/avatar/rig-grip";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { ShoeShape } from "./bootie";
import { measureShoe } from "./bootie";
import { ShoeTuck } from "./shoeTuck";
import { HOME } from "./room";

// 거실 한가운데 서서 양말 한 짝을 쥐고 두리번거리는 내 아바타 — 이 게임의 손은 이 아이의 몸이다.
// 발끝을 잡으면 그 옆으로 뛰어가 두 주먹으로 양말을 쥐고, 손가락이 끄는 만큼 뒤로 젖혀 당긴다. 저쪽이 힘을 주면 부들부들 떨고,
// 놓치면 뒤로 휘청인다. 내 발에 신긴 한 짝은 한 발을 들고 깡충거리며 당긴다.
// 뽑으면 두 짝을 말아 뒤의 서랍으로 던지고, 다른 무늬면 팔을 뻗어 들고 갸웃한다. 다 찾으면 러그에 벌렁 누워 발끝을 까딱인다.
// 앉히지는 않는다 — 이 몸은 앉으면 치마가 판이 된다.
// 팔은 손이 갈 자리로 잡고(rig-arm) 어깨 위로는 들지 않는다 — 이 몸은 팔을 번쩍 들면 소매와 손이 깨진다. 양말은 주먹(rig-grip)에 건다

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
  | "lie";

/** 뼈마다의 값: 한 몸짓은 이 표 하나다. 팔은 각도가 아니라 손이 갈 쪽으로 적는다(어깨에서 잰다) */
interface Pose {
  /** 허리를 앞으로 숙임·옆으로 기울임·돌림 */
  lean: number;
  side: number;
  twist: number;
  /** 고개를 숙임·돌림·갸웃 */
  nod: number;
  look: number;
  cock: number;
  /** 손이 갈 쪽: 그 팔의 바깥·위·앞, 그리고 팔 길이에 대한 거리(0..1). 왼손은 내가 든 한 짝, 오른손은 꺼낸 것 */
  leftOut: number;
  leftUp: number;
  leftFore: number;
  leftFar: number;
  rightOut: number;
  rightUp: number;
  rightFore: number;
  rightFar: number;
  /** 다리: 허벅지를 앞으로 듦·무릎을 굽힘(음수)·벌림 */
  leftThigh: number;
  rightThigh: number;
  leftKnee: number;
  rightKnee: number;
  split: number;
  /** 주저앉은 정도(0..1) */
  squat: number;
  /** 벌렁 누운 정도(0..1) */
  lie: number;
}

/** 서서 한 짝을 가슴 아래 앞으로 내밀어 쥐고 있다(왼손) — 얼굴과 머리를 가리지 않는다 */
const STAND: Pose = {
  lean: 0,
  side: 0,
  twist: 0,
  nod: -0.08,
  look: 0,
  cock: 0,
  leftOut: 0.2,
  leftUp: -0.75,
  leftFore: 0.62,
  leftFar: 0.82,
  rightOut: 0.28,
  rightUp: -1,
  rightFore: 0.08,
  rightFar: 0.96,
  leftThigh: 0,
  rightThigh: 0,
  leftKnee: 0,
  rightKnee: 0,
  split: 0.07,
  squat: 0,
  lie: 0,
};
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
/** 두 손으로 양말을 쥐고 버틴다: 두 주먹을 몸 앞 아래로 모으고 한 발을 내디딘다(손은 양말 쪽으로 aim 이 다시 잡는다) */
const TUG: Partial<Pose> = {
  ...bothHands(-0.15, -0.5, 0.85, 0.9),
  nod: -0.12,
  leftThigh: 0.4,
  rightThigh: -0.25,
  rightKnee: -0.3,
  split: 0.12,
};
/** 한 발을 들고 두 손으로 그 발의 양말을 잡아당긴다 */
const HOP: Partial<Pose> = {
  ...bothHands(-0.1, -0.8, 0.6, 0.85),
  nod: 0.2,
  leftThigh: 1.35,
  leftKnee: -0.75,
  rightKnee: -0.15,
};
/** 찾았다: 찾은 짝을 쥔 오른 주먹을 가슴 아래 앞으로 내민다(얼굴을 가리지 않는다) */
const SHOW: Partial<Pose> = {
  rightOut: 0.2,
  rightUp: -0.5,
  rightFore: 0.85,
  rightFar: 0.85,
  nod: -0.16,
};
/** 다른 무늬다: 오른팔을 앞으로 쭉 뻗어 들고 갸웃 */
const JUNK: Partial<Pose> = {
  lean: -0.1,
  nod: 0.06,
  cock: 0.34,
  look: 0.3,
  rightOut: 0.45,
  rightUp: -0.3,
  rightFore: 0.85,
  rightFar: 0.97,
};
/** 두 손을 가슴 아래 앞에 모아 돌돌 만다 */
const ROLL: Partial<Pose> = { ...bothHands(-0.3, -0.6, 0.75, 0.62), lean: 0.12, nod: 0.14 };
/** 뒤의 서랍으로 휙 던진다: 몸을 틀며 왼팔을 옆 뒤로 뿌린다(어깨 위로는 들지 않는다) */
const THROW: Partial<Pose> = {
  lean: -0.2,
  side: -0.12,
  twist: -0.3,
  look: -0.55,
  nod: -0.2,
  leftOut: 0.9,
  leftUp: -0.15,
  leftFore: -0.35,
  leftFar: 0.97,
  rightOut: 0.2,
  rightUp: -0.7,
  rightFore: 0.6,
  rightFar: 0.8,
  rightThigh: 0.5,
  rightKnee: -0.6,
};
/** 어디 갔지: 오른손을 허리에 얹고 고개를 갸웃거린다 */
const SCRATCH: Partial<Pose> = {
  nod: 0.05,
  cock: 0.3,
  rightOut: 0.55,
  rightUp: -0.75,
  rightFore: 0.25,
  rightFar: 0.6,
};
/** 아니네: 두 손을 옆으로 벌려 으쓱 */
const SHRUG: Partial<Pose> = { ...bothHands(0.75, -0.55, 0.35, 0.72), lean: -0.06, cock: -0.32 };
/** 야!: 두 손을 몸 앞으로 내밀며 몸을 젖힌다 */
const GASP: Partial<Pose> = {
  ...bothHands(0.55, -0.3, 0.7, 0.8),
  lean: -0.2,
  nod: -0.15,
  look: -0.4,
};
/** 누워서 고개를 화면 쪽으로 돌린 정도(라디안) */
const LAID_LOOK = 0.5;
/** 다 찾았다: 러그에 등을 대고 다리를 편 채 벌렁 눕는다. 두 팔은 몸 옆에 내려놓는다(누운 몸에서는 발 쪽이 앞이다) */
const LAID: Partial<Pose> = {
  ...bothHands(0.42, -0.3, 0.85, 0.85),
  nod: 0,
  look: LAID_LOOK,
  split: 0.11,
  lie: 1,
};
/** 놓쳤다: 뒤로 젖혀져 한 발을 들고 휘청이며, 두 팔을 옆으로 벌려 허우적댄다(앉지 않는다 — 이 몸은 앉으면 치마와 신발이 깨진다) */
const FALL: Partial<Pose> = {
  ...bothHands(0.95, -0.3, 0.3, 0.9),
  lean: -0.46,
  nod: -0.22,
  leftThigh: 0.75,
  leftKnee: -0.55,
  rightThigh: -0.12,
  rightKnee: -0.12,
  split: 0.1,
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
};
/** 주먹을 쥐는 몸짓(오른손) — 왼손은 늘 한 짝을 쥐고 있다 */
const GRIPPING: readonly HeroAct[] = ["tug", "hop", "show", "junk", "roll"];

/** 몸짓이 이어지는 시간(초) */
const THROW_SECONDS = 0.4,
  SHRUG_SECONDS = 0.5;
/** 몸의 크기와, 앉았을 때 몸 가운데의 높이(m) */
const BODY_SCALE = 1.15,
  HIP_HEIGHT = 0.31;
/** 누웠을 때: 몸 가운데의 높이와 머리 쪽으로 밀리는 거리(m, 몸 기준), 몸이 향하는 쪽(라디안 — 머리가 왼쪽, 발이 오른쪽), 몸의 가장 낮은 데가 얹히는 높이(m, 러그 위) */
const LIE_Y = 0.2,
  LIE_SLIDE = 0.12,
  LIE_YAW = Math.PI / 2,
  LIE_FLOOR = 0.04;
/** 이 빠르기(m/s)면 다리를 가장 크게 젓는다 */
const RUN_SPEED = 2.2;
/** 손은 어깨보다 이만큼은 아래에 있다(m) — 이 몸은 팔을 어깨 위로 들면 소매와 손이 깨진다 */
const BELOW_SHOULDER = 0.06;
/** 당길 때 몸이 돌아서는 끝(라디안): 옆모습 */
const PROFILE = 1.5;
/** 누웠을 때 말풍선이 뜨는 높이(m, 몸 기준) */
const LAID_CROWN = 0.75;
/** 두 주먹이 양말을 쥘 때 서로 벌어진 정도(m) */
const FIST_GAP = 0.05;
/** 내 발의 양말을 당기는 두 주먹은 발끝보다 이만큼 바깥·앞으로 나간다(몸 기준, m) — 양말이 정강이·덧신과 떨어져 올라온다 */
const HOP_OUT = 0.45,
  HOP_FORE = 0.38;

/** 내 아바타 */
export class Hero {
  readonly root = new THREE.Group();
  /** 두 주먹의 가운데(세계) — 늘어난 양말의 끝이 여기 쥐이고, 켤레가 여기서 말린다 */
  readonly hands = new THREE.Vector3();
  /** 머리 위(세계) — 말풍선이 뜬다 */
  readonly crown = new THREE.Vector3();
  /** 두 주먹의 가운데(세계): 왼손은 내가 든 한 짝, 오른손은 꺼낸 것. 양말은 이 자리에 건다 */
  readonly leftFist = new THREE.Vector3();
  readonly rightFist = new THREE.Vector3();
  /** 양말이 신긴 발(왼발, 세계)과 그 발이 돌아간 정도 */
  readonly foot = new THREE.Vector3();
  readonly footTurn = new THREE.Quaternion();
  /** 그 발에 신긴 신발을 잰 것(처음 선 자세에서 한 번) — 덧신는 양말을 이 크기로 뜬다 */
  shoe: ShoeShape | null = null;
  /** 다른 발(오른발)의 같은 것들 — 다 찾고 누우면 두 발에 다 신는다 */
  readonly otherFoot = new THREE.Vector3();
  readonly otherFootTurn = new THREE.Quaternion();
  otherShoe: ShoeShape | null = null;
  private tuck: ShoeTuck | null = null;
  private otherTuck: ShoeTuck | null = null;
  /** 선 채로 더 돌려 세운 각(라디안) — 시험 창구가 발을 사방에서 볼 때 쓴다 */
  turned = 0;
  private readonly pose: Pose = { ...STAND };
  private readonly want: Pose = { ...STAND };
  private act: HeroAct = "idle";
  /** 손가락이 끄는 정도(0..)와 저쪽이 주는 힘(0..1), 당기는 양말의 저쪽 끝(세계) */
  private pull = 0;
  private tension = 0;
  private readonly far = new THREE.Vector3();
  /** 자리를 잡고 두 손으로 버티는 중인가 */
  private isBraced = false;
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
  /** 깡충 뛴 정도 */
  private bounce = 0;
  /** 헛당겨 고개를 젓는 세기(0..1, 저절로 잦아든다) */
  private nope = 0;
  /** 늦어서 고개를 떨구는 세기(0..1, 저절로 잦아든다) */
  private sigh = 0;
  /** 놓쳐서 휘청이는 세기(0..1, 저절로 잦아든다) */
  private reel = 0;
  /** 누웠을 때 가장 낮은 데(머리카락·등)가 러그에 얹히게 몸을 올리는 높이(m, 몸 기준) — 누울 때 그 차림으로 잰다 */
  private lieLift = 0;
  private readonly box = new THREE.Box3();
  /** 팔 길이(어깨에서 손목까지, m) — 처음 한 번 잰다 */
  private armLong = 0;
  /** 서 있을 때 발뼈가 돌아가 있는 정도의 거꾸로 — 발이 얼마나 돌았는지 잰다 */
  private footRest: THREE.Quaternion | null = null;
  private otherFootRest: THREE.Quaternion | null = null;
  private readonly shoulder = new THREE.Vector3();
  private readonly way = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly aside = new THREE.Vector3();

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
    // 뒤쪽 것을 당길 때도 옆모습까지만 돌아선다 — 뒤통수가 두 주먹과 얼굴을 가리지 않게
    const profile = THREE.MathUtils.clamp(toward, -PROFILE, PROFILE);
    this.faceYaw = isOnFoot ? 0 : profile;
    this.pull = 0;
    this.tension = 0;
    this.far.set(toX, 0.5, toZ);
    const act = isOnFoot ? "hop" : "tug";
    this.play(act, Infinity);
  }

  /** 당기는 중: 끄는 정도와 저쪽이 주는 힘, 양말의 저쪽 끝(세계) — 두 주먹이 그쪽으로 뻗는다 */
  strain(pull: number, tension: number, far: THREE.Vector3) {
    this.pull = pull;
    this.tension = tension;
    this.far.copy(far);
  }

  /** 양말을 덧신은 발의 신발을 오므린다(왼발 · 오른발) — 발목이 꺾여도 덧신 밖으로 나오지 않는다 */
  tuckShoes(left: boolean, right: boolean) {
    this.tuck?.set(left);
    this.otherTuck?.set(right);
  }

  /** 헛당겼다(아직 안 풀렸다): 고개를 짧게 젓는다 */
  refuse() {
    this.nope = REDUCED_MOTION ? 0 : 1;
  }

  /** 헛당겼다(풀린 틈을 막 놓쳤다): 고개를 푹 떨구며 움찔 주저앉는다 */
  rue() {
    this.sigh = REDUCED_MOTION ? 0 : 1;
    this.bounce = -1;
  }

  /** 양말을 놓는다(손가락을 뗐다) */
  letGo() {
    this.pull = 0;
    this.tension = 0;
    if (this.act === "tug" || this.act === "hop") this.play("idle", 0);
  }

  /** 놓쳐서 뒤로 휘청인다 */
  fall(seconds: number) {
    this.pull = 0;
    this.tension = 0;
    this.play("fall", seconds);
    this.reel = 1;
  }

  /** 찾은 짝을 쥐고 앞으로 내민다 */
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

  /** 두 손으로 말아(rollSeconds) 뒤의 서랍으로 던지고 제자리로 돌아간다 */
  rollAndThrow(rollSeconds: number) {
    this.faceYaw = 0;
    this.play("roll", rollSeconds);
    this.after = { act: "throw", seconds: THROW_SECONDS };
  }

  /** 허리에 손을 얹고 갸웃거린다 */
  scratch(seconds: number) {
    this.play("scratch", seconds);
  }

  /** 깜짝 놀란다(고양이가 꺼내 간다) */
  gasp(seconds: number) {
    this.play("gasp", seconds);
    this.bounce = 1;
  }

  /** 다 찾았다: 그 자리(바닥)로 가 러그에 벌렁 눕는다(새 판까지) */
  lieDown(x: number, z: number) {
    this.goal.x = x;
    this.goal.z = z;
    this.faceYaw = LIE_YAW;
    this.play("lie", Infinity);
    const { rig } = this.actor;
    if (rig) this.fitLie(rig);
  }

  /** 그 자리(바닥)로 간다 */
  goTo(x: number, z: number) {
    this.goal.x = x;
    this.goal.z = z;
    this.faceYaw = 0;
  }

  /** 도로 방 한가운데 선다(새 판) */
  reset() {
    this.act = "idle";
    this.after = null;
    this.left = 0;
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
    this.nope *= 1 - ease(5, dt);
    this.sigh *= 1 - ease(4, dt);
    this.reel *= 1 - ease(2.6, dt);
    this.place();
    const { rig } = this.actor;
    if (!rig) return;
    this.emptyHands(rig);
    this.apply(rig);
    this.root.updateMatrixWorld(true);
    this.measure(rig);
  }

  /** 몸의 점들 가운데 높이가 below(m) 아래인 것이 차지한 상자(세계)를 out 에 담는다 — 시험 창구가 가구와 닿는지 잴 때 쓴다 */
  boxOf(below: number, out: THREE.Box3): THREE.Box3 {
    out.makeEmpty();
    this.actor.root.traverseVisible((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      const count = part.geometry.attributes.position.count;
      for (let i = 0; i < count; i += 1) {
        part.getVertexPosition(i, this.spot).applyMatrix4(part.matrixWorld);
        if (this.spot.y < below) out.expandByPoint(this.spot);
      }
    });
    return out;
  }

  dispose() {
    this.root.removeFromParent();
    this.actor.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private play(act: HeroAct, seconds: number) {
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
    this.isBraced = act === "hop" || (act === "tug" && isThere);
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
    // 다 가서 눕는다(누운 채 미끄러져 가지 않는다)
    if (act === "lie" && isThere) Object.assign(want, LAID);
    if (act === "scratch") {
      const rubPhase = time * 9;
      want.cock += Math.sin(rubPhase) * 0.12;
    }
  }

  // 몸이 놓인 자리: 서서 뛰어다니고, 당길 때는 끄는 만큼 뒤로 물러나 부들거리고, 다 찾으면 폴짝폴짝 뛴다
  private place() {
    const { root, at } = this;
    const still = REDUCED_MOTION ? 0 : 1,
      isHopping = this.act === "hop",
      hopPhase = this.time * 11,
      hopSwing = Math.sin(hopPhase),
      hopWave = Math.abs(hopSwing),
      hop = isHopping ? hopWave * 0.14 * still : 0,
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
    root.position.set(x, y, z);
    // 휘청: 뒤로 깡충 밀렸다가 좌우로 흔들리며 바로 선다
    const facing = this.yaw + this.turned,
      reelPhase = this.time * 9,
      rock = Math.sin(reelPhase) * 0.1 * this.reel * still,
      staggered = this.reel * (1 - this.reel) * 0.45 * still;
    root.position.x -= Math.sin(this.yaw) * staggered;
    root.position.z -= Math.cos(this.yaw) * staggered;
    root.rotation.set(0, facing, rock);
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
      center = BODY_CENTER + (HIP_HEIGHT - BODY_CENTER) * pose.squat + dip,
      // 누우면 등이 러그에 닿는다(머리가 뒤로 넘어간다)
      laid = pose.lie,
      upright = 1 - laid,
      bed = LIE_Y + this.lieLift,
      height = center + (bed - center) * laid,
      slide = LIE_SLIDE * laid,
      fall = (-Math.PI / 2) * laid;
    tilt.position.set(0, height, slide);
    tilt.rotation.set(fall, 0, 0);
    const hipSide = (pose.side + sway * upright) * leftDir,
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
    // 헛당기면 고개를 짧게 젓는다
    const shakePhase = this.time * 26,
      shake = Math.sin(shakePhase) * 0.45 * this.nope,
      headTurn = pose.look * faceDir * leftDir + shake,
      // 늦으면 고개를 푹 떨군다
      headNod = pose.nod + this.sigh * 0.6;
    poseBone(rig, "Head", -headNod, 0, headTurn);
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
      wiggle = Math.sin(wigglePhase) * 0.3 * pose.squat * still,
      // 누우면 두 발끝을 번갈아 까딱인다
      tapPhase = time * 6.5,
      tap = Math.sin(tapPhase) * 0.28 * laid * still,
      leftToe = wiggle + tap;
    poseBone(rig, "LeftFoot", leftToe, 0);
    poseBone(rig, "RightFoot", -tap, 0);
    this.root.updateMatrixWorld(true);
    this.armLong ||= armLength(rig);
    this.arms(rig, swing);
    const leftGrip = this.act === "lie" ? 0 : 1;
    gripHand(rig, "left", leftGrip);
    const rightGrip = GRIPPING.includes(this.act) ? 1 : 0;
    gripHand(rig, "right", rightGrip);
    followHand(rig);
  }

  // 두 팔: 버티는 중이면 두 주먹을 양말 쪽으로 모아 뻗고, 아니면 몸짓이 적어 둔 쪽으로 손을 보낸다
  private arms(rig: Rig, swing: number) {
    const { pose } = this;
    if (this.isBraced) {
      this.brace(rig, "left");
      this.brace(rig, "right");
      return;
    }
    const rightFore = pose.rightFore + swing * 0.5;
    this.reach(rig, "left", pose.leftOut, pose.leftUp, pose.leftFore, pose.leftFar);
    this.reach(rig, "right", pose.rightOut, pose.rightUp, rightFore, pose.rightFar);
  }

  // 손을 어깨에서 (바깥·위·앞) 쪽으로 팔 길이의 far 만큼 보낸다 — 어깨 위로는 가지 않는다
  private reach(rig: Rig, side: ArmSide, out: number, up: number, fore: number, far: number) {
    const sign = side === "left" ? 1 : -1,
      x = out * sign,
      long = this.armLong * far;
    shoulderAt(rig, side, this.shoulder);
    this.way.set(x, up, fore).normalize().applyQuaternion(this.root.quaternion);
    this.spot.copy(this.shoulder).addScaledVector(this.way, long);
    const top = this.shoulder.y - BELOW_SHOULDER;
    this.spot.y = Math.min(this.spot.y, top);
    reachHand(rig, side, this.spot);
  }

  // 버티는 손: 두 주먹을 가슴 앞에서 모아 양말의 저쪽 끝 쪽으로 뻗는다. 끌수록 팔을 가슴 쪽으로 당겨 접는다
  private brace(rig: Rig, side: ArmSide) {
    const sign = side === "left" ? 1 : -1,
      drawn = Math.min(1.3, this.pull),
      far = 0.92 - drawn * 0.2,
      long = this.armLong * far,
      gap = sign * FIST_GAP;
    shoulderAt(rig, "left", this.shoulder);
    shoulderAt(rig, "right", this.spot);
    this.spot.add(this.shoulder).multiplyScalar(0.5);
    const top = this.spot.y - BELOW_SHOULDER;
    this.way.copy(this.far).sub(this.spot);
    // 내 발의 양말은 발끝에서 가슴 쪽으로 당겨 올린다
    if (this.act === "hop") {
      const lift = 0.1 + drawn * 0.35;
      this.aside.set(HOP_OUT, lift, HOP_FORE).applyQuaternion(this.root.quaternion);
      this.way.add(this.aside);
    }
    this.way.normalize();
    this.spot.addScaledVector(this.way, long);
    this.way.set(1, 0, 0).applyQuaternion(this.root.quaternion);
    this.spot.addScaledVector(this.way, gap);
    this.spot.y = Math.min(this.spot.y, top);
    reachHand(rig, side, this.spot);
  }

  // 주먹·머리·발이 세계의 어디에 있나
  private measure(rig: Rig) {
    const stood = 1.5 * BODY_SCALE - (BODY_CENTER - HIP_HEIGHT) * this.pose.squat * BODY_SCALE,
      top = stood + (LAID_CROWN - stood) * this.pose.lie;
    this.crown.set(0, top, 0).applyMatrix4(this.root.matrixWorld);
    fistCenter(rig, "left", this.leftFist);
    fistCenter(rig, "right", this.rightFist);
    this.hands.addVectors(this.leftFist, this.rightFist).multiplyScalar(0.5);
    const bone = rig.B.LeftFoot,
      other = rig.B.RightFoot;
    if (!bone || !other) return;
    bone.getWorldPosition(this.foot);
    bone.getWorldQuaternion(this.turn);
    // 처음(서 있는 자세)의 발을 기준으로 삼는다
    const isFirst = this.footRest === null;
    this.footRest ??= this.turn.clone().invert().multiply(this.root.quaternion);
    this.footTurn.copy(this.turn).multiply(this.footRest);
    if (isFirst) this.shoe = measureShoe(rig, bone, this.foot, this.footTurn);
    other.getWorldPosition(this.otherFoot);
    other.getWorldQuaternion(this.turn);
    this.otherFootRest ??= this.turn.clone().invert().multiply(this.root.quaternion);
    this.otherFootTurn.copy(this.turn).multiply(this.otherFootRest);
    if (!isFirst) return;
    this.otherShoe = measureShoe(rig, other, this.otherFoot, this.otherFootTurn);
    // 다 잰 뒤에 — 오므린 신발을 재지 않는다
    this.tuck = new ShoeTuck(rig, bone);
    this.otherTuck = new ShoeTuck(rig, other);
  }

  // 누운 자세를 미리 잡아 보고, 그 차림의 가장 낮은 데(머리카락·등·치마)가 러그에 얹히는 높이를 잰다
  private fitLie(rig: Rig) {
    const kept = { ...this.pose };
    Object.assign(this.pose, STAND, LAID);
    this.lieLift = 0;
    this.apply(rig);
    this.root.updateMatrixWorld(true);
    const lowest = this.boxOf(Infinity, this.box).min.y - this.root.position.y;
    this.lieLift = (LIE_FLOOR - lowest) / BODY_SCALE;
    Object.assign(this.pose, kept);
  }

  // 두 손은 양말의 것이다 — 들고 있던 것과 보드는 내려놓는다(늦게 끼워질 수 있어 프레임마다)
  private emptyHands(rig: Rig) {
    this.actor.hideBoard();
    const { hand } = rig.worn;
    if (hand) hand.visible = false;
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
