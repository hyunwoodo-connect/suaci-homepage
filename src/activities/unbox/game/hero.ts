import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig, SkinPoint } from "@/lib/avatar/rig-body";
import { handSkinPoints, palmCenter } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { BOX_SIZE, TOP_Y } from "./field";
import { BLADE, CALM, HOT, KNIFE, SNORE, SNORE_INK, WARM } from "./palette";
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

/** 사람의 크기(배) — 팔을 뻗고 숙이면 상자 윗면의 어디에나 손이 닿는 크기 */
const SIZE = 0.9;
/** 칼의 길이(m): 날 끝에서 자루 끝까지 · 날 끝에서 쥔 손 한가운데까지 — 늘 이 길이다(늘어나지 않는다) */
export const KNIFE_LONG = 0.095;
const GRIP_AT = 0.062;
/** 칼은 날 끝만 테이프에 얹고 자루는 몸 쪽으로 이만큼 선다(rad, 40도) · 몸에서 보아 자루가 오른쪽으로 비끼는 각(rad) */
const KNIFE_TILT = 0.7,
  KNIFE_ASIDE = 0.3;
/** 누르면 날 끝이 테이프에 닿고, 떼면 이만큼 들린다(m) */
const TOUCH = 0.003,
  LIFTED = 0.03;
/** 쥔 손 안에서 자루가 놀 수 있는 폭(m) — 손이 조금 어긋나도 날 끝은 테이프 위에 있다 */
const SLACK = 0.02;
/** 크기 1 인 사람의 몸에서 본 자리(m): 편하게 칼을 쥔 손(오른쪽·앞) · 무릎이 상자에 닿지 않게 떨어져 앉는 거리 · 숙여서 더 닿는 거리 */
const HOLD_SIDE = -0.17,
  HOLD_AHEAD = 0.27,
  KNEES = 0.13,
  LEAN_REACH = 0.24;
/** 팔이 꼬였을 때 쥐는 자세로 돌아가 다시 푸는 시간(초) */
const SETTLE = 0.16;
/** 상자의 모서리에서 이만큼 안쪽까지만 옆으로 옮겨 앉는다(m) — 몸이 화면 밖으로 나가지 않는다 · 옮겨 앉는 빠르기 · 무릎걸음으로 들썩이는 높이(m) */
const PAST_EDGE = -0.09,
  NUDGE_MOST = 0.09,
  SHUFFLE = 24,
  SHUFFLE_HOP = 0.014;
/** 팔을 푸는 값의 차례: 앞으로 들기 · 내리기 · 안으로 돌리기 · 팔꿈치 */
type Arm = [number, number, number, number];
/** 값마다 갈 수 있는 끝 */
const ARM_MIN: Arm = [-0.6, -1.3, -1, 0.05],
  ARM_MAX: Arm = [2.3, 1.4, 1.6, 2.4];
/** 몸짓마다의 두 팔: 주먹 들고 좋아하기 · 앗 · 누워서 옆에 툭 내린 팔 · 누워서 배 위에 얹은 팔 · 왼손은 무릎에 */
// 팔을 어깨 위로 들지 않는다 — 소매가 날개처럼 늘어난다. 팔꿈치를 접어 주먹만 올린다
const YAY: Arm = [0.45, 0.5, 0.1, 1.9],
  SHOOK: Arm = [1.1, 0.25, 0.5, 1.7],
  LAID: Arm = [0.1, 0.25, 0, 0.2],
  BELLY: Arm = [0.5, 1.05, 0.85, 1.5],
  REST: Arm = [0.55, 0.85, 0.4, 1.1],
  HELD: Arm = [0.9, 0.5, 0.4, 1],
  BRACED: Arm = [-0.55, 1, 0.1, 0.5];
/** 누운 자리: 발끝(x·z, m) · 등이 바닥에 닿는 높이(m) · 비스듬히 눕는 각(rad) — 상자를 뜯던 자리(빈 러그)에 반듯이 눕는다 */
const LIE_X = 0,
  LIE_Z = 0.3,
  LIE_Y = 0.225,
  LIE_TURN = 0.06;
/** 잠든 표시("쿨…")가 뜨는 자리: 머리에서 옆·위로(m) · 크기(m) */
const SNORE_ASIDE = 0.3,
  SNORE_ABOVE = 0.34,
  SNORE_WIDE = 0.3;
