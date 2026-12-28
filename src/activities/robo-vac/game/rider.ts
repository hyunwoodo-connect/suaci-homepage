import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig } from "@/lib/avatar/rig-body";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";

import { wrapAngle } from "./fit";
import { BLANKET } from "./palette";
import type { Lump } from "./solid";
import { Solid, toyMaterial } from "./solid";

// 청소기에 올라탄 내 아바타: 범퍼카처럼 책상다리로 앉아 방을 돈다. 밀면 그쪽으로 몸이 쏠리고, 박으면 앞으로 고꾸라질 듯 휘청이고,
// 먼지를 먹으면 팔을 번쩍 들고, 터보에는 몸이 뒤로 젖혀진다. 판이 깔리면 소파에서 폴짝 뛰어 올라타고, 다 치우면 소파로 뛰어 돌아가 눕는다.
// 몸을 통째로 움직일 때(눕기·뛰기·쏠림)는 뼈가 아니라 뿌리와 기울기 자리를 돌린다 — 머리카락·안경은 머리뼈에 끼워져 있어 같이 간다

/** nap: 소파에 누워 있다 · on: 청소기로 뛰는 중 · ride: 타고 있다 · off: 소파로 뛰는 중 */
type Mode = "nap" | "on" | "ride" | "off";

/** 한쪽 팔: 내림(음수면 든다)·뒤로 젖힘(음수면 앞으로)·팔꿈치를 위로 접음·앞으로 접음 */
interface Arm {
  down: number;
  back: number;
  bend: number;
  fold: number;
}

/** 이번 프레임 */
export interface RiderFrame {
  dt: number;
  /** 청소기 등의 자리(세계)와 청소기가 보는 쪽 */
  seat: THREE.Vector3;
  yaw: number;
  isTurbo: boolean;
}

/** 탄 몸의 크기 — 청소기보다 사람이 크게 읽힌다 */
export const BODY_SCALE = 2;
/** 뛰는 데 걸리는 시간(초)과 솟는 높이 */
const LEAP_SECONDS = 0.7,
  LEAP_TALL = 3.2;
/** 앉았을 때 몸 가운데의 높이(엉덩이가 청소기 등에 닿는다) */
const SIT_LIFT = 0.33;
/** 책상다리: 허벅지를 앞으로 든 각·바깥으로 돌린 각·옆으로 벌린 각, 무릎을 접은 각 */
const FLEX = 1.35,
  ROLL = 1.5,
  OUT = 0.75,
  KNEE = 2.35;
/** 한쪽 다리를 이만큼 덜 접는다 — 두 정강이가 앞뒤로 엇갈린다 */
const STAGGER = 0.12;
/** 앉아서는 고개를 조금 든다 — 위에서 내려다보는 화면에 얼굴이 보인다 */
const HEAD_UP = 0.24;
/** 쏠림이 되돌아오는 세기와 잦아드는 정도 */
const STIFF = 130,
  DAMP = 9;
/** 밀었을 때·박았을 때 몸이 쏠리는 세기 */
const STEER_KICK = 4,
  BONK_KICK = 11;
/** 몸짓이 이어지는 시간(초): 먹고 팔 들기·좋아하기·휘청 */
const MUNCH_SECONDS = 0.34,
  CHEER_SECONDS = 0.9,
  OUCH_SECONDS = 0.55;
/** 누운 몸이 화면 쪽으로 돌아누운 각 — 얼굴이 비스듬히 위에서 보는 화면을 향한다 */
const LYING_ROLL = 0.95;

const ARM_REST: Arm = { down: 0.95, back: -0.35, bend: 0.1, fold: 0.6 };
const ARM_UP: Arm = { down: -1.1, back: 0, bend: 0.4, fold: 0 };
const ARM_FLUNG: Arm = { down: 0.2, back: -1.1, bend: 0, fold: 0.1 };
const ARM_BLOWN: Arm = { down: -0.7, back: 0.45, bend: 0.25, fold: 0 };
const ARM_ASLEEP: Arm = { down: 0.85, back: -0.2, bend: 0.2, fold: 0.5 };

const AX = new THREE.Vector3(1, 0, 0),
  AY = new THREE.Vector3(0, 1, 0),
  AZ = new THREE.Vector3(0, 0, 1),
  TURN = new THREE.Quaternion(),
  PART = new THREE.Quaternion(),
  RIDING = new THREE.Quaternion(),
  LYING = lyingTurn();

