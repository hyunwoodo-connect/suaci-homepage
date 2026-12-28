import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig, SkinPoint } from "@/lib/avatar/rig-body";
import { followHand, handSkinPoints, palmCenter } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";

import { STAR_LIT, TOY } from "./palette";
import { MAT_AT } from "./roof";
import { Solid, toyMaterial } from "./solid";

// 돗자리에 앉아 하늘을 보는 내 아바타. 등 뒤에서 보이므로 몸짓은 팔과 어깨, 고개로 말한다:
// 긋는 손가락을 따라 오른팔이 하늘을 짚고, 손을 놓치면 손을 털며 움츠리고, 별자리가 뜨면 박수를 치고, 다 그리면 벌렁 눕는다

/** 몸짓: 숨 쉬는 별을 가리키며 기다리기 · 긋기 · 손 털기 · 박수 · 눕기 */
export type HeroAct = "wait" | "draw" | "ouch" | "clap" | "sleep";

/** 이번 프레임 */
export interface HeroFrame {
  dt: number;
  act: HeroAct;
  /** 손끝이 짚을 곳(세계의 자리). 없으면 팔을 내린다 */
  aim: THREE.Vector3 | null;
}

/** 앉은 몸의 크기 */
const BODY_SCALE = 1.15;
/** 앉았을 때·누웠을 때 몸 가운데의 높이(몸의 단위) */
const SIT_Y = 0.3,
  LIE_Y = 0.2;
/** 손끝이 짚는 면: 사람보다 이만큼(m) 앞 — 여기서 눈길과 만나는 곳을 짚어야 뒤에서 볼 때 팔이 별 쪽으로 뻗어 보인다 */
export const REACH_AHEAD = 1;

const UP = new THREE.Vector3(0, 1, 0);

/** 뼈마다의 값: 한 몸짓은 이 표 하나다(오른팔 = 짚는 팔, off = 왼팔) */
interface Pose {
  /** 허리를 뒤로 젖힘·옆으로 기울임 */
  lean: number;
  side: number;
  /** 고개를 젖힘·돌림 */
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
  /** 누운 정도(0..1) */
  lie: number;
}

/** 기다린다: 뒤로 살짝 기대앉아 왼손으로 바닥을 짚고 하늘을 본다 */
const SIT: Pose = {
  lean: 0.22,
  side: 0,
  nod: 0.38,
  look: 0,
  armDown: 0.5,
  armBack: -0.5,
  elbowUp: 0.4,
  elbowFront: 0.5,
  offDown: 0.75,
  offBack: 0.45,
  offElbowUp: 0,
  offElbowFront: 0,
  lie: 0,
};
/** 손을 놓쳤다: 움츠리고 손을 턴다 */
const OUCH: Partial<Pose> = {
  lean: 0.05,
  nod: -0.1,
  armDown: -0.35,
  armBack: -0.7,
  elbowUp: 1.5,
  elbowFront: 0.2,
};
/** 박수: 두 손을 머리 위 앞에서 모은다 */
const CLAP: Partial<Pose> = {
  lean: 0.3,
  nod: 0.5,
  armDown: -0.95,
  armBack: -1.05,
  elbowUp: 0.5,
  elbowFront: 0.7,
  offDown: -0.95,
  offBack: -1.05,
  offElbowUp: 0.5,
  offElbowFront: 0.7,
};
/** 눕는다: 팔베개를 하고 벌렁 */
const SLEEP: Partial<Pose> = {
  lean: 0,
  nod: 0.1,
  look: 0.25,
  armDown: -1.1,
  armBack: 0.2,
  elbowUp: 2.1,
  elbowFront: 0,
  offDown: -1.1,
  offBack: 0.2,
  offElbowUp: 2.1,
  offElbowFront: 0,
  lie: 1,
};

/** 돗자리 위의 사람 */
export class Hero {
  readonly root = new THREE.Group();
  /** 짚는 손바닥(세계의 자리) */
  readonly palm = new THREE.Vector3();
  /** 손에 쥔 별 지팡이 — 팔이 짧아 머리에 가리므로 지팡이 끝이 별을 짚는다(무대에 따로 놓고 손을 따라간다) */
  readonly wand = buildWand();
  private readonly grip: SkinPoint[];
  private readonly pose: Pose = { ...SIT };
  private readonly want: Pose = { ...SIT };
  /** 팔을 겨눌 때의 값(armDown, armBack) */
  private readonly reach = { down: -0.9, back: -0.9 };
  /** 팔의 값과 손끝이 가리키는 각 사이의 어긋남 — 처음에 한 번 잰다 */
  private readonly offset = { pitch: 0, yaw: 0 };
  private readonly shoulder = new THREE.Vector3();
  private readonly toward = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private readonly aimed = new THREE.Quaternion();
  private time = 0;