/** 좋아할 때 들썩이는 높이(m) */
const CHEER_HOP = 0.09;
/** 좋아할 때 고개를 돌리는 각(rad) */
const GLANCE = 0.5;
/** 팔을 풀 때: 값을 흔들어 보는 폭 · 한 번에 가는 가장 큰 걸음 · 버팀(값이 튀지 않게) */
const NUDGE = 0.03,
  STRIDE = 0.3,
  DAMP = 0.0016;
/** 좋아할 때·손을 털 때는 칼을 거꾸로(날이 위로) 쥔다 — 날 끝에서 자루 쪽이 이쪽(몸에서 보아 아래·조금 뒤)이다.
 * 그러면 칼의 어느 데도 쥔 주먹보다 낮지 않다 */
const RAISED = new THREE.Vector3(0.2, -0.92, -0.3).normalize();
/** 숙일 때 허리가 굽는 각(rad) · 그만큼 고개는 들어 얼굴이 보이게 */
const LEAN_BEND = 0.95,
  LEAN_CHIN = 0.45;
const AXIS_Y = new THREE.Vector3(0, 1, 0);

/** 시험 창구에 내보내는 칼과 손의 모습 */
export interface HeroProbe {
  /** 칼의 길이(m) · 칼에서 가장 낮은 데의 높이에서 상자 윗면을 뺀 값(m, 상자 위에 있을 때만 — 아니면 null) */
  knifeLong: number;
  knifeLow: number | null;
  /** 손바닥이 자루의 쥘 데에서 떨어진 거리(m) · 날 끝이 테이프의 자리에서 떨어진 거리(m) */
  handGap: number;
  tipOff: number;
  isKnifeShown: boolean;
  /** 숙인 만큼(0..1) · 앉은 자리(x·z, m) */
  lean: number;
  seat: { x: number; z: number };
}

/** 내 아바타와 칼 */
export class Hero {
  readonly root = new THREE.Group();
  /** 머리 위(말풍선이 오는 자리) · 머리 장식까지 친 꼭대기 */
  readonly headSpot = new THREE.Vector3(0, 1.3, -0.5);
  readonly crown = new THREE.Vector3(0, 1.3, -0.5);
  /** 허리를 펴고 좋아할 때(가장 높을 때)의 꼭대기 — 카메라는 이것이 위 판에 가리지 않게 물러난다 */
  readonly tallest = new THREE.Vector3(0, 1.3, -0.5);
  /** 머리뼈에서 꼭대기까지(m) */
  private crownAbove = 0.3;
  private readonly calm = new THREE.Color(CALM);
  private readonly warm = new THREE.Color(WARM);
  private readonly hot = new THREE.Color(HOT);
  private glance = 0;
  private readonly knife: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  /** 눈을 감지 못하니 잠든 것은 머리 위의 "쿨…"로 말한다 */
  private readonly snore = buildSnore();
  private readonly grip: SkinPoint[];
  private readonly arm: Arm = [...HELD];
  private readonly off: Arm = [...REST];
  private readonly brace: Arm = [...REST];
  private readonly palm = new THREE.Vector3();
  /** 테이프 위의 날 끝 자리 · 자루가 서는 쪽 · 손이 쥘 데 */
  private readonly onTape = new THREE.Vector3();
  private readonly slant = new THREE.Vector3();
  private readonly goal = new THREE.Vector3();
  /** 지금 그려진 칼: 날 끝 · 자루가 뻗는 쪽 */
  private readonly tip = new THREE.Vector3();
  private readonly along = new THREE.Vector3(1, 0, 0);
  private readonly side = new THREE.Vector3();
  private readonly over = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();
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
  private topAbove = 0.3;
  /** 무릎 꿇고 허리를 편 채의 머리뼈 높이(크기 1, 발바닥에서) */
  private headUp = 0.9;
  /** 앉은 자리(x·z) · 가려는 자리 · 옮겨 앉는 중인 만큼(0..1) */
  private readonly seat = new THREE.Vector2();
  private readonly want = new THREE.Vector2();
  /** 손이 덜 닿은 만큼 앉을 자리를 더 옮긴 폭 */
  private readonly nudge = new THREE.Vector2();
  private pace = 0;
  private settle = 0;
  private stuck = 0;
  /** 칼로 긋는 자세인 만큼(0..1) — 아니면 칼은 손에 쥔 채 선다 */
  private grasp = 1;
  /** 상자 윗면(테이프)의 높이 */
  private lid = TOP_Y;
  private tipOff = 0;
  private handGap = 0;
  private lean = 0;
  private flop = 0;
  private cheer = 0;
  private flinch = 0;
  private time = 0;

