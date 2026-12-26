import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig, SkinPoint } from "@/lib/avatar/rig-body";
import { followHand, handSkinPoints, palmCenter } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Throw } from "./flick";
import { CHAIR, CHAIR_DARK, TRIM } from "./palette";
import { Solid, toyMaterial } from "./solid";

// 사무실 의자에 앉은 내 아바타. 등 뒤에서 보이므로 몸짓은 팔과 어깨, 의자로 말한다:
// 종이를 구기고, 오른팔을 뒤로 젖혀 겨누고, 휙 던지고, 들어가면 만세(연속이면 의자째 빙글), 빗나가면 머리를 감싼다

/** 몸짓: 쥐고 기다리기 · 구기기 · 지켜보기 · 만세 · 아이고 */
export type HeroAct = "hold" | "fetch" | "watch" | "cheer" | "groan";

/** 이번 프레임 */
export interface HeroFrame {
  dt: number;
  act: HeroAct;
  /** 겨누는 중이면 그 던지기(팔을 그만큼 젖힌다) */
  aim: Throw | null;
  /** 누르고만 있나(팔을 들어 답한다) */
  isHeld: boolean;
  /** 날아가는 종이가 옆으로 벗어난 정도(m) — 몸이 따라 기운다 */
  drift: number;
}

/** 앉는 자리(m)와 의자 높이 */
const SEAT_X = -0.42,
  SEAT_Z = -0.02,
  SEAT_Y = 0.5;
/** 앉은 몸의 크기 */
const BODY_SCALE = 1.14;
/** 던지는 몸짓의 길이(초) */
const THROW_SECONDS = 0.34;

/** 뼈마다의 값: 한 몸짓은 이 표 하나다. 팔은 가만두면 옆으로 비스듬히 내려 뻗는다(오른팔 = 던지는 팔, off = 왼팔) */
interface Pose {
  /** 허리를 앞으로 숙임·옆으로 기울임·돌림 */
  lean: number;
  side: number;
  twist: number;
  /** 고개를 숙임·돌림 */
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
}

/** 뭉치를 쥐고 기다린다: 오른손은 몸 옆에 들고, 왼손은 책상 쪽에 */
const REST: Pose = {
  lean: 0.06,
  side: 0,
  twist: 0,
  nod: 0,
  look: 0,
  armDown: -0.1,
  armBack: -0.2,
  elbowUp: 1.3,
  elbowFront: 0.3,
  offDown: 0.55,
  offBack: -0.9,
  offElbowUp: 0,
  offElbowFront: 0.5,
};
/** 누르면: 뭉치를 귀 옆으로 든다 */
const READY: Partial<Pose> = { armDown: -0.6, armBack: 0.2, elbowUp: 1.45, elbowFront: 0 };
/** 세게 겨눌수록 더: 팔을 뒤로 젖히고 몸을 튼다 */
const WOUND: Partial<Pose> = { lean: -0.2, twist: 0.4, armBack: 0.75, armDown: -0.9, elbowUp: 1.3 };
/** 던진 직후: 팔을 앞으로 쭉 뻗고 몸이 쏠린다 */
const FLUNG: Partial<Pose> = {
  lean: 0.3,
  twist: -0.3,
  armDown: -1.2,
  armBack: -0.75,
  elbowUp: 0,
  elbowFront: 0,
};
/** 새 종이: 왼손이 책상의 더미를 집어 넘기고 오른손이 받아 구긴다 */
const CRUMPLE: Partial<Pose> = {
  lean: 0.1,
  look: 0.35,
  offDown: -0.5,
  offBack: -1.2,
  offElbowFront: 0.1,
  armDown: -0.3,
  elbowUp: 1.1,
};
/** 만세: 머리 옆으로 넓게 든다 */
const CHEER: Partial<Pose> = {
  lean: -0.16,
  nod: -0.25,
  armDown: -1.15,
  armBack: 0,
  elbowUp: 0.5,
  elbowFront: 0,
  offDown: -1.15,
  offBack: 0,
  offElbowUp: 0.5,
  offElbowFront: 0,
};
/** 아이고: 두 팔을 축 늘어뜨리고 고개를 떨군다(머리가 커서 머리를 감싸면 뒤에서 안 보인다) */
const GROAN: Partial<Pose> = {
  lean: 0.34,
  nod: 0.5,
  armDown: 0.4,
  armBack: -0.15,
  elbowUp: 0,
  elbowFront: 0,
  offDown: 0.4,
  offBack: -0.15,
  offElbowUp: 0,
  offElbowFront: 0,
};

