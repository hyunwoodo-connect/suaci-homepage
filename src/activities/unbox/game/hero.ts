import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig, SkinPoint } from "@/lib/avatar/rig-body";
import { handSkinPoints, palmCenter } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { BLADE, CALM, HOT, KNIFE, WARM } from "./palette";
import { Solid, toyMaterial } from "./solid";

// 상자 너머에 무릎 꿇고 앉은 내 아바타. 오른손이 칼을 쥐고 내가 긋는 대로 테이프를 따라간다 —
// 팔은 표가 아니라 칼의 자리를 보고 푼다(어깨·팔꿈치를 조금씩 돌려 손바닥을 칼에 맞춘다).
// 뜯으면 튀어나온 물건 쪽으로 고개를 돌리고 두 주먹을 들썩이며 좋아하고, 삐끗하면 손을 털고, 다 뜯으면 뒤로 벌렁 눕는다(한 팔은 배 위, 한 팔은 옆).
// 눕힌 폰에서는 상자 뒤가 아니라 왼쪽 옆에 앉는다 — 얼굴이 화면 위로 잘리지 않는다

/** 몸짓: 긋기(칼을 따라간다) · 꺼낸 것을 보고 좋아하기 · 앗(손 털기) · 벌렁 눕기 */
export type HeroAct = "cut" | "cheer" | "oops" | "flop";

/** 이번 프레임 */
export interface HeroFrame {
  dt: number;
  act: HeroAct;
  /** 칼의 자리(무대) */
  knife: THREE.Vector3;
  /** 칼을 누르고 있나 */
  isDown: boolean;
  /** 아슬아슬함(0..1) — 손이 떨린다 */
  tension: number;
  /** 꺼낸 물건이 날아간 쪽(-1 왼쪽 · 1 오른쪽) — 좋아할 때 그쪽을 본다 */
  look: number;
  /** 살살 구간에서 칼의 빠르기(한계의 몇 배). 구간 밖이면 -1 — 칼의 빛깔로 보여 준다 */
  heat: number;
}

/** 앉는 자리(z, m) · 칼보다 몸이 얼마나 덜 움직이나 · 오른어깨가 상자 가운데에 오게 비키는 폭(m) */
const SEAT_Z = -0.56,
  FOLLOW = 0.6,
  SHOULDER = 0.12;
/** 사람의 크기(배) — 상자와 얼굴이 한 화면에 들어오게 */
const SIZE = 0.8;
/** 눕힌 폰: 사람이 작아지고 상자 왼쪽 옆에 앉는다(얼굴이 내내 다 보인다) — 크기 · 자리(x·z, m) · 칼을 따라 다가가는 비율 · 상자 쪽으로 몸을 트는 각(rad) */
const LOW_SIZE = 0.6,
  SIDE_X = -0.6,
  SIDE_Z = -0.08,
  SIDE_FOLLOW = 0.3,
  SIDE_TURN = 0.55;
/** 칼의 길이(m): 날 끝에서 손잡이 끝까지 — 팔이 짧아서 자루가 긴 장난감 칼을 쥔다 */
const KNIFE_LONG = 0.3;
/** 팔을 푸는 값의 차례: 앞으로 들기 · 내리기 · 안으로 돌리기 · 팔꿈치 */
type Arm = [number, number, number, number];
/** 값마다 갈 수 있는 끝 */
const ARM_MIN: Arm = [-0.6, -1.3, -1, 0.05],
  ARM_MAX: Arm = [2.3, 1.4, 1.6, 2.4];
/** 몸짓마다의 두 팔: 주먹 들고 좋아하기 · 앗 · 누워서 옆에 툭 내린 팔 · 누워서 배 위에 얹은 팔 · 왼손은 무릎에 */
const YAY: Arm = [0.55, -0.55, 0.1, 1.75],
  SHOOK: Arm = [1.1, 0.25, 0.5, 1.7],
  LAID: Arm = [0, 1.05, 0, 0.12],
  BELLY: Arm = [0.5, 1.05, 0.85, 1.5],
  REST: Arm = [0.55, 0.85, 0.4, 1.1];
/** 누운 자리: 발끝(z, m) · 등이 바닥에 닿는 높이(m) · 비스듬히 눕는 각(rad) */
const LIE_Z = 0.14,
  LIE_Y = 0.2,
  LIE_TURN = 0.42;