  constructor(private readonly actor: Actor) {
    const { rig } = actor;
    this.grip = rig ? handSkinPoints(rig, -rig.leftDir) : [];
    this.knife = buildKnife();
    this.root.add(actor.root, this.knife, this.snore);
    actor.root.scale.setScalar(SIZE);
    this.root.updateMatrixWorld(true);
    actor.root.rotation.order = "YXZ";
    if (rig) this.topAbove = this.measureCrown(rig) / SIZE;
    if (rig) this.lowest = this.measureLowest(rig) / SIZE;
    this.crownAbove = this.topAbove * SIZE;
    const seatZ = -(BOX_SIZE / 2 + KNEES * SIZE),
      top = this.kneel + this.headUp * SIZE + this.crownAbove + CHEER_HOP;
    this.tallest.set(0, top, seatZ);
    this.reset();
  }

  /** 처음 자리·자세로(새 판) */
  reset() {
    const edge = -(BOX_SIZE / 2 + KNEES * SIZE);
    this.seat.set(0.1, edge);
    this.nudge.set(0, 0);
    this.lean = 0;
    this.flop = 0;
    this.cheer = 0;
    this.flinch = 0;
    this.pace = 0;
    this.grasp = 1;
    this.glance = 0;
    for (let i = 0; i < 4; i += 1) this.arm[i] = HELD[i];
    for (let i = 0; i < 4; i += 1) this.off[i] = REST[i];
  }

  // 바닥에 무릎이 닿게 몸을 내릴 높이
  private get kneel(): number {
    return 0.05 - this.lowest * SIZE;
  }

  /** 칼과 손의 지금 모습(시험 창구) */
  probe(): HeroProbe {
    const { knife, tip } = this,
      half = BOX_SIZE / 2 + 0.01,
      isOver = Math.abs(tip.x) < half && Math.abs(tip.z) < half,
      box = knife.geometry.boundingBox ?? new THREE.Box3();
    knife.updateMatrixWorld(true);
    let low = Infinity;
    for (const x of [box.min.x, box.max.x])
      for (const y of [box.min.y, box.max.y])
        for (const z of [box.min.z, box.max.z]) {
          this.solved.set(x, y, z).applyMatrix4(knife.matrixWorld);
          low = Math.min(low, this.solved.y);
        }
    this.solved.set(KNIFE_LONG, 0, 0).applyMatrix4(knife.matrixWorld);
    this.over.set(0, 0, 0).applyMatrix4(knife.matrixWorld);
    return {
      knifeLong: this.solved.distanceTo(this.over),
      knifeLow: isOver ? low - this.lid : null,
      handGap: this.handGap,
      tipOff: this.tipOff,
      isKnifeShown: knife.visible,
      lean: this.lean,
      seat: { x: this.seat.x, z: this.seat.y },
    };
  }

  /** 한 프레임 */
  update(frame: HeroFrame) {
    const { dt, act } = frame;
    this.time += dt;
    this.glance += (frame.look - this.glance) * ease(10, dt);
    const isFlop = act === "flop",
      isCheer = act === "cheer",
      isCut = act === "cut";
    this.flop += (Number(isFlop) - this.flop) * ease(5, dt);
    this.cheer += (Number(isCheer) - this.cheer) * ease(12, dt);
    this.flinch += (Number(act === "oops") - this.flinch) * ease(14, dt);
    this.grasp += (Number(isCut) - this.grasp) * ease(14, dt);
    this.aim(frame);
    this.knife.visible = !isFlop;
    const { rig } = this.actor;
    if (!rig) {
      this.tip.copy(this.onTape);
      this.along.copy(this.slant);
      this.setKnife();
      return;
    }
    this.actor.hideBoard();
    // 손에 든 것(가방 등)은 내려놓는다 — 오른손은 칼의 것이다
    const bag = rig.worn.hand;
    if (bag) bag.visible = false;
    this.tint(frame.heat);
    this.sit(isCut, dt);
    this.body(rig);
    this.root.updateMatrixWorld(true);
    this.settle = isCut ? this.settle - dt : 0;
    const quick = ease(22, dt);
    if (!isCut) this.swing(act, dt);
    else if (this.settle > 0) this.ease(this.arm, HELD, quick);
    else this.reach(rig);
    this.applyArm(rig);
    this.findSpots(rig, isCut);
  }

