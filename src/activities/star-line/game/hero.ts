import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig, SkinPoint } from "@/lib/avatar/rig-body";
import { followHand, handSkinPoints, palmCenter } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";

import { disposeModel, fitModel, glowModel } from "./models";
import { SEAT, SEAT_WIDE_SHIFT } from "./roof";

// 돗자리에 앉아 별 지팡이로 하늘을 짚는 내 아바타 — 이 놀이의 주인공이다. 카메라는 옆 앞에서 봐서 온몸과 얼굴이 보인다.
// 손가락이 닿은 자리로 팔을 뻗어 지팡이로 가리키고(빛줄기는 지팡이 끝에서 나간다), 먼 별이면 몸을 기울여 엉덩이를 든다.
// 이으면 고개를 까딱, 별자리가 뜨면 지팡이를 번쩍, 놓치면 지팡이를 떨어뜨릴 뻔하며 움찔, 다 그리면 대자로 눕는다

/** 몸짓: 이을 별을 가리키며 기다리기 · 긋기 · 움찔 · 지팡이를 움켜쥐기 · 지팡이 번쩍 · 눕기 */
export type HeroAct = "wait" | "draw" | "ouch" | "clutch" | "cheer" | "sleep";

/** 짚을 곳: 어깨에서 그 자리까지 화면에서 잰 방향(오른쪽·위가 +)과 먼 정도(0..1) */
export interface HeroAim {
  right: number;
  up: number;
  far: number;
}

/** 이번 프레임 */
export interface HeroFrame {
  dt: number;
  act: HeroAct;
  /** 없으면 팔을 내린다 */
  aim: HeroAim | null;
}

/** 선 몸의 크기 */
/** 겨누는 팔이 올라가는 한도(라디안, 음수가 위) */
const ARM_HIGHEST = -0.3;
const BODY_SCALE = 0.9;
/** 섰을 때·누웠을 때 몸 가운데의 높이(몸의 단위), 먼 별을 짚을 때 엉덩이가 뜨는 높이, 누울 때 몸이 발 쪽으로 밀리는 거리 */
const SIT_Y = 0.62,
  LIE_Y = 0.2,
  RISE_Y = 0.12,
  LIE_SLIDE = 0.12;
/** 앉은 몸이 보는 쪽(크기): 옆에서 카메라 쪽으로 조금 돌아앉아 얼굴이 보인다. 세로 화면은 화면 왼쪽을 본다 — 지팡이를 든
 * 오른팔이 카메라에서 먼 쪽이라 머리 위의 별을 짚어도 얼굴을 안 가린다. 눕힌 화면은 별이 뜨는 오른쪽을 본다 */
const YAW = 0.95;
/** 짚는 방향: 팔이 얼굴을 가리지 않게 몸 바깥쪽으로 조금 벌리고, 등 뒤의 별은 이만큼은 앞으로 둔 채 몸을 젖혀 짚는다 */
const OUTWARD = 0.3,
  MIN_AHEAD = 0.2;

/** 팔이 겨눈 데서 벗어난 것을 메우는 빠르기(1/초) · 팔이 자리를 잡았다고 치는 차이 · 메우는 값의 한도(라디안) */
const TRIM_RATE = 5,
  SETTLED = 0.2,
  TRIM_MOST = 1.3;

/** 팔의 뼈 이름: 위팔 · 아래팔 */
const ARMS = {
  right: ["RightArm", "RightForeArm"],
  left: ["LeftArm", "LeftForeArm"],
} as const;

const UP = new THREE.Vector3(0, 1, 0),
  ROLL = new THREE.Vector3(0, 0, 1);
/** 별 지팡이의 길이(m) */
const WAND_LENGTH = 0.72,
  WAND_TURN = Math.PI / 2;
/** 지팡이 끝의 별은 막대의 이만큼(비율) 되는 곳에 있다 */
const TIP_ALONG = 0.76;
/** 선을 그을 때 지팡이를 휘두르는 시간(초) · 팔이 더 올라가는 각 · 지팡이가 더 젖혀지는 각(라디안) */
const SWING_SECONDS = 0.42,
  SWING_ARM = 0.4,
  SWING_WAND = 1.3;