  constructor(private readonly actor: Actor) {
    const { rig } = actor;
    this.grip = rig ? handSkinPoints(rig, -rig.leftDir) : [];
    actor.root.scale.setScalar(BODY_SCALE);
    this.root.add(actor.root);
    this.root.position.set(MAT_AT.x - 0.38, 0.04, MAT_AT.z);
    // 사람은 난간 너머 하늘(-z)을 본다
    this.root.rotation.y = Math.PI;
    if (rig) this.learnReach(rig);
    this.update({ dt: 0, act: "wait", aim: null });
  }

  /** 한 프레임 */
  update({ dt, act, aim }: HeroFrame) {
    this.time += dt;
    const { rig } = this.actor;
    this.choose(act, aim, rig);
    const { pose, want } = this,
      rate = act === "sleep" ? 3 : act === "ouch" ? 22 : 14;
    for (const key of Object.keys(pose) as (keyof Pose)[])
      pose[key] += (want[key] - pose[key]) * ease(rate, dt);
    if (!rig) return;
    this.emptyHands(rig);
    this.apply(rig, act);
    this.findHand(rig);
    this.holdWand(act, dt);
  }

  /** 치운다 */
  dispose() {
    this.root.removeFromParent();
    this.wand.removeFromParent();
    this.wand.geometry.dispose();
    this.wand.material.dispose();
    this.actor.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 이번 프레임에 가려는 몸짓을 want 에 담는다
  private choose(act: HeroAct, aim: THREE.Vector3 | null, rig: Rig | null) {
    const { want } = this;
    Object.assign(want, SIT);
    if (act === "ouch") Object.assign(want, OUCH);
    if (act === "clap") Object.assign(want, CLAP);
    if (act === "sleep") Object.assign(want, SLEEP);
    if (!aim || !rig || (act !== "draw" && act !== "wait")) return;
    this.steer(aim);
    want.armDown = this.reach.down;
    want.armBack = this.reach.back;
    // 기다릴 때는 팔꿈치를 굽혀 슬쩍 가리키고, 그을 때는 쭉 뻗는다
    want.elbowUp = act === "draw" ? 0 : 0.55;
    want.elbowFront = 0;
    const yaw = this.yawOf(this.toward);
    want.look = THREE.MathUtils.clamp(yaw * 0.8, -0.5, 0.5);
    want.side = THREE.MathUtils.clamp(yaw * 0.25, -0.15, 0.15);
    want.nod = 0.3 + this.toward.y * 0.3;
  }

  // 가리킬 방향의 높이각과 좌우각이 곧 팔의 두 값이다(뼈는 먼저 들고 그다음 위에서 본 대로 돈다) — 어긋남만 처음에 재 둔다
  private steer(aim: THREE.Vector3) {
    const { shoulder, toward, offset, reach } = this;
    toward.copy(aim).sub(shoulder).normalize();
    const down = -Math.asin(toward.y) - offset.pitch,
      back = this.yawOf(toward) - offset.yaw;
    reach.down = THREE.MathUtils.clamp(down, -2.6, 0.6);
    reach.back = THREE.MathUtils.clamp(back, -3.3, 0.9);
  }

  // 화면에서 오른쪽이 +인 좌우각(사람은 -z 를 본다)
  private yawOf(direction: THREE.Vector3): number {
    return Math.atan2(direction.x, -direction.z);
  }

  // 팔의 두 값이 0 일 때 손끝이 어디를 가리키는지 한 번 재 둔다(뼈대마다 쉬는 자세가 다르다)
  private learnReach(rig: Rig) {
    const { pose, reach, offset } = this;
    Object.assign(pose, SIT, {
      armDown: reach.down,
      armBack: reach.back,
      elbowUp: 0,
      elbowFront: 0,
    });
    this.apply(rig, "draw");
    this.findHand(rig);
    const pointing = this.palm.clone().sub(this.shoulder).normalize();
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
    // 앉으면 엉덩이가 돗자리에 닿고, 누우면 등이 닿는다(머리가 카메라 쪽 방석으로 간다)
    tilt.position.set(0, SIT_Y + (LIE_Y - SIT_Y) * pose.lie, 0.7 * pose.lie);
    tilt.rotation.set((-Math.PI / 2) * pose.lie, 0, 0);
    const hipSide = pose.side * leftDir;
    poseBone(rig, "Hips", pose.lean, hipSide);
    const spineLean = pose.lean * 0.4 + breath;
    poseBone(rig, "Spine01", spineLean, hipSide * 0.6);
    poseBone(rig, "neck", 0, 0);
    const headTurn = -pose.look * faceDir * leftDir;
    poseBone(rig, "Head", pose.nod, 0, headTurn);
    // 다리는 앞으로 뻗는다(누우면 편다). 박수를 칠 때는 발끝을 까딱인다
    const kickPhase = time * 11,
      kick = act === "clap" ? Math.sin(kickPhase) * 0.18 : 0,
      thigh = (Math.PI / 2 - pose.lean) * (1 - pose.lie),
      spread = 0.14 * leftDir;
    poseBone(rig, "LeftUpLeg", thigh + kick, spread);
    poseBone(rig, "RightUpLeg", thigh - kick, -spread);
    poseBone(rig, "LeftLeg", -0.12, 0);
    poseBone(rig, "RightLeg", -0.12, 0);
    poseBone(rig, "LeftFoot", 0.1, 0);
    poseBone(rig, "RightFoot", 0.1, 0);
    // 손을 털 때는 팔꿈치 아래가 파닥이고, 박수는 두 손이 모였다 벌어진다
    const shakePhase = time * 34,
      shake = act === "ouch" ? Math.sin(shakePhase) * 0.35 : 0,
      clapPhase = time * 17,
      clap = act === "clap" ? Math.sin(clapPhase) * 0.3 : 0;
    const side = faceDir * leftDir;
    const armSide = -pose.armDown * leftDir,
      armTwist = (pose.armBack - clap) * side;
    poseBone(rig, "RightArm", 0, armSide, armTwist);
    const elbowSide = (pose.elbowUp + shake) * leftDir,
      elbowTwist = -pose.elbowFront * side;
    poseBone(rig, "RightForeArm", 0, elbowSide, elbowTwist);
    const offSide = pose.offDown * leftDir,
      offTwist = -(pose.offBack - clap) * side;
    poseBone(rig, "LeftArm", 0, offSide, offTwist);
    const offElbowSide = -pose.offElbowUp * leftDir,
      offElbowTwist = pose.offElbowFront * side;
    poseBone(rig, "LeftForeArm", 0, offElbowSide, offElbowTwist);
    followHand(rig);
  }

  // 지팡이는 손바닥에서 팔이 뻗은 쪽으로 선다. 박수를 치거나 누우면 내려놓는다
  private holdWand(act: HeroAct, dt: number) {
    const { wand, along } = this,
      isDown = act === "clap" || act === "sleep";
    wand.visible = !isDown;
    if (isDown) return;
    along.copy(this.palm).sub(this.shoulder).normalize();
    // 손을 털 때는 지팡이도 파르르 떤다
    const shake = act === "ouch" ? Math.sin(this.time * 34) * 0.25 : 0;
    along.x += shake;
    along.normalize();
    wand.position.copy(this.palm);
    this.aimed.setFromUnitVectors(UP, along);
    wand.quaternion.slerp(this.aimed, ease(24, dt) || 1);
  }

  // 두 손은 별의 것이다 — 들고 있던 것과 보드는 내려놓는다(늦게 끼워질 수 있어 프레임마다)
  private emptyHands(rig: Rig) {
    this.actor.hideBoard();
    const { hand } = rig.worn;
    if (hand) hand.visible = false;
  }

  private findHand(rig: Rig) {
    this.root.updateMatrixWorld(true);
    rig.B.RightArm?.getWorldPosition(this.shoulder);
    if (this.grip.length === 0) return;
    palmCenter(rig, this.grip, this.palm).applyMatrix4(rig.av.matrixWorld);
  }
}

/* ─── 내부 ─────────────────────────── */

// 별 지팡이: 줄무늬 막대 끝에 통통한 별(손잡이가 원점, +y 로 선다)
function buildWand(): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  const solid = new Solid();
  solid.tube(0.018, 0.022, 0.62, TOY.cream, { at: [0, 0.25, 0] });
  for (let i = 0; i < 4; i += 1) {
    const y = 0.06 + i * 0.13;
    solid.tube(0.024, 0.024, 0.04, TOY.lilac, { at: [0, y, 0] });
  }
  solid.ball(0.085, STAR_LIT, { at: [0, 0.6, 0], size: [1, 1, 0.7] });
  for (let i = 0; i < 5; i += 1) {
    const turn = (i / 5) * Math.PI * 2,
      x = Math.sin(turn) * 0.09,
      y = 0.6 + Math.cos(turn) * 0.09;
    const point = new THREE.ConeGeometry(0.05, 0.1, 8);
    solid.add(point, STAR_LIT, { at: [x, y, 0], turn: [0, 0, -turn], size: [1, 1, 0.7] });
  }
  const gloss = toyMaterial(0.35);
  gloss.emissive = new THREE.Color("#4a3a10");
  return solid.mesh(gloss);
}