  /** 치운다 */
  dispose() {
    this.root.removeFromParent();
    this.knife.geometry.dispose();
    this.knife.material.dispose();
    this.snore.material.map?.dispose();
    this.snore.material.dispose();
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
    this.headUp = (rig.B.Head?.getWorldPosition(this.palm).y ?? 0.9) / SIZE;
    let lowest = Infinity;
    for (const name of ["LeftLeg", "RightLeg", "LeftFoot", "RightFoot"]) {
      const bone = rig.B[name];
      if (!bone) continue;
      const { y } = bone.getWorldPosition(this.palm);
      lowest = Math.min(lowest, y);
    }
    return Number.isFinite(lowest) ? lowest : 0.45;
  }

  // 칼이 갈 데: 날 끝은 테이프 위에(누르면 닿고 떼면 살짝 들린다), 자루는 몸 쪽으로 비스듬히 선다. 손은 날 끝에서 자루를 따라 GRIP_AT 인 데를 쥔다
  private aim({ knife, isDown, tension }: HeroFrame) {
    const lifted = isDown ? TOUCH : LIFTED,
      phase = this.time * 55,
      tremble = REDUCED_MOTION ? 0 : Math.sin(phase) * 0.003 * tension,
      flat = Math.cos(KNIFE_TILT),
      x = -Math.sin(KNIFE_ASIDE) * flat,
      y = Math.sin(KNIFE_TILT),
      z = -Math.cos(KNIFE_ASIDE) * flat;
    this.lid = knife.y;
    const tipX = knife.x + tremble,
      tipY = knife.y + lifted;
    this.onTape.set(tipX, tipY, knife.z);
    this.slant.set(x, y, z);
    this.goal.copy(this.onTape).addScaledVector(this.slant, GRIP_AT);
  }

  // 칼은 늘어나지 않는다 — 손이 닿게 몸이 간다: 상자 가장자리를 따라 무릎걸음으로 옮겨 앉고, 그래도 먼 데는 상자 위로 몸을 숙인다
  private sit(isCut: boolean, dt: number) {
    const { seat, want, goal } = this;
    if (!isCut) {
      this.lean *= 1 - ease(6, dt);
      this.pace *= 1 - ease(10, dt);
      return;
    }
    const toX = goal.x - HOLD_SIDE * SIZE,
      toZ = goal.z - HOLD_AHEAD * SIZE;
    want.set(toX, toZ);
    // 상자 쪽으로는 무릎이 닿는 데까지만 다가앉는다. 모자라는 만큼은 숙인다
    const edge = BOX_SIZE / 2 + KNEES * SIZE,
      past = BOX_SIZE / 2 + PAST_EDGE,
      away = -want.y,
      short = (edge - away) / (LEAN_REACH * SIZE),
      bowed = THREE.MathUtils.clamp(short, 0, 1),
      kept = Math.max(away, edge),
      slid = THREE.MathUtils.clamp(want.x, -past, past);
    want.set(slid, -kept);
    this.nudge.multiplyScalar(0.985);
    want.add(this.nudge);
    const far = want.distanceTo(seat),
      speed = far * SHUFFLE,
      rate = speed / 0.5,
      busy = THREE.MathUtils.clamp(rate, 0, 1),
      pull = ease(SHUFFLE, dt);
    this.lean += (bowed - this.lean) * ease(24, dt);
    this.pace += (busy - this.pace) * ease(10, dt);
    seat.lerp(want, pull);
  }

