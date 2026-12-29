import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { ArmSide } from "@/lib/avatar/rig-arm";
import { reachHand, shoulderAt, swingArm } from "@/lib/avatar/rig-arm";
import type { Rig, SkinPoint } from "@/lib/avatar/rig-body";
import { fistCenter, gripHand } from "@/lib/avatar/rig-grip";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";

import { disposeModel, fitModel, glowModel } from "./models";
import { SEAT, SEAT_WIDE_SHIFT } from "./roof";

// 돗자리에 서서 별 지팡이로 하늘을 짚는 내 아바타 — 이 놀이의 주인공이다. 카메라는 옆 앞에서 봐서 온몸과 얼굴이 보인다.
// 지팡이는 주먹 쥔 손에 들려 있고(자루가 주먹을 지난다), 늘 짚을 별을 가리킨다. 팔은 어깨 아래에서 그쪽으로 나갈 뿐이고
// 방향은 지팡이가 맞춘다(이 몸은 팔을 머리 위로 들지 못한다). 빛줄기는 지팡이 끝에서 나간다.
// 지팡이는 매 프레임 한 주먹에 붙어 있다 — 등 뒤의 별은 두 주먹을 배 앞에서 맞대어 다른 손으로 옮겨 쥐고 짚는다(날아서 건너가지 않는다).
// 자루와 끝의 별은 화면에서 머리를 가로지르지 않는다.
// 발은 신발 밑창이 돗자리에 닿게 프레임마다 맞춘다 — 무릎을 굽히든 허리를 젖히든 파묻히지도 뜨지도 않는다.
// 이으면 고개를 까딱, 별자리가 뜨면 폴짝, 놓치면 지팡이를 떨어뜨릴 뻔하며 움찔, 다 그리면 대자로 눕는다

/** 몸짓: 이을 별을 가리키며 기다리기 · 긋기 · 움찔 · 지팡이를 움켜쥐기 · 지팡이 번쩍 · 눕기 */
export type HeroAct = "wait" | "draw" | "ouch" | "clutch" | "cheer" | "sleep";

/** 짚을 곳: 어깨에서 그 자리까지 화면에서 잰 방향(오른쪽·위가 +)과 먼 정도(0..1), 그리고 지팡이가 가리킬 세계의 자리 */
export interface HeroAim {
  right: number;
  up: number;
  far: number;
  /** 화면의 그 자리를 지나는 눈길 위에서 주먹과 같은 깊이에 있는 곳 — 지팡이가 이리로 서면 화면에서 그 별을 가리킨다 */
  spot: THREE.Vector3;
}

/** 이번 프레임 */
export interface HeroFrame {
  dt: number;
  act: HeroAct;
  /** 없으면 팔을 내린다 */
  aim: HeroAim | null;
  /** 카메라의 자리(세계) — 지팡이 끝의 별이 이쪽을 본다 */
  eye: THREE.Vector3;
}

/** 재 본 값(읽기 창이 쓴다): 밑창과 돗자리 사이(m, 음수면 파묻힘) · 밑창이 기운 정도(m) · 몸을 올린 높이(몸의 단위) ·
 * 주먹 가운데와 자루 사이(m, 0 이면 쥐고 있다) · 화면에서 자루와 얼굴 사이(m, 음수면 얼굴을 덮었다) */
export interface HeroCheck {
  gap: number;
  slant: number;
  raised: number;
  grip: number;
  headClear: number;
}

/** 선 몸의 크기 */
const BODY_SCALE = 0.9;
/** 누웠을 때 몸 가운데의 높이(몸의 단위), 누울 때 몸이 발 쪽으로 밀리는 거리 */
const LIE_Y = 0.2,
  LIE_SLIDE = 0.12;
/** 밑창과 돗자리 사이에 두는 틈(m) — 줄무늬가 돗자리보다 살짝 높다 */
const SOLE_GAP = 0.006;
/** 처음 선 자세에서 가장 낮은 점부터 이만큼(m) 위까지를 밑창으로 친다 · 프레임마다 재는 밑창 점의 수 */
const SOLE_BAND = 0.012,
  SOLE_POINTS = 160;
/** 몸이 보는 쪽(크기): 옆에서 카메라 쪽으로 조금 돌아서 얼굴이 보인다. 세로 화면은 화면 왼쪽을 본다 — 지팡이를 든
 * 오른팔이 카메라에서 먼 쪽이라 얼굴을 안 가린다. 눕힌 화면은 별이 뜨는 오른쪽을 본다 */
const YAW = 0.95;
/** 등 뒤의 별은 팔을 이만큼은 앞으로 둔 채 몸을 젖혀 짚는다 */
const MIN_AHEAD = 0.2;
/** 겨누는 팔(몸 기준 방향): 몸 바깥으로 벌리는 정도 · 등 뒤의 별일 때 더 벌리는 정도 · 가장 낮을 때와 높을 때의 높이(0 이 어깨 높이 — 그 위로는 들지 않는다) */
const ARM_OUT = 0.5,
  ARM_WIDER = 0.6,
  ARM_LOW = -0.5,
  ARM_HIGH = -0.04;