/** 휘두를 때 온몸이 따라간다: 무릎을 굽혔다 펴는 각 · 허리를 앞으로 숙였다 젖히는 각 · 허리를 트는 각(라디안) */
const SWING_KNEE = 0.38,
  SWING_WAIST = 0.26,
  SWING_TWIST = 0.3;
/** 별자리가 떴을 때 폴짝 뛰는 시간(초)과 높이(몸의 단위) · 공중에서 무릎을 당기는 각 */
const HOP_SECONDS = 0.5,
  HOP_UP = 0.2,
  HOP_TUCK = 0.3;
/** 선이 끊겨 휘청이는 시간(초) · 몸이 옆으로 쏠리는 각 · 무릎이 꺾이는 각(라디안) */
const REEL_SECONDS = 0.75,
  REEL_SWAY = 0.3,
  REEL_KNEE = 0.3;
/** 무릎을 굽히면 몸이 그만큼 내려앉는다(굽힌 각 1 라디안에 몸의 단위로) */
const KNEE_DROP = 0.2;
/** 지팡이를 떨어뜨릴 뻔하는 시간(초)과 손에서 뜨는 높이(m) */
const FUMBLE_SECONDS = 0.5,
  FUMBLE_HOP = 0.3;

/** 뼈마다의 값: 한 몸짓은 이 표 하나다(오른팔 = 지팡이를 든 팔, off = 왼팔) */
interface Pose {
  /** 허리를 뒤로 젖힘·옆으로 기울임 */
  lean: number;
  side: number;
  /** 고개를 젖힘·돌림(+ 는 카메라 쪽) */
  nod: number;
  look: number;
  /** 팔: 내림(음수면 든다)·뒤로 젖힘(음수면 앞으로), 팔꿈치: 위로 접음·앞으로 접음 */
  armDown: number;
  armBack: number;
  elbowUp: number;
  elbowFront: number;
  offDown: number;
  offBack: number;
  offElbowUp: number;
  offElbowFront: number;
  /** 엉덩이를 든 정도(0..1), 다리를 들어 올린 각, 누운 정도(0..1) */
  rise: number;
  legs: number;
  lie: number;
}

/** 기다린다: 뒤로 살짝 기대앉아 왼손으로 바닥을 짚고 하늘을 본다 */
const SIT: Pose = {
  lean: 0.04,
  side: 0,
  nod: 0.18,
  look: 0.35,
  armDown: 0.5,
  armBack: -0.5,
  elbowUp: 0.4,
  elbowFront: 0.5,
  offDown: 0.75,
  offBack: 0.45,
  offElbowUp: 0,
  offElbowFront: 0,
  rise: 0,
  legs: 0.35,
  lie: 0,
};
/** 선이 끊겼다: "앗!" 하고 지팡이를 가슴께로 움켜쥔다 */
const CLUTCH: Partial<Pose> = {
  lean: -0.08,
  nod: 0.3,
  look: 0.65,
  armDown: 0.25,
  armBack: -0.95,
  elbowUp: 1.25,
  elbowFront: 0.9,
  offDown: 0.25,
  offBack: -0.95,
  offElbowUp: 1.25,
  offElbowFront: 0.9,
  rise: 0.5,
};
/** 놓쳤다: 뒤로 벌렁 넘어갈 듯 펄쩍 놀란다. 위팔은 어깨 아래에 두고 팔꿈치를 접어 손만 든다(위팔을 들면 소매가 늘어난다) */
const OUCH: Partial<Pose> = {
  lean: 0.5,
  nod: -0.3,
  look: 0.7,
  armDown: 0.2,
  armBack: -0.6,
  elbowUp: 1.5,
  elbowFront: 0.2,
  offDown: 0.2,
  offBack: -0.6,
  offElbowUp: 1.5,
  offElbowFront: 0.2,
  rise: 1,
  legs: 0.55,
};
/** 별자리가 떴다: 폴짝 뛰며 팔꿈치를 접어 지팡이를 세워 든다(위팔은 어깨 아래에) */
const CHEER: Partial<Pose> = {
  lean: 0.12,
  nod: 0.45,
  look: 0.5,
  armDown: 0.1,
  armBack: -0.55,
  elbowUp: 1.45,
  elbowFront: 0.1,
  offDown: 0.15,
  offBack: -0.55,
  offElbowUp: 1.35,
  offElbowFront: 0.2,
  rise: 1,
  legs: 0.2,
};
/** 눕는다: 대자로 벌렁, 얼굴은 하늘로 */
const SLEEP: Partial<Pose> = {
  lean: 0,
  nod: 0,
  look: 0,
  armDown: 0.42,
  armBack: 0,
  elbowUp: 0,
  elbowFront: 0,
  offDown: 0.42,
  offBack: 0,
  offElbowUp: 0,
  offElbowFront: 0,
  rise: 0,
  legs: 0,
  lie: 1,
};