/** 의자와 사람 */
export class Hero {
  readonly root = new THREE.Group();
  /** 오른손바닥(세계의 자리) — 종이가 여기 쥐여 있다 */
  readonly palm = new THREE.Vector3();
  private readonly chair: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private readonly grip: SkinPoint[];
  private readonly pose: Pose = { ...REST };
  private readonly want: Pose = { ...REST };
  private time = 0;
  /** 던진 뒤 지난 시간(초) */
  private sinceThrow = 9;
  /** 의자가 돌고 남은 각(라디안) */
  private spin = 0;
  private bounce = 0;

  constructor(private readonly actor: Actor) {
    const { rig } = actor;
    this.grip = rig ? handSkinPoints(rig, -rig.leftDir) : [];
    this.chair = buildChair();
    actor.root.scale.setScalar(BODY_SCALE);
    this.root.add(this.chair, actor.root);
    this.root.position.set(SEAT_X, 0, SEAT_Z);
    // 사람은 휴지통 쪽(-z)을 본다
    this.root.rotation.y = Math.PI;
    this.update({ dt: 0, act: "hold", aim: null, isHeld: false, drift: 0 });
  }

  /** 던졌다 */
  toss() {
    this.sinceThrow = 0;
  }

  /** 의자째 한 바퀴 돈다(연속 골의 세리머니) */
  twirl(turns: number) {
    if (!REDUCED_MOTION) this.spin += Math.PI * 2 * turns;
  }

  /** 한 프레임 */
  update({ dt, act, aim, isHeld, drift }: HeroFrame) {
    this.time += dt;
    this.sinceThrow += dt;
    this.choose(act, aim, isHeld, drift);
    const isSnappy = this.sinceThrow < THROW_SECONDS || act === "cheer",
      rate = isSnappy ? 26 : 13;
    const { pose, want } = this;
    for (const key of Object.keys(pose) as (keyof Pose)[])
      pose[key] += (want[key] - pose[key]) * ease(rate, dt);
    this.spin *= 1 - ease(4.2, dt);
    const lively = act === "cheer" ? 1 : 0;
    this.bounce += (lively - this.bounce) * ease(10, dt);
    this.root.rotation.y = Math.PI + this.spin;
    const { rig } = this.actor;
    if (!rig) return;
    this.emptyHands(rig);
    this.apply(rig);
    this.findHands(rig);
  }