/** 팔을 뻗는 정도(팔 길이에 대한 몫): 기다릴 때 · 그을 때 · 먼 별일 때 더 */
const REACH_WAIT = 0.74,
  REACH_DRAW = 0.88,
  REACH_FAR = 0.08;
/** 겨누는 팔로 넘어가는 빠르기(1/초) */
const AIM_RATE = 14;
/** 지팡이를 다른 손으로 옮겨 쥐는 선(짚을 방향의 옆 성분 — 등 뒤로 이만큼 넘어가면 옮기고, 앞으로 이만큼 돌아오면 되받는다) · 옮겨 쥐는 시간(초) */
const PASS_AWAY = 0.12,
  PASS_BACK = 0,
  PASS_SECONDS = 0.34;
/** 두 주먹이 만나는 자리: 두 어깨 가운데에서 아래로·앞으로(팔 길이에 대한 몫) — 배 앞 */
const MEET_DOWN = 0.55,
  MEET_AHEAD = 0.6;
/** 지팡이가 비켜 가는 것은 얼굴이다: 머리 가운데에서 앞으로 이만큼(머리 반지름의 몫) 나온 곳을 중심으로, 반지름은 이만큼(몫).
 * 머리 전체를 비키게 하면 머리가 커서 머리 위쪽의 별을 짚지 못한다 */
const FACE_AHEAD = 0.4,
  FACE_SIZE = 0.85;
/** 자루는 얼굴에서 이만큼(m), 끝의 별은 이만큼(m) 더 떨어져 지난다 */
const HEAD_MARGIN = 0.02,
  STAR_ROOM = 0.07;

/** 팔의 뼈 이름: 아래팔 · 손 */
const ARMS = {
  right: ["RightForeArm", "RightHand"],
  left: ["LeftForeArm", "LeftHand"],
} as const;
/** 밑창을 잴 때 펴 두는 뼈 */
const LEGS = ["Hips", "LeftUpLeg", "RightUpLeg", "LeftLeg", "RightLeg", "LeftFoot", "RightFoot"];

const UP = new THREE.Vector3(0, 1, 0),
  FAR_EYE = new THREE.Vector3(0, 1.2, 6);
/** 별 지팡이의 길이(m) */
const WAND_LENGTH = 0.72,
  WAND_TURN = Math.PI / 2;
/** 지팡이 끝의 별은 막대의 이만큼(비율) 되는 곳에 있다 · 주먹은 자루 밑에서 이만큼(m) 올라온 곳을 쥔다 */
const TIP_ALONG = 0.76,
  GRIP_AT = 0.14;
/** 자루는 주먹이 감싸 쥘 만큼 가늘게 한다(받은 굵기에 대한 몫) — 끝의 별은 그대로 두고, 길이의 이 몫 아래만 */
const SHAFT_SLIM = 0.5,
  SHAFT_TOP = 0.62,
  SHAFT_BLEND = 0.08;
/** 겨눌 곳이 없을 때 지팡이는 아래팔이 뻗은 쪽에서 이만큼 하늘로 선다 */
const WAND_UPRIGHT = 0.75;
/** 선을 그을 때 지팡이를 까딱이는 시간(초) · 팔이 더 올라가는 정도 · 지팡이가 젖혀지는 각(라디안) */
const SWING_SECONDS = 0.42,
  SWING_ARM = 0.1,
  SWING_WAND = 0.25;
/** 휘두를 때 온몸이 따라간다: 무릎을 굽혔다 펴는 각 · 허리를 앞으로 숙였다 젖히는 각 · 허리를 트는 각(라디안) */
const SWING_KNEE = 0.38,
  SWING_WAIST = 0.26,
  SWING_TWIST = 0.3;
/** 별자리가 떴을 때 폴짝 뛰는 시간(초)과 높이(m) · 공중에서 무릎을 당기는 각 */
const HOP_SECONDS = 0.5,
  HOP_UP = 0.18,
  HOP_TUCK = 0.3;
/** 선이 끊겨 휘청이는 시간(초) · 몸이 옆으로 쏠리는 각 · 무릎이 꺾이는 각(라디안) */
const REEL_SECONDS = 0.75,
  REEL_SWAY = 0.3,
  REEL_KNEE = 0.3;
/** 놓쳐서 지팡이가 손안에서 떨리는 시간(초)과 흔들리는 각(라디안) — 손을 떠나지는 않는다 */
const FUMBLE_SECONDS = 0.5,
  FUMBLE_SHAKE = 0.45;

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
  /** 다리를 들어 올린 각, 누운 정도(0..1) */
  legs: number;
  lie: number;
}