  // 몸통과 다리: 무릎 꿇고, 칼 쪽으로 숙이고, 숨 쉰다. 옮겨 앉는 동안은 무릎걸음으로 들썩인다
  private body(rig: Rig) {
    const { time, lean, flop, cheer, flinch, seat } = this,
      { root, tilt } = this.actor,
      inhale = time * 2.1,
      breath = Math.sin(inhale) * 0.02,
      beat = time * 11,
      bounce = Math.sin(beat),
      step = time * 19,
      trot = REDUCED_MOTION ? 0 : this.pace,
      waddle = Math.sin(step) * 0.05 * trot,
      sway = waddle / 0.05,
      hop = Math.abs(bounce) * CHEER_HOP * cheer + Math.abs(sway) * SHUFFLE_HOP,
      shiver = time * 40,
      // 벌렁: 뒤로 넘어가 등을 대고 눕는다(천천히 넘어가다 툭)
      lie = flop * flop * (3 - 2 * flop),
      up = 1 - lie,
      kneeling = this.kneel + hop;
    root.position.x = seat.x + (LIE_X - seat.x) * lie;
    root.position.y = kneeling + (LIE_Y - kneeling) * lie;
    root.position.z = seat.y + (LIE_Z - seat.y) * lie;
    root.rotation.x = (-Math.PI / 2) * lie;
    root.rotation.y = LIE_TURN * lie;
    tilt.rotation.z = Math.sin(shiver) * 0.03 * flinch + waddle;
    // 좋아할 때 고개를 젖히지 않는다 — 얼굴은 내내 우리 쪽을 본다
    const bend = lean * LEAN_BEND - cheer * 0.06 - flinch * 0.2,
      chin = (0.3 + lean * LEAN_CHIN + flinch * 0.2) * up,
      spine = breath - bend * up,
      turn = this.glance * GLANCE * cheer * rig.leftDir;
    poseBone(rig, "Hips", 0, 0);
    poseBone(rig, "Spine01", spine, 0);
    poseBone(rig, "neck", 0, 0);
    poseBone(rig, "Head", chin, 0, -turn);
    poseKneel(rig, up);
  }

  // 오른팔을 칼에 맞춘다: 값 넷을 조금씩 흔들어 손바닥이 어디로 가는지 보고, 칼 쪽으로 한 걸음 옮긴다
  private reach(rig: Rig) {
    const { arm, jacobian, matrix, miss } = this;
    this.palmAt(rig, this.palm);
    miss.copy(this.goal).sub(this.palm);
    const rounds = miss.length() > 0.008 ? 4 : 2;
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
    // 쉬는 손(왼손)은 무릎 위에 — 숙일수록 뒤로 빼서 상자 위로 넘어가지 않는다
    const { brace } = this;
    for (let i = 0; i < 4; i += 1) brace[i] = REST[i] + (BRACED[i] - REST[i]) * this.lean;
    this.ease(this.off, brace, 0.2);
    // 팔이 꼬여 한참 못 닿으면 쥐는 자세에서 다시 푼다
    this.stuck = miss.length() > 0.1 ? this.stuck + 1 : 0;
    if (this.stuck > 24) this.settle = SETTLE;
    // 그래도 남은 어긋남은 앉을 자리를 그만큼 옮겨서 없앤다(한 프레임에 3cm 까지)
    miss.y = 0;
    miss.clampLength(0, 0.03);
    this.nudge.x += miss.x;
    this.nudge.y += miss.z;
    this.nudge.clampLength(0, NUDGE_MOST);
  }

  // 칼을 놓은 몸짓: 두 팔이 표의 값으로 간다
  private swing(act: HeroAct, dt: number) {
    const shake = this.time * 26,
      wave = Math.sin(shake) * 0.35 * this.flinch,
      beat = this.time * 14,
      pump = Math.sin(beat) * 0.12 * this.cheer,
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
    return palmCenter(rig, this.grip, out).applyMatrix4(rig.av.matrixWorld);
  }