/** 청소기에 탄 사람 */
export class Rider {
  /** 장면에 넣는다(세계의 자리로 움직인다) */
  readonly root = new THREE.Group();
  /** 누우면 덮이는 이불 — 장면에 따로 넣는다 */
  readonly cover: Lump;
  private mode: Mode = "nap";
  private leap = 1;
  private readonly from = new THREE.Vector3();
  private readonly fromTurn = new THREE.Quaternion();
  /** 누웠을 때 발이 놓이는 자리(세계) */
  private readonly bed = new THREE.Vector3();
  private yaw = 0;
  /** 옆으로(왼쪽이 +)·앞으로(+) 쏠린 정도와 그 빠르기 */
  private readonly sway = { x: 0, v: 0 };
  private readonly pitch = { x: 0, v: 0 };
  private readonly arms: [Arm, Arm] = [{ ...ARM_ASLEEP }, { ...ARM_ASLEEP }];
  private thrill = 0;
  private time = 0;
  private munchFor = 0;
  private cheerFor = 0;
  private ouchFor = 0;
  /** 이번에 드는 팔(0 오른팔 · 1 왼팔) — 먹을 때마다 번갈아 든다 */
  private raised = 0;
  /** 누워서 이불을 덮은 정도(0..1) */
  private tucked = 0;

  constructor(private readonly actor: Actor) {
    actor.root.scale.setScalar(BODY_SCALE);
    const cover = new Solid();
    cover.box([1.9, 0.24, 1.7], BLANKET, { at: [0, 0, 0] }, 0.11);
    const wool = toyMaterial(0.9);
    this.cover = cover.mesh(wool);
    this.cover.visible = false;
    this.root.add(actor.root);
  }

  /** 누울 자리: 발이 놓이는 곳(세계). 머리는 화면 왼쪽으로 간다 */
  setBed(feet: THREE.Vector3) {
    this.bed.copy(feet);
    if (this.mode === "nap") this.root.position.copy(feet);
  }

  /** 누워 잠든 정도(0..1) */
  get nap(): number {
    return this.tucked;
  }

  /** 청소기로 뛰어 올라탄다 */
  mount() {
    this.jump("on");
  }

  /** 소파로 뛰어 돌아가 눕는다 */
  dismount() {
    if (this.mode === "ride" || this.mode === "on") this.jump("off");
  }

  /** 세계의 angle 쪽(청소기의 yaw 와 같은 잣대)으로 밀었다 → 그쪽으로 몸이 쏠린다 */
  steer(angle: number) {
    const gap = angle - this.yaw,
      rel = wrapAngle(gap);
    this.sway.v += Math.sin(rel) * STEER_KICK;
    this.pitch.v += Math.cos(rel) * 1.6;
  }

  /** 박았다: 앞으로 쏠리며 휘청인다 */
  ouch() {
    this.pitch.v += BONK_KICK;
    const wobble = this.time * 31;
    this.sway.v += Math.sin(wobble) * 3;
    this.ouchFor = OUCH_SECONDS;
  }

  /** 먼지 하나를 먹었다: 한 팔을 번쩍 든다 */
  munch() {
    this.raised = 1 - this.raised;
    this.munchFor = MUNCH_SECONDS;
    this.pitch.v -= 1.4;
  }

  /** 좋아한다: 두 팔을 든다 */
  cheer() {
    this.cheerFor = CHEER_SECONDS;
  }

  /** 한 프레임 */
  update({ dt, seat, yaw, isTurbo }: RiderFrame) {
    this.time += dt;
    this.munchFor -= dt;
    this.cheerFor -= dt;
    this.ouchFor -= dt;
    this.thrill += (Number(isTurbo) - this.thrill) * ease(4, dt);
    this.fly(dt);
    const gap = yaw - this.yaw,
      turn = wrapAngle(gap);
    this.yaw += turn * ease(12, dt);
    // 꺾는 동안은 꺾는 쪽으로, 터보에는 뒤로 쏠린다
    const isRiding = this.mode === "ride",
      turning = turn * 0.45,
      lean = isRiding ? THREE.MathUtils.clamp(turning, -0.3, 0.3) : 0,
      back = isRiding ? 0.04 - this.thrill * 0.2 : 0;
    spring(this.sway, lean, dt);
    spring(this.pitch, back, dt);
    const seated = this.place(seat);
    this.tuck(dt);
    const { rig } = this.actor;
    if (!rig) return;
    this.actor.hideBoard();
    const { hand } = rig.worn;
    if (hand) hand.visible = false;
    this.bend(dt);
    this.pose(rig, seated);
  }