/** 돗자리 위의 사람 */
export class Hero {
  readonly root = new THREE.Group();
  /** 지팡이를 쥔 손바닥·그 어깨·지팡이 끝의 별(세계의 자리) */
  readonly palm = new THREE.Vector3();
  readonly shoulder = new THREE.Vector3();
  readonly tip = new THREE.Vector3();
  /** 손에 쥔 별 지팡이 — 빛줄기가 이 끝에서 나간다(무대에 따로 놓고 손을 따라간다) */
  readonly wand: THREE.Group;
  /** 지팡이를 쥐는 손의 살점: 오른손 · 왼손 */
  private readonly grips: { right: SkinPoint[]; left: SkinPoint[] } = { right: [], left: [] };
  private readonly pose: Pose = { ...SIT };
  private readonly want: Pose = { ...SIT };
  /** 팔을 겨눌 때의 값(armDown, armBack) */
  private readonly reach = { down: -0.9, back: -0.9 };
  /** 팔의 값과 손끝이 가리키는 각 사이의 어긋남 — 처음에 한 번 잰다 */
  private readonly offsets = { right: { pitch: 0, yaw: 0 }, left: { pitch: 0, yaw: 0 } };
  /** 짚을 방향(몸이 -z 를 본다고 칠 때의 방향)과, 지금 팔이 실제로 뻗은 방향 */
  private readonly toward = new THREE.Vector3();
  private readonly got = new THREE.Vector3();
  /** 겨눈 방향과 팔이 실제로 뻗은 방향의 차이를 조금씩 메워 가는 값(낮은 별일수록 처음 잰 어긋남과 달라진다) */
  private readonly trim = { pitch: 0, yaw: 0 };
  private readonly along = new THREE.Vector3();
  private readonly aimed = new THREE.Quaternion();
  private readonly spin = new THREE.Quaternion();
  /** 이었을 때의 고개 까딱(1 → 0), 지팡이를 떨어뜨릴 뻔한 정도(1 → 0) */
  private nodKick = 0;
  /** 지팡이를 휘두르는 중(1 → 0) */
  private swingKick = 0;
  private fumble = 0;
  /** 폴짝 뛰는 중 · 휘청이는 중(1 → 0) */
  private hopKick = 0;
  private reelKick = 0;
  private time = 0;
  /** 화면에서 몸이 보는 쪽(1 = 오른쪽, -1 = 왼쪽)과 앉은 자리가 옆으로 옮겨 간 거리 */
  private side = -1;
  private shift = 0;

  constructor(
    private readonly actor: Actor,
    wand: THREE.Object3D,
  ) {
    const { rig } = actor;
    // 지팡이 끝의 별이 카메라를 보게 막대를 축으로 돌려 둔다
    wand.rotation.y = WAND_TURN;
    this.wand = fitModel(wand, WAND_LENGTH, "bottom");
    glowModel(this.wand, 0.35);
    if (rig) this.grips.right = handSkinPoints(rig, -rig.leftDir);
    if (rig) this.grips.left = handSkinPoints(rig, rig.leftDir);
    actor.root.scale.setScalar(BODY_SCALE);
    this.root.add(actor.root);
    this.root.position.copy(SEAT);
    // 두 손 다 한 번씩 재 둔다(눕힌 화면에서는 왼손으로 든다)
    for (const side of rig ? [1, -1] : []) {
      this.side = side;
      this.root.rotation.y = YAW * side;
      if (rig) this.learnReach(rig);
    }
    this.update({ dt: 0, act: "wait", aim: null });
  }