  // 칼은 늘 손에 쥐여 있다: 손바닥에서 자루를 따라 날 끝이 놓인다. 긋는 동안에는 날 끝을 테이프의 자리에 맞춘다 —
  // 손이 조금 어긋난 만큼(SLACK 까지)은 손 안에서 자루가 논다. 더 어긋나면 칼은 손을 따라간다(손에서 떨어지지 않는다)
  private findSpots(rig: Rig, isCut: boolean) {
    const { tip, along, palm, onTape, miss } = this;
    this.root.updateMatrixWorld(true);
    palmCenter(rig, this.grip, palm).applyMatrix4(rig.av.matrixWorld);
    along.copy(RAISED).applyAxisAngle(AXIS_Y, this.actor.root.rotation.y);
    along.lerp(this.slant, this.grasp).normalize();
    tip.copy(palm).addScaledVector(along, -GRIP_AT);
    miss.copy(onTape).sub(tip).clampLength(0, SLACK).multiplyScalar(this.grasp);
    tip.add(miss);
    // 상자 위에서는 어느 때에도 칼이 윗면 아래로 내려가지 않는다(칼에서 가장 낮은 데는 날 끝이거나 자루 끝이다)
    const half = BOX_SIZE / 2 + 0.02,
      isOver = Math.abs(tip.x) < half && Math.abs(tip.z) < half,
      floor = this.lid + 0.001;
    const end = tip.y + along.y * KNIFE_LONG,
      low = Math.min(tip.y, end);
    if (isOver && low < floor) tip.y += floor - low;
    this.tipOff = isCut ? tip.distanceTo(onTape) : 0;
    this.handGap = miss.copy(tip).addScaledVector(along, GRIP_AT).distanceTo(palm);
    this.setKnife();
    rig.B.Head?.getWorldPosition(this.headSpot);
    this.crown.copy(this.headSpot);
    this.crown.y += this.crownAbove;
    this.doze();
    this.headSpot.y += 0.5;
  }

  // 다 눕고 나면 머리 곁에 "쿨…"이 떠서 숨결에 맞춰 오르내린다
  private doze() {
    const { snore, headSpot } = this,
      late = this.flop * 6 - 5,
      shown = THREE.MathUtils.clamp(late, 0, 1),
      puff = this.time * 1.6,
      drift = REDUCED_MOTION ? 0 : Math.sin(puff) * 0.03,
      wide = SNORE_WIDE * (0.7 + shown * 0.3),
      x = headSpot.x + SNORE_ASIDE,
      y = headSpot.y + SNORE_ABOVE + drift,
      high = wide / 2;
    snore.visible = shown > 0.01;
    snore.material.opacity = shown;
    snore.position.set(x, y, headSpot.z);
    snore.scale.set(wide, high, 1);
  }

  // 칼을 날 끝(tip)에 놓고 자루를 along 쪽으로 세운다. 날은 세로로 선다(옆으로 눕지 않는다)
  private setKnife() {
    const { along, side, over, basis } = this;
    side.crossVectors(along, AXIS_Y);
    if (side.lengthSq() < 1e-6) side.set(0, 0, 1);
    side.normalize();
    over.crossVectors(side, along);
    basis.makeBasis(along, over, side);
    this.knife.position.copy(this.tip);
    this.knife.quaternion.setFromRotationMatrix(basis);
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

// 작은 장난감 커터 칼: 노란 자루에 은빛 날. 날 끝의 아래 모서리가 원점이고 자루는 +x 로 뻗는다 —
// 비스듬히 세우면 원점(날 끝)이 칼에서 가장 낮은 데가 된다
function buildKnife(): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const solid = new Solid(),
    blade = 0.042,
    grip = KNIFE_LONG - blade + 0.008,
    middle = KNIFE_LONG - grip / 2,
    half = blade / 2;
  solid.box([blade, 0.018, 0.004], BLADE, { at: [half, 0.009, 0] }, 0.001);
  solid.box([grip, 0.028, 0.02], KNIFE, { at: [middle, 0.013, 0] }, 0.008);
  const shiny = toyMaterial(0.3),
    built = solid.mesh(shiny),
    mesh = new THREE.Mesh(built.geometry, shiny);
  mesh.geometry.computeBoundingBox();
  mesh.castShadow = true;
  return mesh;
}

// 잠든 표시: 라임 바탕에 짙은 초록 글씨의 작은 딱지(늘 화면을 본다)
function buildSnore(): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const pen = canvas.getContext("2d");
  if (pen) {
    pen.fillStyle = SNORE;
    pen.beginPath();
    pen.roundRect(8, 16, 240, 96, 48);
    pen.fill();
    pen.fillStyle = SNORE_INK;
    pen.font = "700 58px sans-serif";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText("쿨… z", 128, 66);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map, transparent: true, depthTest: false }),
    sprite = new THREE.Sprite(material);
  sprite.visible = false;
  sprite.renderOrder = 5;
  return sprite;
}