  dispose() {
    this.root.removeFromParent();
    this.chair.geometry.dispose();
    this.chair.material.dispose();
    this.actor.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 이번 프레임에 가려는 몸짓을 want 에 담는다
  private choose(act: HeroAct, aim: Throw | null, isHeld: boolean, drift: number) {
    const { want } = this;
    Object.assign(want, REST);
    if (this.sinceThrow < THROW_SECONDS) {
      Object.assign(want, FLUNG);
      return;
    }
    if (act === "fetch") Object.assign(want, CRUMPLE);
    if (act === "cheer") Object.assign(want, CHEER);
    if (act === "groan") Object.assign(want, GROAN);
    if (act === "watch") {
      // 날아가는 종이를 따라 몸이 기운다(몸으로 미는 시늉)
      const pull = THREE.MathUtils.clamp(drift, -1, 1);
      want.side = pull * 0.3;
      want.lean = 0.16;
      want.look = -pull * 0.3;
    }
    if (act !== "hold" || (!aim && !isHeld)) return;
    Object.assign(want, READY);
    if (!aim) return;
    const { power, yaw } = aim;
    const wound = 0.35 + 0.65 * power;
    blend(want, WOUND, wound);
    want.twist += yaw * 0.5;
    want.look = -yaw * 0.9;
  }

  private apply(rig: Rig) {
    const { pose, time, bounce } = this;
    const { faceDir, leftDir } = rig;
    const breathPhase = time * 2.1,
      breath = Math.sin(breathPhase) * 0.025;
    const hopPhase = time * 12,
      hopWave = Math.sin(hopPhase),
      hop = Math.abs(hopWave) * 0.05 * bounce;
    const { tilt } = this.actor;
    // 앉으면 엉덩이가 의자에 닿는다
    const seated = SEAT_Y / BODY_SCALE + 0.27 + hop;
    tilt.position.set(0, seated, -0.02);
    tilt.rotation.z = 0;
    const hipSide = pose.side * leftDir,
      hipTwist = pose.twist * faceDir * leftDir;
    // 몸은 허리 위만 튼다 — 엉덩이째 틀면 다리가 의자 밖으로 돈다
    poseBone(rig, "Hips", -pose.lean, hipSide);
    const spineLean = breath - pose.lean * 0.4,
      spineSide = hipSide * 0.6;
    poseBone(rig, "Spine01", spineLean, spineSide, hipTwist);
    poseBone(rig, "neck", 0, 0);
    const headTurn = pose.look * faceDir * leftDir;
    poseBone(rig, "Head", -pose.nod, 0, headTurn);
    const kickPhase = time * (2 + bounce * 9),
      kick = Math.sin(kickPhase) * (0.06 + 0.25 * bounce);
    const spread = 0.12 * leftDir;
    const leftThigh = 1.36 + kick,
      rightThigh = 1.36 - kick,
      leftKnee = -1.25 + kick * 2,
      rightKnee = -1.25 - kick * 2;
    poseBone(rig, "LeftUpLeg", leftThigh, spread);
    poseBone(rig, "RightUpLeg", rightThigh, -spread);
    poseBone(rig, "LeftLeg", leftKnee, 0);
    poseBone(rig, "RightLeg", rightKnee, 0);
    poseBone(rig, "LeftFoot", 0.1, 0);
    poseBone(rig, "RightFoot", 0.1, 0);
    const wavePhase = time * 15,
      wave = Math.sin(wavePhase) * 0.16 * bounce;
    const side = faceDir * leftDir;
    const armSide = (wave - pose.armDown) * leftDir,
      armTwist = pose.armBack * side;
    poseBone(rig, "RightArm", 0, armSide, armTwist);
    const elbowSide = pose.elbowUp * leftDir,
      elbowTwist = -pose.elbowFront * side;
    poseBone(rig, "RightForeArm", 0, elbowSide, elbowTwist);
    const offSide = (pose.offDown + wave) * leftDir,
      offTwist = -pose.offBack * side;
    poseBone(rig, "LeftArm", 0, offSide, offTwist);
    const offElbowSide = -pose.offElbowUp * leftDir,
      offElbowTwist = pose.offElbowFront * side;
    poseBone(rig, "LeftForeArm", 0, offElbowSide, offElbowTwist);
    followHand(rig);
  }

  // 두 손은 종이의 것이다 — 들고 있던 것과 보드는 내려놓는다(늦게 끼워질 수 있어 프레임마다)
  private emptyHands(rig: Rig) {
    this.actor.hideBoard();
    const { hand } = rig.worn;
    if (hand) hand.visible = false;
  }

  private findHands(rig: Rig) {
    this.root.updateMatrixWorld(true);
    if (this.grip.length === 0) return;
    palmCenter(rig, this.grip, this.palm).applyMatrix4(rig.av.matrixWorld);
  }
}

/* ─── 내부 ─────────────────────────── */

function blend(into: Pose, toward: Partial<Pose>, amount: number) {
  for (const key of Object.keys(toward) as (keyof Pose)[]) {
    const goal = toward[key] ?? into[key];
    into[key] += (goal - into[key]) * amount;
  }
}

// 바퀴 달린 사무실 의자: 등받이가 낮아 뒤에서도 사람의 몸짓이 보인다
function buildChair(): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  const solid = new Solid();
  const cushion = SEAT_Y - 0.05,
    back = SEAT_Y + 0.3,
    brace = SEAT_Y + 0.06,
    post = SEAT_Y - 0.16,
    postMiddle = post / 2 + 0.06;
  solid.tube(0.29, 0.27, 0.1, CHAIR, { at: [0, cushion, 0] });
  solid.box([0.46, 0.3, 0.08], CHAIR, { at: [0, back, -0.27], turn: [-0.12, 0, 0] }, 0.04);
  solid.box([0.06, 0.24, 0.04], CHAIR_DARK, { at: [0, brace, -0.27] }, 0.015);
  solid.tube(0.035, 0.035, post, TRIM, { at: [0, postMiddle, 0] });
  for (let i = 0; i < 5; i += 1) {
    const turn = (i / 5) * Math.PI * 2,
      x = Math.sin(turn),
      z = Math.cos(turn);
    const legX = x * 0.16,
      legZ = z * 0.16,
      wheelX = x * 0.31,
      wheelZ = z * 0.31;
    solid.box([0.05, 0.04, 0.32], CHAIR_DARK, { at: [legX, 0.08, legZ], turn: [0, turn, 0] });
    solid.ball(0.04, CHAIR_DARK, { at: [wheelX, 0.04, wheelZ] });
  }
  const matte = toyMaterial(0.5);
  return solid.mesh(matte);
}