  /** 화면이 서 있나 누웠나에 맞춰 돌아앉는다 */
  face(isWide: boolean) {
    const side = isWide ? 1 : -1;
    if (side !== this.side) Object.assign(this.trim, { pitch: 0, yaw: 0 });
    this.side = side;
    this.shift = isWide ? SEAT_WIDE_SHIFT : 0;
  }

  /** 별 하나를 이었다: 고개를 까딱인다 */
  nod() {
    this.nodKick = 1;
  }

  /** 선 하나를 그었다: 지팡이를 크게 휘두른다 */
  swing() {
    this.swingKick = 1;
  }

  /** 별자리가 떴다: 폴짝 뛴다 */
  hop() {
    this.hopKick = 1;
  }

  /** 선이 끊겼다: 휘청인다 */
  reel() {
    this.reelKick = 1;
  }

  /** 놓쳤다: 지팡이를 떨어뜨릴 뻔한다 */
  startle() {
    this.fumble = 1;
  }

  /** 한 프레임 */
  update({ dt, act, aim }: HeroFrame) {
    this.time += dt;
    const { rig } = this.actor;
    this.choose(act, aim, rig);
    const { pose, want } = this,
      rate = act === "sleep" ? 4 : act === "ouch" || act === "clutch" ? 24 : 16;
    for (const key of Object.keys(pose) as (keyof Pose)[])
      pose[key] += (want[key] - pose[key]) * ease(rate, dt);
    this.nodKick *= 1 - ease(10, dt);
    const swung = this.swingKick - dt / SWING_SECONDS;
    this.swingKick = Math.max(0, swung);
    const held = this.fumble - dt / FUMBLE_SECONDS;
    this.fumble = Math.max(0, held);
    const hopped = this.hopKick - dt / HOP_SECONDS,
      reeled = this.reelKick - dt / REEL_SECONDS;
    this.hopKick = Math.max(0, hopped);
    this.reelKick = Math.max(0, reeled);
    // 누우면 발이 카메라 쪽으로 가게 몸을 돌리고, 돗자리 가운데로 온다
    const upright = 1 - pose.lie;
    this.root.rotation.y = YAW * this.side * upright;
    this.root.position.x = SEAT.x + this.shift * upright;
    if (!rig) return;
    this.emptyHands(rig);
    this.apply(rig, act);
    this.findHand(rig);
    if (aim && (act === "draw" || act === "wait")) this.correct(dt);
    this.holdWand(act, dt);
  }