/** 좋아할 때 고개를 돌리는 각(rad) */
const GLANCE = 0.5;
/** 팔을 풀 때: 값을 흔들어 보는 폭 · 한 번에 가는 가장 큰 걸음 · 버팀(값이 튀지 않게) */
const NUDGE = 0.03,
  STRIDE = 0.3,
  DAMP = 0.0016;
/** 칼을 쥔 손이 쉬는 자리(몸에서 본 x·y·z, m) — 칼끝에서 이쪽으로 자루가 뻗는다.
 * 가슴 아래 옆구리 쪽에 둔다: 칼이 몸 가까이 와도 손과 자루가 얼굴 앞으로 올라오지 않는다 */
const GRIP_HOME = new THREE.Vector3(-0.2, 0.44, 0.2);
const AXIS_X = new THREE.Vector3(1, 0, 0),
  AXIS_Y = new THREE.Vector3(0, 1, 0);

/** 내 아바타와 칼 */
export class Hero {
  readonly root = new THREE.Group();
  /** 머리 위(말풍선이 오는 자리) · 머리 장식까지 친 꼭대기 */
  readonly headSpot = new THREE.Vector3(0, 1.3, SEAT_Z);
  readonly crown = new THREE.Vector3(0, 1.3, SEAT_Z);
  /** 머리뼈에서 꼭대기까지(m) */
  private crownAbove = 0.3;
  private readonly calm = new THREE.Color(CALM);
  private readonly warm = new THREE.Color(WARM);
  private readonly hot = new THREE.Color(HOT);
  private glance = 0;
  private readonly knife: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly palms: { right: SkinPoint[] };
  private readonly arm: Arm = [0.9, 0.5, 0.4, 1];
  private readonly off: Arm = [...REST];
  private readonly palm = new THREE.Vector3();
  private readonly goal = new THREE.Vector3();
  private readonly miss = new THREE.Vector3();
  private readonly solved = new THREE.Vector3();
  private readonly jacobian = [
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
  ];
  private readonly matrix = new THREE.Matrix3();
  /** 바닥에 무릎이 닿게 몸을 내린 높이(m) — 크기 1 일 때 가장 낮은 데의 높이로 적어 둔다 */
  private lowest = 0;
  private size = SIZE;
  private seatZ = SEAT_Z;
  /** 상자 옆에 앉았나(눕힌 폰) · 그때 상자 쪽으로 몸을 튼 각 */
  private isSide = false;
  private turn = 0;
  private topAbove = 0.3;
  private readonly home = new THREE.Vector3();
  private lean = 0;
  private flop = 0;
  private cheer = 0;
  private flinch = 0;
  private time = 0;

  constructor(private readonly actor: Actor) {
    const { rig } = actor;
    this.palms = { right: rig ? handSkinPoints(rig, -rig.leftDir) : [] };
    this.knife = buildKnife();
    this.root.add(actor.root, this.knife);
    actor.root.position.set(SHOULDER, 0, SEAT_Z);
    actor.root.scale.setScalar(SIZE);
    this.root.updateMatrixWorld(true);
    actor.root.rotation.order = "YXZ";
    if (rig) this.topAbove = this.measureCrown(rig) / SIZE;
    if (rig) this.lowest = this.measureLowest(rig) / SIZE;
    this.fit(false);
  }

  /** 화면에 맞춘다(isLow: 눕힌 폰 — 작아지고 다가앉는다) */
  fit(isLow: boolean) {
    this.isSide = isLow;
    this.turn = isLow ? SIDE_TURN : 0;
    this.size = isLow ? LOW_SIZE : SIZE;
    this.seatZ = isLow ? SIDE_Z : SEAT_Z;
    this.crownAbove = this.topAbove * this.size;
    this.actor.root.scale.setScalar(this.size);
  }

  // 바닥에 무릎이 닿게 몸을 내릴 높이
  private get kneel(): number {
    return 0.05 - this.lowest * this.size;
  }

  /** 손이 칼에서 떨어진 거리(m) — 팔이 닿는지 재는 데 쓴다 */
  get gap(): number {
    return this.miss.length();
  }