/** 기다린다: 돗자리에 서서 하늘을 본다(지팡이 든 팔은 겨눌 곳이 생기면 그리로 간다) */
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
  elbowUp: 1.05,
  elbowFront: 0.9,
  offDown: 0.25,
  offBack: -0.95,
  offElbowUp: 1.05,
  offElbowFront: 0.9,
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
  legs: 0,
  lie: 1,
};

/** 돗자리 위의 사람 */
export class Hero {
  readonly root = new THREE.Group();
  /** 지팡이를 쥔 주먹·그 어깨·지팡이 끝의 별·정수리(세계의 자리) */
  readonly fist = new THREE.Vector3();
  readonly shoulder = new THREE.Vector3();
  readonly tip = new THREE.Vector3();
  readonly crown = new THREE.Vector3();
  /** 손에 쥔 별 지팡이 — 빛줄기가 이 끝에서 나간다(무대에 따로 놓고 주먹을 따라간다) */
  readonly wand: THREE.Group;
  private readonly pose: Pose = { ...SIT };
  private readonly want: Pose = { ...SIT };
  /** 밑창의 점들(처음 선 자세에서 가장 낮은 곳) */
  private soles: SkinPoint[] = [];
  /** 겨누는 팔이 나가는 방향(몸 기준: +x 왼쪽·+y 위·+z 앞)과 뻗는 정도, 겨누는 팔로 넘어간 정도(0..1) */
  private readonly way = new THREE.Vector3(0, ARM_LOW, 1);
  private stretch = REACH_WAIT;
  private aimMix = 0;
  /** 팔 길이(m, 어깨에서 손목까지) */
  private armLength = 0.4;
  private readonly at = new THREE.Vector3();
  private readonly posed = new THREE.Vector3();
  private readonly elbow = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private readonly toEye = new THREE.Vector3();
  private readonly across = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();
  private readonly bodyTurn = new THREE.Quaternion();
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
  /** 화면에서 몸이 보는 쪽(1 = 오른쪽, -1 = 왼쪽)과 선 자리가 옆으로 옮겨 간 거리 */
  private side = -1;
  private shift = 0;
  /** 지팡이를 든 손, 다른 손으로 옮겨 쥐는 중(1 → 0: 앞 절반은 두 주먹이 배 앞으로 모이고, 가운데에서 쥔 손이 바뀌고, 뒤 절반은 새 손이 겨누러 나간다) */
  private holder: ArmSide = "right";
  private passKick = 0;
  private readonly meetAt = new THREE.Vector3();
  private readonly offAt = new THREE.Vector3();
  /** 얼굴 가운데(머리뼈 기준의 자리·세계의 자리)와 반지름(m) */
  private readonly headAt = new THREE.Vector3();
  private readonly head = new THREE.Vector3();
  private headRadius = 0.2;
  private readonly eye = new THREE.Vector3().copy(FAR_EYE);
  private readonly view = new THREE.Vector3();
  private readonly toHead = new THREE.Vector3();
  private readonly flat = new THREE.Vector3();
  private readonly cross = new THREE.Vector3();

  constructor(
    private readonly actor: Actor,
    wand: THREE.Object3D,
  ) {
    const { rig } = actor;
    // 지팡이 끝의 별이 카메라를 보게 막대를 축으로 돌려 둔다
    wand.rotation.y = WAND_TURN;
    slimShaft(wand);
    this.wand = fitModel(wand, WAND_LENGTH, "bottom");
    glowModel(this.wand, 0.35);
    actor.root.scale.setScalar(BODY_SCALE);
    this.root.add(actor.root);
    this.root.position.copy(SEAT);
    this.root.rotation.y = YAW * this.side;
    if (rig) this.learnBody(rig);
    this.update({ dt: 0, act: "wait", aim: null, eye: FAR_EYE });
  }

  /** 화면이 서 있나 누웠나에 맞춰 돌아선다 */
  face(isWide: boolean) {
    this.side = isWide ? 1 : -1;
    this.holder = this.farSide;
    this.passKick = 0;
    this.shift = isWide ? SEAT_WIDE_SHIFT : 0;
    // 손이 바뀌었으면 지팡이를 바로 그 주먹에 옮겨 쥔다(다음 프레임을 기다리면 그사이 빈손이다)
    this.update({ dt: 0, act: "wait", aim: null, eye: this.eye });
  }

  /** 별 하나를 이었다: 고개를 까딱인다 */
  nod() {
    this.nodKick = 1;
  }