  /** 치운다 */
  dispose() {
    this.root.removeFromParent();
    disposeModel(this.wand);
    this.actor.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 이번 프레임에 가려는 몸짓을 want 에 담는다
  private choose(act: HeroAct, aim: HeroAim | null, rig: Rig | null) {
    const { want } = this;
    Object.assign(want, SIT);
    if (act === "ouch") Object.assign(want, OUCH);
    if (act === "clutch") Object.assign(want, CLUTCH);
    if (act === "cheer") Object.assign(want, CHEER);
    if (act === "sleep") Object.assign(want, SLEEP);
    if (!aim || !rig || (act !== "draw" && act !== "wait")) return;
    const length = Math.hypot(aim.right, aim.up) || 1,
      ahead = (aim.right / length) * this.side,
      high = aim.up / length,
      // 등 뒤(화면 왼쪽)의 별은 팔을 머리 위로 넘기지 않고 몸을 젖혀서 짚는다
      forward = Math.max(ahead, MIN_AHEAD),
      behind = MIN_AHEAD - Math.min(ahead, MIN_AHEAD),
      lift = Math.max(high, -0.1);
    this.toward.set(OUTWARD, lift, -forward).normalize();
    this.steer();
    want.armDown = this.reach.down;
    want.armBack = this.reach.back;
    // 기다릴 때는 팔꿈치를 굽혀 슬쩍 가리키고, 그을 때는 쭉 뻗는다
    const isDrawing = act === "draw",
      stretch = isDrawing ? aim.far : 0;
    want.elbowUp = isDrawing ? 0 : 0.55;
    want.elbowFront = 0;
    // 먼 별: 앞이면 몸을 숙여 엉덩이를 들고, 뒤면 더 젖힌다
    want.lean = SIT.lean + behind * 0.32 - stretch * forward * 0.3;
    want.rise = stretch;
    want.nod = 0.08 + lift * 0.22 + behind * 0.12;
    want.look = SIT.look - forward * 0.2;
  }

  // 가리킬 방향의 높이각과 좌우각이 곧 팔의 두 값이다(뼈는 먼저 들고 그다음 위에서 본 대로 돈다) — 어긋남만 처음에 재 둔다
  private steer() {
    const { toward, reach } = this,
      offset = this.isLefty ? this.offsets.left : this.offsets.right;
    const down = -Math.asin(toward.y) - offset.pitch - this.trim.pitch,
      back = this.yawOf(toward) - offset.yaw + this.trim.yaw;
    // 팔을 어깨 위로 들지 않는다(소매 밑이 부채처럼 늘어난다) — 높은 별은 지팡이를 세워 가리킨다
    reach.down = THREE.MathUtils.clamp(down, ARM_HIGHEST, 0.6);
    reach.back = THREE.MathUtils.clamp(back, -3.3, 0.9);
  }

  // 팔이 자리를 잡았으면, 실제로 뻗은 방향이 겨눈 방향과 얼마나 다른지 재서 조금씩 메운다
  private correct(dt: number) {
    const { pose, want, got, toward, trim } = this,
      downOff = pose.armDown - want.armDown,
      backOff = pose.armBack - want.armBack,
      unsettled = Math.hypot(downOff, backOff);
    if (unsettled > SETTLED) return;
    const spin = Math.PI - this.root.rotation.y;
    got.copy(this.palm).sub(this.shoulder).applyAxisAngle(UP, spin).normalize();
    got.x *= this.mirror;
    const pitchOff = Math.asin(toward.y) - Math.asin(got.y),
      yawOff = this.yawOf(toward) - this.yawOf(got),
      gain = ease(TRIM_RATE, dt),
      pitch = trim.pitch + pitchOff * gain,
      yaw = trim.yaw + yawOff * gain;
    trim.pitch = THREE.MathUtils.clamp(pitch, -TRIM_MOST, TRIM_MOST);
    trim.yaw = THREE.MathUtils.clamp(yaw, -TRIM_MOST, TRIM_MOST);
  }

  // 지팡이는 카메라에서 먼 쪽 손에 든다(팔을 들어도 얼굴을 안 가린다): 화면 왼쪽을 보면 오른손, 오른쪽을 보면 왼손
  private get isLefty(): boolean {
    return this.side > 0;
  }

  // 왼손으로 들 때는 팔의 값이 좌우로 뒤집힌다
  private get mirror(): number {
    return this.isLefty ? -1 : 1;
  }

  // 지팡이 든 팔의 바깥쪽이 +인 좌우각(몸이 -z 를 본다고 칠 때)
  private yawOf(direction: THREE.Vector3): number {
    return Math.atan2(direction.x, -direction.z);
  }

  // 팔의 두 값이 0 일 때 손끝이 어디를 가리키는지 한 번 재 둔다(뼈대마다 쉬는 자세가 다르다)
  private learnReach(rig: Rig) {
    const { pose, reach } = this,
      offset = this.isLefty ? this.offsets.left : this.offsets.right;
    Object.assign(pose, SIT, {
      armDown: reach.down,
      armBack: reach.back,
      elbowUp: 0,
      elbowFront: 0,
    });
    this.apply(rig, "draw");
    this.findHand(rig);
    // 세계에서 잰 방향을, 몸이 -z 를 본다고 칠 때의 방향으로 돌려 놓는다
    const spin = Math.PI - this.root.rotation.y,
      pointing = this.palm.clone().sub(this.shoulder).applyAxisAngle(UP, spin).normalize();
    pointing.x *= this.mirror;
    offset.pitch = -Math.asin(pointing.y) - reach.down;
    offset.yaw = this.yawOf(pointing) - reach.back;
    Object.assign(pose, SIT);
  }

  private apply(rig: Rig, act: HeroAct) {
    const { pose, time } = this;
    const { faceDir, leftDir } = rig;
    const breathPhase = time * 2.1,
      breath = Math.sin(breathPhase) * 0.025;
    const { tilt } = this.actor;
    // 앉으면 엉덩이가 돗자리에 닿고, 누우면 등이 닿는다(머리가 난간 쪽으로 간다)
    // 온몸의 움직임: 휘두르면 무릎을 굽혔다 펴며 허리를 쓰고, 별자리가 뜨면 폴짝, 끊기면 휘청(누우면 모두 멎는다)
    const upright = 1 - pose.lie,
      swingPhase = this.swingKick * Math.PI,
      hopPhase = this.hopKick * Math.PI,
      reelPhase = this.reelKick * Math.PI * 3,
      swingWave = Math.sin(swingPhase) * upright,
      hopWave = Math.sin(hopPhase) * upright,
      reelWave = Math.sin(reelPhase) * this.reelKick * upright,
      crouch = swingWave * SWING_KNEE + hopWave * HOP_TUCK + this.reelKick * upright * REEL_KNEE,
      lift = hopWave * HOP_UP - crouch * KNEE_DROP * (1 - hopWave);
    const seat = SIT_Y + (LIE_Y - SIT_Y) * pose.lie,
      height = seat + pose.rise * RISE_Y + lift,
      slide = LIE_SLIDE * pose.lie,
      fall = (-Math.PI / 2) * pose.lie;
    tilt.position.set(0, height, slide);
    tilt.rotation.set(fall, 0, 0);
    const hipSide = (pose.side + reelWave * REEL_SWAY) * leftDir;
    // 서 있다: 허리 위만 젖힌다(엉덩이를 젖히면 다리째 넘어간다)
    poseBone(rig, "Hips", 0, hipSide);
    const spineLean = pose.lean * 0.9 + breath - swingWave * SWING_WAIST,
      spineSide = hipSide * 0.6,
      spineTwist = swingWave * SWING_TWIST * this.side * faceDir * leftDir;
    poseBone(rig, "Spine01", spineLean, spineSide, spineTwist);
    poseBone(rig, "neck", 0, 0);
    // look 은 카메라 쪽이 + 다(몸의 왼쪽이 카메라 쪽일 때도, 오른쪽일 때도)
    const headTurn = pose.look * this.side * faceDir * leftDir,
      headNod = pose.nod - this.nodKick * 0.4;
    poseBone(rig, "Head", headNod, 0, headTurn);
    // 다리는 앞으로 뻗는다(누우면 펴서 벌린다). 지팡이를 번쩍 들 때는 발끝을 까딱인다
    const kickPhase = time * 11,
      kick = act === "cheer" ? Math.sin(kickPhase) * 0.18 : 0,
      thigh = pose.legs * 0.25 * (1 - pose.lie),
      spread = -(0.04 + 0.2 * pose.lie) * leftDir;
    const leftThigh = thigh + kick + crouch,
      rightThigh = thigh - kick + crouch;
    poseBone(rig, "LeftUpLeg", leftThigh, spread);
    poseBone(rig, "RightUpLeg", rightThigh, -spread);
    const knee = -0.06 - crouch * 2,
      foot = 0.1 + crouch;
    poseBone(rig, "LeftLeg", knee, 0);
    poseBone(rig, "RightLeg", knee, 0);
    poseBone(rig, "LeftFoot", foot, 0);
    poseBone(rig, "RightFoot", foot, 0);
    // 움찔할 때는 팔꿈치 아래가 파닥이고, 지팡이를 번쩍 들면 두 팔을 흔든다
    const shakePhase = time * 34,
      shake = act === "ouch" ? Math.sin(shakePhase) * 0.35 : 0,
      wavePhase = time * 15,
      wave = act === "cheer" ? Math.sin(wavePhase) * 0.2 : 0;
    // 지팡이 든 팔(main)과 다른 팔(off). 왼손으로 들면 두 팔의 값이 좌우로 뒤집혀 들어간다
    const { isLefty, mirror } = this,
      out = leftDir * mirror,
      twist = faceDir * leftDir * mirror,
      [mainArm, mainFore] = isLefty ? ARMS.left : ARMS.right,
      [offArm, offFore] = isLefty ? ARMS.right : ARMS.left;
    // 선을 그은 순간: 팔을 번쩍 올렸다 내린다
    const swingArc = this.swingKick * Math.PI,
      swing = Math.sin(swingArc) * SWING_ARM,
      armSide = -(pose.armDown - swing) * out,
      armTwist = (pose.armBack - wave) * twist;
    poseBone(rig, mainArm, 0, armSide, armTwist);
    const elbowSide = (pose.elbowUp + shake) * out,
      elbowTwist = -pose.elbowFront * twist;
    poseBone(rig, mainFore, 0, elbowSide, elbowTwist);
    const offSide = pose.offDown * out,
      offTwist = -(pose.offBack - wave) * twist;
    poseBone(rig, offArm, 0, offSide, offTwist);
    const offElbowSide = -(pose.offElbowUp + shake) * out,
      offElbowTwist = pose.offElbowFront * twist;
    poseBone(rig, offFore, 0, offElbowSide, offElbowTwist);
    followHand(rig);
  }

  // 지팡이는 손바닥에서 팔이 뻗은 쪽으로 선다. 누우면 내려놓는다
  private holdWand(act: HeroAct, dt: number) {
    const { wand, along, fumble } = this;
    wand.visible = act !== "sleep";
    if (act === "sleep") return;
    along.copy(this.palm).sub(this.shoulder).normalize();
    // 번쩍 들 때는 하늘로 세운다
    if (act === "cheer") along.lerp(UP, 0.7).normalize();
    wand.position.copy(this.palm);
    this.aimed.setFromUnitVectors(UP, along);
    // 떨어뜨릴 뻔: 손에서 떠올라 빙글 돌다가 다시 잡힌다
    const arc = fumble * Math.PI,
      hop = Math.sin(arc) * FUMBLE_HOP,
      swingArc = this.swingKick * Math.PI,
      whip = Math.sin(swingArc) * SWING_WAND,
      turn = fumble * fumble * 7 + whip;
    wand.position.y += hop;
    this.spin.setFromAxisAngle(ROLL, turn);
    this.aimed.premultiply(this.spin);
    const pull = ease(26, dt) || 1,
      grab = fumble > 0 || this.swingKick > 0 ? 1 : pull;
    wand.quaternion.slerp(this.aimed, grab);
    const reach = WAND_LENGTH * TIP_ALONG;
    this.tip.copy(UP).applyQuaternion(wand.quaternion).multiplyScalar(reach).add(wand.position);
  }

  // 두 손은 별의 것이다 — 들고 있던 것과 보드는 내려놓는다(늦게 끼워질 수 있어 프레임마다)
  private emptyHands(rig: Rig) {
    this.actor.hideBoard();
    const { hand } = rig.worn;
    if (hand) hand.visible = false;
  }

  private findHand(rig: Rig) {
    this.root.updateMatrixWorld(true);
    const arm = this.isLefty ? rig.B.LeftArm : rig.B.RightArm,
      grip = this.isLefty ? this.grips.left : this.grips.right;
    arm?.getWorldPosition(this.shoulder);
    if (grip.length === 0) return;
    palmCenter(rig, grip, this.palm).applyMatrix4(rig.av.matrixWorld);
  }
}