  /** 한 프레임 */
  update(frame: HeroFrame) {
    const { dt, act, knife } = frame;
    this.time += dt;
    this.glance += (frame.look - this.glance) * ease(10, dt);
    const isFlop = act === "flop",
      isCheer = act === "cheer";
    this.flop += (Number(isFlop) - this.flop) * ease(5, dt);
    this.cheer += (Number(isCheer) - this.cheer) * ease(12, dt);
    this.flinch += (Number(act === "oops") - this.flinch) * ease(14, dt);
    this.placeKnife(frame);
    const { rig } = this.actor;
    if (!rig) return;
    this.actor.hideBoard();
    // 손에 든 것(가방 등)은 내려놓는다 — 오른손은 칼의 것이다
    const bag = rig.worn.hand;
    if (bag) bag.visible = false;
    // 칼이 우리 쪽으로 올수록 상자 위로 몸을 숙인다
    const toward = this.isSide ? knife.x + 0.25 : knife.z + 0.2,
      near = toward / 0.45,
      wanted = act === "cut" ? THREE.MathUtils.clamp(near, 0, 1) : 0,
      // 긋는 동안은 칼을 따라 옆으로 비키고, 다 뜯으면 한가운데로 돌아온다
      behind = knife.x * FOLLOW + SHOULDER,
      beside = SIDE_X + (knife.x + 0.25) * SIDE_FOLLOW,
      seat = this.isSide ? beside : behind,
      seatX = isFlop ? 0 : seat,
      slide = act === "cut" || isFlop ? ease(7, dt) : 0;
    this.tint(frame.heat);
    this.lean += (wanted - this.lean) * ease(6, dt);
    this.actor.root.position.x += (seatX - this.actor.root.position.x) * slide;
    this.body(rig);
    this.root.updateMatrixWorld(true);
    if (act === "cut") this.reach(rig);
    else this.swing(act, dt);
    this.applyArm(rig);
    this.findSpots(rig);
  }