  /** 치운다 */
  dispose() {
    this.cover.geometry.dispose();
    this.cover.material.dispose();
    this.cover.removeFromParent();
    this.root.removeFromParent();
    this.actor.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private jump(mode: "on" | "off") {
    this.from.copy(this.root.position);
    this.fromTurn.copy(this.root.quaternion);
    this.mode = mode;
    this.leap = 0;
  }

  // 뛰는 중이면 나아가고, 닿으면 앉거나 눕는다
  private fly(dt: number) {
    if (this.mode !== "on" && this.mode !== "off") return;
    const stepped = this.leap + dt / LEAP_SECONDS;
    this.leap = Math.min(1, stepped);
    if (this.leap < 1) return;
    const hasLanded = this.mode === "on";
    this.mode = hasLanded ? "ride" : "nap";
    // 내려앉는 순간 몸이 한 번 눌린다
    if (hasLanded) this.pitch.v += 5;
  }

  // 몸의 자리와 방향을 놓는다. 돌려주는 것: 앉은 정도(0..1)
  private place(seat: THREE.Vector3): number {
    const { root, mode } = this;
    RIDING.setFromAxisAngle(AY, this.yaw);
    if (mode === "ride") {
      root.position.copy(seat);
      root.quaternion.copy(RIDING);
      return 1;
    }
    if (mode === "nap") {
      root.position.copy(this.bed);
      root.quaternion.copy(LYING);
      return 0;
    }
    const isBoarding = mode === "on",
      goal = isBoarding ? seat : this.bed,
      goalTurn = isBoarding ? RIDING : LYING,
      t = this.leap * this.leap * (3 - 2 * this.leap),
      swing = this.leap * Math.PI;
    root.position.lerpVectors(this.from, goal, t);
    root.position.y += Math.sin(swing) * LEAP_TALL;
    root.quaternion.slerpQuaternions(this.fromTurn, goalTurn, t);
    return isBoarding ? t : 1 - t;
  }

  // 누우면 이불이 발끝에서부터 덮인다
  private tuck(dt: number) {
    const isLying = this.mode === "nap";
    this.tucked += (Number(isLying) - this.tucked) * ease(5, dt);
    const shown = Math.max(0.01, this.tucked),
      { cover, bed } = this,
      x = bed.x + 0.1 - shown * 0.95,
      y = bed.y + 0.22,
      z = bed.z + 0.3;
    cover.visible = this.tucked > 0.05;
    cover.scale.set(shown, 1, 1);
    cover.position.set(x, y, z);
    cover.rotation.x = 0.62;
  }

  // 팔이 이번 몸짓으로 따라간다
  private bend(dt: number) {
    const wanted = this.armsWanted(),
      rate = ease(18, dt);
    this.arms.forEach((arm, k) => {
      const want = wanted[k];
      arm.down += (want.down - arm.down) * rate;
      arm.back += (want.back - arm.back) * rate;
      arm.bend += (want.bend - arm.bend) * rate;
      arm.fold += (want.fold - arm.fold) * rate;
    });
  }

  private armsWanted(): readonly [Arm, Arm] {
    if (this.mode === "nap") return [ARM_ASLEEP, ARM_ASLEEP];
    if (this.mode !== "ride" || this.cheerFor > 0) return [ARM_UP, ARM_UP];
    if (this.ouchFor > 0) return [ARM_FLUNG, ARM_FLUNG];
    const rest = this.thrill > 0.5 ? ARM_BLOWN : ARM_REST;
    if (this.munchFor <= 0) return [rest, rest];
    return this.raised === 0 ? [ARM_UP, rest] : [rest, ARM_UP];
  }

  private pose(rig: Rig, seated: number) {
    const { faceDir, leftDir } = rig,
      { tilt } = this.actor,
      side = faceDir * leftDir,
      beat = this.time * 11,
      rattle = Math.sin(beat),
      breathPhase = this.time * 2.1,
      breath = Math.sin(breathPhase) * 0.025,
      hop = Math.abs(rattle) * 0.03 * this.thrill * seated,
      height = BODY_CENTER + (SIT_LIFT - BODY_CENTER) * seated + hop,
      forward = this.pitch.x * 0.6 * seated,
      aside = -this.sway.x * 0.7 * seated;
    tilt.position.set(0, height, 0);
    tilt.rotation.set(forward, 0, aside);
    poseBone(rig, "Hips", 0, 0);
    const spine = breath - this.pitch.x * 0.5 * seated;
    poseBone(rig, "Spine01", spine, 0);
    poseBone(rig, "neck", 0, 0);
    // 고개는 쏠리는 쪽을 보고, 터보에는 뒤로 젖혀진다
    const nod = (HEAD_UP + this.thrill * 0.2 - this.pitch.x * 0.4) * seated,
      look = -this.sway.x * 0.7 * seated * side;
    poseBone(rig, "Head", nod, 0, look);
    this.fold(rig, "Left", side, seated);
    this.fold(rig, "Right", -side, seated);
    const [right, left] = this.arms,
      rightDown = -right.down * leftDir,
      rightBack = right.back * side,
      rightBend = right.bend * leftDir,
      rightFold = -right.fold * side,
      leftDown = left.down * leftDir,
      leftBack = -left.back * side,
      leftBend = -left.bend * leftDir,
      leftFold = left.fold * side;
    poseBone(rig, "RightArm", 0, rightDown, rightBack);
    poseBone(rig, "RightForeArm", 0, rightBend, rightFold);
    poseBone(rig, "LeftArm", 0, leftDown, leftBack);
    poseBone(rig, "LeftForeArm", 0, leftBend, leftFold);
    followHand(rig);
  }

  // 한쪽 다리를 책상다리로 접는다: 허벅지를 바깥으로 돌려(무릎이 옆을 본다) 앞으로 들고 옆으로 벌린 뒤 무릎을 접는다.
  // 한쪽 다리를 조금 덜 접어 두 정강이가 앞뒤로 엇갈린다. hand: 이 다리가 도는 쪽(왼다리 +side)
  private fold(rig: Rig, name: "Left" | "Right", hand: number, seated: number) {
    const stagger = name === "Left" ? STAGGER : -STAGGER,
      flex = (FLEX + stagger) * seated * rig.faceDir,
      roll = -hand * ROLL * seated,
      out = -hand * OUT * seated,
      knee = -(KNEE - stagger) * seated;
    TURN.setFromAxisAngle(AY, out);
    PART.setFromAxisAngle(AZ, flex);
    TURN.multiply(PART);
    PART.setFromAxisAngle(AY, roll);
    TURN.multiply(PART);
    turnBone(rig, `${name}UpLeg`, TURN);
    poseBone(rig, `${name}Leg`, knee, 0);
    const toe = 0.5 * seated;
    poseBone(rig, `${name}Foot`, toe, 0);
  }
}

// 뼈 하나를 모델 기준의 돌림 turn 으로 놓는다(공용 poseBone 과 같은 셈 — 돌리는 차례만 직접 정한다)
function turnBone(rig: Rig, name: string, turn: THREE.Quaternion) {
  const bone = rig.B[name],
    rest = rig.R0[name];
  if (!bone) return;
  PART.copy(rest.wi).multiply(turn).multiply(rest.w);
  bone.quaternion.copy(rest.q).multiply(PART);
}

// 용수철 한 걸음: at 이 goal 로 출렁이며 돌아간다(프레임이 길어도 터지지 않게 잘게 나눠 센다)
function spring(at: { x: number; v: number }, goal: number, dt: number) {
  const fine = dt * 120,
    steps = Math.ceil(fine),
    count = Math.max(1, steps),
    h = dt / count;
  for (let k = 0; k < count; k += 1) {
    at.v += ((goal - at.x) * STIFF - at.v * DAMP) * h;
    at.x += at.v * h;
  }
}

// 누운 몸의 방향: 머리가 화면 왼쪽으로 가게 눕히고, 얼굴이 화면을 향하게 돌아눕힌다
function lyingTurn(): THREE.Quaternion {
  const quarter = Math.PI / 2,
    roll = new THREE.Quaternion().setFromAxisAngle(AX, -LYING_ROLL),
    down = new THREE.Quaternion().setFromAxisAngle(AZ, quarter);
  return roll.multiply(down);
}