  /** 선 하나를 그었다: 지팡이를 까딱 휘두른다 */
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
  update({ dt, act, aim, eye }: HeroFrame) {
    this.time += dt;
    const { rig } = this.actor;
    const isAiming = aim !== null && (act === "draw" || act === "wait"),
      target = isAiming ? aim : null;
    // 옮겨 쥐기: 두 주먹이 배 앞에서 만난 순간(가운데)에 쥔 손이 바뀐다 — 지팡이는 늘 어느 한 주먹에 있다
    const passed = this.passKick - dt / PASS_SECONDS,
      isSwapping = this.passKick > 0.5 && passed <= 0.5;
    this.passKick = Math.max(0, passed);
    if (isSwapping) {
      this.holder = this.offSide;
      this.aimMix = 0;
    }
    this.choose(act, target);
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
    this.eye.copy(eye);
    const goal = target ? 1 : 0;
    this.aimMix += (goal - this.aimMix) * ease(AIM_RATE, dt);
    // 누우면 발이 카메라 쪽으로 가게 몸을 돌리고, 돗자리 가운데로 온다
    const upright = 1 - pose.lie;
    this.root.rotation.y = YAW * this.side * upright;
    this.root.position.x = SEAT.x + this.shift * upright;
    if (!rig) return;
    this.emptyHands(rig, act);
    this.apply(rig, act);
    this.stand();
    this.reachOut(rig);
    this.findHand(rig);
    this.holdWand(act, target, eye, dt);
  }

  /** 지금 자세에서 밑창이 돗자리에서 얼마나 떨어져 있나를 다시 잰다(읽기 창이 쓴다) */
  check(): HeroCheck {
    const { soles } = this,
      floor = this.root.position.y;
    this.root.updateMatrixWorld(true);
    let low = Infinity,
      high = -Infinity;
    for (const sole of soles) {
      const y = this.heightOf(sole);
      low = Math.min(low, y);
      high = Math.max(high, y);
    }
    const raised = this.actor.tilt.position.y - BODY_CENTER,
      hold = this.holdCheck();
    if (soles.length === 0) return { gap: 0, slant: 0, raised, ...hold };
    return { gap: low - floor, slant: high - low, raised, ...hold };
  }