  /** 치운다 */
  dispose() {
    this.root.removeFromParent();
    this.knife.geometry.dispose();
    this.knife.material.dispose();
    this.actor.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 선 채로 잰다: 머리뼈에서 머리 장식의 꼭대기까지
  private measureCrown(rig: Rig): number {
    this.root.updateMatrixWorld(true);
    const { max } = new THREE.Box3().setFromObject(this.actor.root),
      head = rig.B.Head?.getWorldPosition(this.palm).y ?? max.y;
    const above = max.y - head;
    return Math.max(0.1, above);
  }

  // 살살 구간에서는 칼이 빠르기를 빛깔로 말한다: 초록(느긋) → 노랑(아슬) → 빨강(넘침)
  private tint(heat: number) {
    const { emissive } = this.knife.material,
      level = THREE.MathUtils.clamp(heat, 0, 1),
      early = level / 0.7,
      late = (level - 0.7) / 0.3;
    if (level < 0.7) emissive.lerpColors(this.calm, this.warm, early);
    else emissive.lerpColors(this.warm, this.hot, late);
    this.knife.material.emissiveIntensity = heat < 0 ? 0 : 0.85;
  }

  // 무릎 꿇은 자세에서 가장 낮은 데(무릎·발)의 높이
  private measureLowest(rig: Rig): number {
    this.actor.root.position.y = 0;
    poseKneel(rig, 1);
    this.root.updateMatrixWorld(true);
    let lowest = Infinity;
    for (const name of ["LeftLeg", "RightLeg", "LeftFoot", "RightFoot"]) {
      const bone = rig.B[name];
      if (!bone) continue;
      const { y } = bone.getWorldPosition(this.palm);
      lowest = Math.min(lowest, y);
    }
    return Number.isFinite(lowest) ? lowest : 0.45;
  }

  // 칼: 누르면 테이프에 닿고, 떼면 살짝 들린다. 긋는 몸짓이 아닌 동안에는 감춘다
  private placeKnife({ knife, isDown, tension, act }: HeroFrame) {
    const lifted = isDown ? 0.012 : 0.04,
      phase = this.time * 55,
      tremble = REDUCED_MOTION ? 0 : Math.sin(phase) * 0.004 * tension;
    this.knife.visible = act === "cut";
    const x = knife.x + tremble,
      y = knife.y + lifted;
    this.knife.position.set(x, y, knife.z);
    // 손이 갈 데: 칼끝에서 몸 쪽으로 자루 길이만큼
    const ratio = this.size / SIZE;
    this.home.copy(GRIP_HOME).multiplyScalar(ratio).applyAxisAngle(AXIS_Y, this.turn);
    this.goal.copy(this.home).add(this.actor.root.position).sub(this.knife.position);
    this.goal.setLength(KNIFE_LONG).add(this.knife.position);
  }

  // 몸통과 다리: 무릎 꿇고, 칼 쪽으로 숙이고, 숨 쉰다
  private body(rig: Rig) {
    const { time, lean, flop, cheer, flinch } = this,
      { root, tilt } = this.actor,
      inhale = time * 2.1,
      breath = Math.sin(inhale) * 0.02,
      beat = time * 11,
      bounce = Math.sin(beat),
      hop = Math.abs(bounce) * 0.09 * cheer,
      shiver = time * 40,
      // 벌렁: 뒤로 넘어가 등을 대고 눕는다(천천히 넘어가다 툭)
      lie = flop * flop * (3 - 2 * flop),
      up = 1 - lie,
      kneeling = this.kneel + hop;
    root.position.y = kneeling + (LIE_Y - kneeling) * lie;
    root.position.z = this.seatZ + (LIE_Z - this.seatZ) * lie;
    root.rotation.x = (-Math.PI / 2) * lie;
    root.rotation.y = this.turn * up + LIE_TURN * lie;
    tilt.rotation.z = Math.sin(shiver) * 0.03 * flinch;
    const bend = lean * 0.45 - cheer * 0.2 - flinch * 0.25,
      nod = (-0.3 + lean * 0.1 - cheer * 0.35 - flinch * 0.3) * up,
      spine = breath - bend * up,
      turn = this.glance * GLANCE * cheer * rig.leftDir;
    poseBone(rig, "Hips", 0, 0);
    poseBone(rig, "Spine01", spine, 0);
    poseBone(rig, "neck", 0, 0);
    poseBone(rig, "Head", -nod, 0, -turn);
    poseKneel(rig, up);
  }

  // 오른팔을 칼에 맞춘다: 값 넷을 조금씩 흔들어 손바닥이 어디로 가는지 보고, 칼 쪽으로 한 걸음 옮긴다
  private reach(rig: Rig) {
    const { arm, jacobian, matrix, miss } = this;
    this.palmAt(rig, this.palm);
    miss.copy(this.goal).sub(this.palm);
    const rounds = miss.length() > 0.03 ? 2 : 1;
    for (let round = 0; round < rounds; round += 1) {
      for (let i = 0; i < 4; i += 1) {
        arm[i] += NUDGE;
        this.palmAt(rig, jacobian[i]).sub(this.palm).divideScalar(NUDGE);
        arm[i] -= NUDGE;
      }
      // (J·Jᵀ + 버팀)⁻¹·어긋남 을 풀어 Jᵀ 로 값 넷에 나눈다
      const [a, b, c, d] = jacobian,
        cell = (row: "x" | "y" | "z", column: "x" | "y" | "z") =>
          a[row] * a[column] + b[row] * b[column] + c[row] * c[column] + d[row] * d[column],
        xx = cell("x", "x") + DAMP,
        yy = cell("y", "y") + DAMP,
        zz = cell("z", "z") + DAMP,
        xy = cell("x", "y"),
        xz = cell("x", "z"),
        yz = cell("y", "z");
      matrix.set(xx, xy, xz, xy, yy, yz, xz, yz, zz).invert();
      this.solved.copy(miss).applyMatrix3(matrix);
      for (let i = 0; i < 4; i += 1) {
        const wanted = jacobian[i].dot(this.solved),
          step = THREE.MathUtils.clamp(wanted, -STRIDE, STRIDE);
        const moved = arm[i] + step;
        arm[i] = THREE.MathUtils.clamp(moved, ARM_MIN[i], ARM_MAX[i]);
      }
      this.palmAt(rig, this.palm);
      miss.copy(this.goal).sub(this.palm);
    }
    this.ease(this.off, REST, 0.2);
  }

  // 칼을 놓은 몸짓: 두 팔이 표의 값으로 간다
  private swing(act: HeroAct, dt: number) {
    const shake = this.time * 26,
      wave = Math.sin(shake) * 0.35 * this.flinch,
      beat = this.time * 14,
      pump = Math.sin(beat) * 0.22 * this.cheer,
      pull = ease(16, dt),
      isLaid = act === "flop",
      raised = isLaid ? LAID : YAY,
      mirrored = isLaid ? BELLY : YAY,
      right = act === "oops" ? SHOOK : raised,
      left = act === "oops" ? REST : mirrored;
    this.ease(this.arm, right, pull);
    this.ease(this.off, left, pull);
    this.arm[1] += (wave + pump) * pull;
    this.off[1] += pump * pull;
  }

  private ease(arm: Arm, toward: Arm, pull: number) {
    for (let i = 0; i < 4; i += 1) arm[i] += (toward[i] - arm[i]) * pull;
  }

  private applyArm(rig: Rig) {
    const { arm, off } = this,
      side = rig.leftDir,
      inward = rig.faceDir * rig.leftDir;
    const rightDown = -arm[1] * side,
      rightIn = -arm[2] * inward,
      leftDown = off[1] * side,
      leftIn = off[2] * inward;
    poseBone(rig, "RightArm", arm[0], rightDown, rightIn);
    poseBone(rig, "RightForeArm", arm[3], 0);
    poseBone(rig, "LeftArm", off[0], leftDown, leftIn);
    poseBone(rig, "LeftForeArm", off[3], 0);
  }

  // 지금 값으로 오른팔을 놓았을 때 손바닥의 자리(무대)를 out 에 담는다
  private palmAt(rig: Rig, out: THREE.Vector3): THREE.Vector3 {
    this.applyArm(rig);
    rig.B.RightArm?.updateWorldMatrix(false, true);
    return palmCenter(rig, this.palms.right, out).applyMatrix4(rig.av.matrixWorld);
  }

  private findSpots(rig: Rig) {
    this.root.updateMatrixWorld(true);
    palmCenter(rig, this.palms.right, this.palm).applyMatrix4(rig.av.matrixWorld);
    // 자루는 늘 손에 쥐여 있다: 칼끝에서 손바닥으로 뻗고, 모자라면 그만큼 늘어난다
    this.solved.copy(this.palm).sub(this.knife.position);
    const long = this.solved.length();
    this.knife.scale.x = long / KNIFE_LONG;
    this.solved.divideScalar(long || 1);
    this.knife.quaternion.setFromUnitVectors(AXIS_X, this.solved);
    rig.B.Head?.getWorldPosition(this.headSpot);
    this.crown.copy(this.headSpot);
    this.crown.y += this.crownAbove;
    this.headSpot.y += 0.5;
  }
}

/* ─── 내부 ─────────────────────────── */

// 다리: 무릎 꿇은 만큼(up 1 = 꿇음 · 0 = 쭉 뻗고 누움)
function poseKneel(rig: Rig, up: number) {
  const spread = (0.28 - up * 0.12) * rig.leftDir,
    thigh = 0.5 * up,
    knee = -2.25 * up,
    foot = 0.6 * up;
  poseBone(rig, "LeftUpLeg", thigh, spread);
  poseBone(rig, "RightUpLeg", thigh, -spread);
  poseBone(rig, "LeftLeg", knee, 0);
  poseBone(rig, "RightLeg", knee, 0);
  poseBone(rig, "LeftFoot", foot, 0);
  poseBone(rig, "RightFoot", foot, 0);
}

// 자루가 긴 장난감 커터 칼: 노란 자루에 은빛 날. 날 끝이 원점이고 자루는 +x 로 뻗는다
function buildKnife(): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const solid = new Solid(),
    grip = KNIFE_LONG - 0.05,
    middle = 0.05 + grip / 2;
  solid.box([grip, 0.03, 0.038], KNIFE, { at: [middle, 0, 0] }, 0.013);
  solid.box([0.07, 0.008, 0.026], BLADE, { at: [0.03, 0, 0] }, 0.003);
  solid.ball(0.022, KNIFE, { at: [KNIFE_LONG, 0, 0] });
  const shiny = toyMaterial(0.3),
    built = solid.mesh(shiny),
    mesh = new THREE.Mesh(built.geometry, shiny);
  mesh.castShadow = true;
  return mesh;
}