  /** 치운다 */
  dispose() {
    this.root.removeFromParent();
    disposeModel(this.wand);
    this.actor.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 이번 프레임에 가려는 몸짓을 want 에 담는다
  private choose(act: HeroAct, aim: HeroAim | null) {
    const { want } = this;
    Object.assign(want, SIT);
    if (act === "ouch") Object.assign(want, OUCH);
    if (act === "clutch") Object.assign(want, CLUTCH);
    if (act === "cheer") Object.assign(want, CHEER);
    if (act === "sleep") Object.assign(want, SLEEP);
    if (!aim) return;
    const length = Math.hypot(aim.right, aim.up) || 1,
      ahead = (aim.right / length) * this.side,
      high = aim.up / length,
      // 등 뒤(몸이 보는 반대쪽)의 별은 몸을 젖혀서 짚는다
      behind = MIN_AHEAD - Math.min(ahead, MIN_AHEAD),
      lift = Math.max(high, 0);
    // 등 뒤의 별은 그쪽 손(카메라에 가까운 손)으로 옮겨 쥐고 짚는다 — 먼 손으로 짚으면 지팡이가 머리를 가로지른다
    const { farSide } = this,
      isFar = this.holder === farSide,
      isFree = this.passKick <= 0;
    if (isFree && isFar && ahead < -PASS_AWAY) this.passKick = 1;
    if (isFree && !isFar && ahead > PASS_BACK) this.passKick = 1;
    const isNear = this.holder !== farSide,
      forward = isNear ? MIN_AHEAD : Math.max(ahead, MIN_AHEAD),
      wide = isNear ? behind : 0;
    // 팔은 어깨 아래에서 그쪽으로 나간다: 높은 별일수록 어깨 높이에 가깝게, 등 뒤의 별일수록 몸 바깥으로
    const swingArc = this.swingKick * Math.PI,
      kick = Math.sin(swingArc) * SWING_ARM,
      raised = ARM_LOW + (ARM_HIGH - ARM_LOW) * lift + kick,
      height = Math.min(raised, 0),
      out = (ARM_OUT + wide * ARM_WIDER) * this.outward;
    this.way.set(out, height, forward).normalize();
    // 기다릴 때는 팔꿈치를 굽혀 슬쩍 가리키고, 그을 때는 쭉 뻗는다
    const isDrawing = act === "draw",
      far = isDrawing ? aim.far : 0;
    this.stretch = isDrawing ? REACH_DRAW + far * REACH_FAR : REACH_WAIT;
    // 먼 별: 앞이면 몸을 숙이고, 뒤면 더 젖힌다
    want.lean = SIT.lean + behind * 0.32 - far * forward * 0.3;
    want.nod = 0.08 + lift * 0.22 + behind * 0.12;
    want.look = SIT.look - forward * 0.2;
  }

  // 카메라에서 먼 쪽 팔: 화면 왼쪽을 보면 오른팔, 오른쪽을 보면 왼팔 — 몸이 보는 쪽의 별은 이 손으로 짚는다
  private get farSide(): ArmSide {
    return this.side > 0 ? "left" : "right";
  }

  private get mainSide(): ArmSide {
    return this.holder;
  }

  private get offSide(): ArmSide {
    return this.holder === "left" ? "right" : "left";
  }

  // 왼손으로 들 때는 팔의 값이 좌우로 뒤집힌다
  private get mirror(): number {
    return this.holder === "left" ? -1 : 1;
  }

  // 지팡이 든 팔의 바깥쪽(몸 기준 x 의 부호)
  private get outward(): number {
    return this.holder === "left" ? 1 : -1;
  }

  // 몸을 받았을 때 한 번: 밑창의 점들을 고르고 팔 길이를 잰다
  private learnBody(rig: Rig) {
    for (const name of LEGS) poseBone(rig, name, 0, 0);
    this.root.updateMatrixWorld(true);
    const meshes: THREE.SkinnedMesh[] = [];
    rig.av.traverse((node) => {
      if (node instanceof THREE.SkinnedMesh) meshes.push(node);
    });
    let lowest = Infinity;
    for (const mesh of meshes) {
      const { count } = mesh.geometry.attributes.position;
      for (let i = 0; i < count; i++) {
        const y = this.heightOf({ mesh, i });
        lowest = Math.min(lowest, y);
      }
    }
    const found: SkinPoint[] = [];
    for (const mesh of meshes) {
      const { count } = mesh.geometry.attributes.position;
      for (let i = 0; i < count; i++) {
        const point = { mesh, i };
        if (this.heightOf(point) < lowest + SOLE_BAND) found.push(point);
      }
    }
    const share = found.length / SOLE_POINTS,
      every = Math.ceil(share);
    this.soles = found.filter((_, i) => i % every === 0);
    const [foreName, handName] = ARMS.right,
      fore = rig.B[foreName],
      hand = rig.B[handName];
    if (!fore || !hand) return;
    shoulderAt(rig, "right", this.shoulder);
    this.elbow.setFromMatrixPosition(fore.matrixWorld);
    this.posed.setFromMatrixPosition(hand.matrixWorld);
    this.armLength = this.shoulder.distanceTo(this.elbow) + this.elbow.distanceTo(this.posed);
    // 얼굴: 머리뼈에서 정수리까지의 가운데에서 몸 앞쪽으로 조금 나온 곳을 중심으로 친다
    const head = rig.B.Head;
    if (!head) return;
    let top = -Infinity;
    for (const mesh of meshes) {
      const { count } = mesh.geometry.attributes.position;
      for (let i = 0; i < count; i++) {
        const y = this.heightOf({ mesh, i });
        top = Math.max(top, y);
      }
    }
    this.headAt.setFromMatrixPosition(head.matrixWorld);
    const half = (top - this.headAt.y) / 2;
    this.headAt.y += half;
    rig.tiltG.getWorldQuaternion(this.bodyTurn);
    const ahead = half * FACE_AHEAD;
    this.at.set(0, 0, ahead).applyQuaternion(this.bodyTurn);
    this.headAt.add(this.at);
    head.worldToLocal(this.headAt);
    this.headRadius = half * FACE_SIZE + HEAD_MARGIN;
  }

  // 지금 쥔 것을 다시 잰다: 주먹 가운데에서 자루까지, 화면에서 자루와 머리 사이
  private holdCheck(): { grip: number; headClear: number } {
    const { rig } = this.actor,
      { wand, along, at, posed } = this;
    if (!rig) return { grip: 0, headClear: 1 };
    fistCenter(rig, this.mainSide, at);
    along.copy(UP).applyQuaternion(wand.quaternion);
    // 자루 위에서 주먹에 가장 가까운 점
    posed.copy(at).sub(wand.position);
    const reach = posed.dot(along),
      on = THREE.MathUtils.clamp(reach, 0, WAND_LENGTH);
    posed.copy(wand.position).addScaledVector(along, on);
    const grip = wand.visible ? posed.distanceTo(at) : 0;
    const head = rig.B.Head;
    if (!head || !wand.visible) return { grip, headClear: 1 };
    this.head.copy(this.headAt);
    head.localToWorld(this.head);
    const { gap, seen, angle } = this.headAngle(along),
      shaft = seen * (WAND_LENGTH - GRIP_AT),
      butt = seen * GRIP_AT,
      // 화면에서 머리 가운데와 자루(주먹에서 앞뒤로 뻗은 선분) 사이
      pass = gap * Math.cos(angle),
      spot = THREE.MathUtils.clamp(pass, -butt, shaft),
      side = gap * Math.sin(angle),
      over = pass - spot,
      miss = Math.hypot(over, side);
    return { grip, headClear: miss - this.headRadius + HEAD_MARGIN };
  }

  // 카메라에서 본 화면 위에서: 주먹에서 머리 가운데까지의 거리(m), 자루가 화면에 누운 몫(0..1), 머리 쪽에서 자루까지 돈 각(라디안)
  private headAngle(along: THREE.Vector3): { gap: number; seen: number; angle: number } {
    const { view, toHead, flat, cross } = this;
    view.copy(this.head).sub(this.eye).normalize();
    toHead.copy(this.head).sub(this.fist);
    const depth = toHead.dot(view);
    toHead.addScaledVector(view, -depth);
    const sink = along.dot(view);
    flat.copy(along).addScaledVector(view, -sink);
    cross.crossVectors(toHead, flat);
    const sine = cross.dot(view),
      cosine = toHead.dot(flat);
    return { gap: toHead.length(), seen: flat.length(), angle: Math.atan2(sine, cosine) };
  }

  // 자루가 화면에서 머리를 가로지르지 않게 한다: 머리의 원에 걸리면 주먹을 축으로 원 바깥(접선)까지만 돌려 세운다.
  // 두 접선 가운데 늘 위쪽으로 비킨다(아래쪽은 턱 밑으로 가슴을 가로지른다). 걸렸으면 true
  private dodgeHead(turn: THREE.Quaternion): boolean {
    const { along } = this;
    along.copy(UP).applyQuaternion(turn);
    const { gap, seen, angle } = this.headAngle(along);
    if (gap < 1e-4 || seen < 0.05) return false;
    const share = this.headRadius / gap,
      ratio = Math.min(1, share),
      half = Math.asin(ratio),
      room = gap - this.headRadius,
      wide = Math.abs(angle),
      isShaftOn = wide < half && room < seen * (WAND_LENGTH - GRIP_AT),
      isButtOn = wide > Math.PI - half && room < seen * GRIP_AT;
    // 끝의 별이 얼굴에서 떨어져 있으려면 자루가 얼굴 쪽에서 이만큼은 돌아 있어야 한다(세 변으로 각을 낸다)
    const tip = seen * (WAND_LENGTH * TIP_ALONG - GRIP_AT),
      far = this.headRadius + STAR_ROOM,
      cosine = (gap * gap + tip * tip - far * far) / (2 * gap * tip),
      capped = THREE.MathUtils.clamp(cosine, -1, 1),
      forStar = Math.acos(capped),
      isStarOn = wide < forStar;
    if (!isShaftOn && !isButtOn && !isStarOn) return false;
    // 얼굴 쪽 방향을 화면에서 왼쪽으로 돌린 쪽이 위를 보면 그쪽이 위 접선이다 — 자루가 걸렸으면 위로(아래는 턱 밑으로 가슴을 가로지른다),
    // 별만 닿았으면 있던 쪽으로, 자루 밑동이 걸렸으면 아래로. 주먹이 얼굴 바로 밑이면 두 접선이 좌우로 갈리니 가려던 쪽으로 비킨다
    this.cross.crossVectors(this.view, this.toHead);
    const steep = this.cross.y / (this.cross.length() || 1),
      near = angle < 0 ? -1 : 1,
      upper = Math.abs(steep) < 0.4 ? near : Math.sign(steep),
      front = isShaftOn ? upper : near,
      isFrontOn = isShaftOn || isStarOn,
      way = isFrontOn ? front : -upper,
      forShaft = isShaftOn ? half : 0,
      edge = isFrontOn ? Math.max(forShaft, forStar) : Math.PI - half,
      delta = edge * way - angle;
    this.spin.setFromAxisAngle(this.view, delta);
    turn.premultiply(this.spin);
    return true;
  }

  // 그 점이 지금 자세에서 있는 높이(세계) — 뼈의 자리는 미리 맞춰 둔다
  private heightOf({ mesh, i }: SkinPoint): number {
    mesh.getVertexPosition(i, this.at);
    return this.at.applyMatrix4(mesh.matrixWorld).y;
  }

  private apply(rig: Rig, act: HeroAct) {
    const { pose, time } = this;
    const { faceDir, leftDir } = rig;
    const breathPhase = time * 2.1,
      breath = Math.sin(breathPhase) * 0.025;
    const { tilt } = this.actor;
    // 온몸의 움직임: 휘두르면 무릎을 굽혔다 펴며 허리를 쓰고, 별자리가 뜨면 폴짝, 끊기면 휘청(누우면 모두 멎는다)
    const upright = 1 - pose.lie,
      swingPhase = this.swingKick * Math.PI,
      hopPhase = this.hopKick * Math.PI,
      reelPhase = this.reelKick * Math.PI * 3,
      swingWave = Math.sin(swingPhase) * upright,
      hopWave = Math.sin(hopPhase) * upright,
      reelWave = Math.sin(reelPhase) * this.reelKick * upright,
      crouch = swingWave * SWING_KNEE + hopWave * HOP_TUCK + this.reelKick * upright * REEL_KNEE;
    // 서면 발이 돗자리에 닿고(높이는 stand 가 밑창으로 맞춘다), 누우면 등이 닿는다(머리가 난간 쪽으로 간다)
    const height = BODY_CENTER + (LIE_Y - BODY_CENTER) * pose.lie,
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
    // 다리는 조금 앞으로 딛는다(누우면 펴서 벌린다). 지팡이를 번쩍 들 때는 발을 구른다
    const kickPhase = time * 11,
      kick = act === "cheer" ? Math.sin(kickPhase) * 0.18 : 0,
      thigh = pose.legs * 0.25 * upright,
      spread = -(0.04 + 0.2 * pose.lie) * leftDir;
    const leftThigh = thigh + kick + crouch,
      rightThigh = thigh - kick + crouch;
    poseBone(rig, "LeftUpLeg", leftThigh, spread);
    poseBone(rig, "RightUpLeg", rightThigh, -spread);
    const knee = -0.06 - crouch * 2;
    poseBone(rig, "LeftLeg", knee, 0);
    poseBone(rig, "RightLeg", knee, 0);
    // 발바닥은 돗자리와 나란히 둔다(다리가 기운 만큼 발목을 되돌린다)
    const leftSole = (-leftThigh - knee) * upright,
      rightSole = (-rightThigh - knee) * upright;
    poseBone(rig, "LeftFoot", leftSole, 0);
    poseBone(rig, "RightFoot", rightSole, 0);
    // 움찔할 때는 팔꿈치 아래가 파닥이고, 지팡이를 번쩍 들면 두 팔을 흔든다
    const shakePhase = time * 34,
      shake = act === "ouch" ? Math.sin(shakePhase) * 0.2 : 0,
      wavePhase = time * 15,
      wave = act === "cheer" ? Math.sin(wavePhase) * 0.2 : 0;
    // 지팡이 든 팔(main)과 다른 팔(off). 왼손으로 들면 두 팔의 값이 좌우로 뒤집혀 들어간다
    const { mirror } = this,
      out = leftDir * mirror,
      twist = faceDir * leftDir * mirror;
    const armSide = -pose.armDown * out,
      armTwist = (pose.armBack - wave) * twist,
      elbowSide = (pose.elbowUp + shake) * out,
      elbowTwist = -pose.elbowFront * twist;
    swingArm(rig, this.mainSide, 0, armSide, armTwist, 0, elbowSide, elbowTwist);
    const offSide = pose.offDown * out,
      offTwist = -(pose.offBack - wave) * twist,
      offElbowSide = -(pose.offElbowUp + shake) * out,
      offElbowTwist = pose.offElbowFront * twist;
    swingArm(rig, this.offSide, 0, offSide, offTwist, 0, offElbowSide, offElbowTwist);
    followHand(rig);
  }

  // 밑창이 돗자리에 닿게 몸의 높이를 맞춘다(폴짝 뛸 때만 그만큼 뜬다). 누우면 등으로 닿으니 그만큼 덜 맞춘다
  private stand() {
    const { soles, pose } = this,
      { tilt } = this.actor,
      upright = 1 - pose.lie;
    if (soles.length === 0 || upright <= 0) return;
    this.root.updateMatrixWorld(true);
    let lowest = Infinity;
    for (const sole of soles) {
      const y = this.heightOf(sole);
      lowest = Math.min(lowest, y);
    }
    const hopPhase = this.hopKick * Math.PI,
      hop = Math.sin(hopPhase) * HOP_UP,
      floor = this.root.position.y + SOLE_GAP + hop,
      short = (floor - lowest) / BODY_SCALE;
    tilt.position.y += short * upright;
  }

  // 겨눌 곳이 있으면 지팡이 든 팔을 그쪽으로 내민다(어깨 아래에서) — 몸짓의 손 자리에서 겨누는 자리로 넘어간다.
  // 옮겨 쥐는 동안에는 두 손이 배 앞의 한 자리로 모였다가 흩어진다
  private reachOut(rig: Rig) {
    const { mainSide, offSide, aimMix, posed, at, meetAt, offAt } = this,
      hand = rig.B[ARMS[mainSide][1]],
      other = rig.B[ARMS[offSide][1]],
      spread = this.passKick * 2 - 1,
      near = this.passKick > 0 ? 1 - Math.abs(spread) : 0,
      meet = near * near * (3 - 2 * near);
    if (!hand || (aimMix < 0.01 && meet <= 0)) return;
    this.root.updateMatrixWorld(true);
    posed.setFromMatrixPosition(hand.matrixWorld);
    if (other) offAt.setFromMatrixPosition(other.matrixWorld);
    shoulderAt(rig, offSide, meetAt);
    shoulderAt(rig, mainSide, this.shoulder);
    rig.tiltG.getWorldQuaternion(this.bodyTurn);
    const long = this.armLength * this.stretch;
    at.copy(this.way).applyQuaternion(this.bodyTurn).multiplyScalar(long).add(this.shoulder);
    posed.lerp(at, aimMix);
    if (meet > 0) {
      const down = -MEET_DOWN * this.armLength,
        ahead = MEET_AHEAD * this.armLength;
      at.set(0, down, ahead).applyQuaternion(this.bodyTurn);
      meetAt.add(this.shoulder).multiplyScalar(0.5).add(at);
      posed.lerp(meetAt, meet);
      offAt.lerp(meetAt, meet);
    }
    reachHand(rig, mainSide, posed);
    if (meet > 0 && other) reachHand(rig, offSide, offAt);
  }

  // 지팡이의 자루가 주먹을 지나고, 끝은 겨눈 곳을 가리킨다(주먹을 축으로 돈다). 누우면 내려놓는다
  private holdWand(act: HeroAct, aim: HeroAim | null, eye: THREE.Vector3, dt: number) {
    const { wand, along, toEye, across, fist, fumble } = this;
    wand.visible = act !== "sleep";
    if (act === "sleep") return;
    if (aim) along.copy(aim.spot).sub(fist).normalize();
    // 겨눌 곳이 없으면 아래팔이 뻗은 쪽에서 하늘로 세워 든다
    else along.copy(fist).sub(this.elbow).normalize().lerp(UP, WAND_UPRIGHT).normalize();
    // 끝의 별이 카메라를 보게 자루를 축으로 돌려 둔다
    toEye.copy(eye).sub(fist);
    const leaning = toEye.dot(along);
    toEye.addScaledVector(along, -leaning).normalize();
    across.crossVectors(along, toEye);
    this.basis.makeBasis(across, along, toEye);
    this.aimed.setFromRotationMatrix(this.basis);
    // 그으면 까딱, 놓치면 쥔 채로 파르르 떨린다(손을 떠나지 않는다)
    const arc = fumble * Math.PI * 5,
      shake = Math.sin(arc) * fumble * FUMBLE_SHAKE,
      swingArc = this.swingKick * Math.PI,
      whip = Math.sin(swingArc) * SWING_WAND * this.side,
      turn = shake + whip;
    this.spin.setFromAxisAngle(toEye, turn);
    this.aimed.premultiply(this.spin);
    this.head.copy(this.headAt);
    this.actor.rig?.B.Head?.localToWorld(this.head);
    this.dodgeHead(this.aimed);
    const pull = ease(26, dt) || 1,
      grab = fumble > 0 || this.swingKick > 0 ? 1 : pull;
    wand.quaternion.slerp(this.aimed, grab);
    // 가는 길에 머리가 있으면 돌아가지 않고 갈 방향으로 바로 선다(갈 방향은 이미 머리를 비켜 있다)
    if (this.dodgeHead(wand.quaternion)) wand.quaternion.copy(this.aimed);
    along.copy(UP).applyQuaternion(wand.quaternion);
    wand.position.copy(fist).addScaledVector(along, -GRIP_AT);
    const reach = WAND_LENGTH * TIP_ALONG;
    this.tip.copy(wand.position).addScaledVector(along, reach);
  }

  // 두 손은 별의 것이다 — 들고 있던 것과 보드는 내려놓고, 지팡이 드는 손만 주먹을 쥔다(늦게 끼워질 수 있어 프레임마다)
  private emptyHands(rig: Rig, act: HeroAct) {
    this.actor.hideBoard();
    const { hand } = rig.worn;
    if (hand) hand.visible = false;
    const grip = act === "sleep" ? 0 : 1;
    gripHand(rig, this.mainSide, grip);
    const offGrip = this.passKick > 0 ? grip : 0;
    gripHand(rig, this.offSide, offGrip);
  }

  private findHand(rig: Rig) {
    this.root.updateMatrixWorld(true);
    const { mainSide } = this,
      fore = rig.B[ARMS[mainSide][0]],
      head = rig.B.Head;
    shoulderAt(rig, mainSide, this.shoulder);
    fistCenter(rig, mainSide, this.fist);
    if (fore) this.elbow.setFromMatrixPosition(fore.matrixWorld);
    if (head) this.crown.setFromMatrixPosition(head.matrixWorld);
  }
}

// 받은 지팡이는 자루가 주먹보다 굵어 쥔 손이 자루에 파묻힌다 — 별 아래의 자루만 축 쪽으로 모아 가늘게 한다(한 번만)
function slimShaft(wand: THREE.Object3D) {
  wand.traverse((part) => {
    const { geometry } = part as THREE.Mesh<THREE.BufferGeometry>;
    if (!geometry || geometry.userData.isSlim) return;
    geometry.computeBoundingBox();
    const box = geometry.boundingBox,
      at = geometry.attributes.position;
    if (!box) return;
    const tall = box.max.y - box.min.y || 1,
      from = SHAFT_TOP - SHAFT_BLEND;
    for (let i = 0; i < at.count; i += 1) {
      const along = (at.getY(i) - box.min.y) / tall,
        loose = THREE.MathUtils.smoothstep(along, from, SHAFT_TOP),
        keep = SHAFT_SLIM + (1 - SHAFT_SLIM) * loose,
        x = at.getX(i) * keep,
        z = at.getZ(i) * keep;
      at.setX(i, x);
      at.setZ(i, z);
    }
    at.needsUpdate = true;
    geometry.userData.isSlim = true;
  });
}
