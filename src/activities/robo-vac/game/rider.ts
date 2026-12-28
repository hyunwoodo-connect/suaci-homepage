import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig } from "@/lib/avatar/rig-body";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";

import { wrapAngle } from "./fit";
import { BLANKET, BLANKET_CUFF } from "./palette";
import type { Lump } from "./solid";
import { Solid, toyMaterial } from "./solid";

// 청소기에 올라탄 내 아바타: 청소기 등의 통(범퍼카)에 허리까지 들어앉아 방을 돈다 — 다리는 통 안이라 보이지 않는다(어떤 신발·치마든 같다).
// 몸은 화면 쪽을 보는 반쪽 안에서만 돌고, 화면 안쪽으로 달릴 때는 어깨 너머로 고개를 돌린다 — 얼굴이 늘 남는다.
// 밀면 그쪽으로 몸이 쏠리고, 박으면 상체가 벽 쪽으로 크게 쏠렸다 돌아오고, 먼지를 먹으면 들썩이며 팔을 번쩍 들고, 터보에는 뒤로 젖혀진다.
// 판이 깔리면 소파에서 웅크렸다 폴짝 뛰어 올라타고, 다 치우면 소파로 뛰어 돌아가 이불을 덮고 눕는다.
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
/** 뛰기: 웅크리는 시간·날아가는 시간(초)과 솟는 높이 */
const CROUCH_SECONDS = 0.26,
  LEAP_SECONDS = 0.7,
  LEAP_TALL = 3.2;
/** 뛰기 전체에서 웅크리는 몫 */
const CROUCH_SHARE = CROUCH_SECONDS / (CROUCH_SECONDS + LEAP_SECONDS);
/** 앉았을 때 몸 가운데(허리)의 높이 — 통의 테 바로 아래라 허리부터 위만 보인다 */
const SIT_LIFT = 0.1;
/** 통 안에 든 다리의 크기(몸의 몇 배) — 접어 넣는 대신 줄여 감춘다. 어떤 신발도 통 밖으로 나오지 않는다 */
const LEGS_STOWED = 0.02;
/** 공중에서 무릎을 끌어안는 각: 허벅지를 앞으로 든 각과 무릎을 접은 각 */
const TUCK_THIGH = 1.25,
  TUCK_KNEE = 1.9;
/** 몸이 화면 쪽에서 좌우로 도는 한도(라디안) — 이보다 더 도는 길은 고개가 맡는다 */
const TURN_MAX = 0.6;
/** 어깨 너머로 고개가 더 도는 한도(라디안) — 몸과 합쳐도 옆얼굴까지는 가지 않는다(머리카락이 얼굴을 덮지 않게) */
const GLANCE_MAX = 0.3;
/** 박았을 때 상체가 쏠렸다 돌아오는 시간(초)과 쏠리는 정도 */
const LURCH_SECONDS = 0.3,
  LURCH = 0.8;
/** 먼지를 먹으면 몸이 들썩이는 세기 */
const MUNCH_HOP = 1.5;
/** 앉아서는 고개를 조금 든다 — 위에서 내려다보는 화면에 얼굴이 보인다 */
const HEAD_UP = 0.24;
/** 쏠림이 되돌아오는 세기와 잦아드는 정도 */
const STIFF = 130,
  DAMP = 9;
/** 밀었을 때·박았을 때 몸이 쏠리는 세기 */
const STEER_KICK = 4,
  BONK_KICK = 3;
/** 몸짓이 이어지는 시간(초): 먹고 팔 들기·좋아하기·휘청 */
const MUNCH_SECONDS = 0.34,
  CHEER_SECONDS = 0.9,
  OUCH_SECONDS = 0.55;
/** 누운 몸이 화면 쪽으로 돌아누운 각 — 얼굴이 비스듬히 위에서 보는 화면을 향한다 */
const LYING_ROLL = 0.95;

const ARM_REST: Arm = { down: 0.55, back: -0.25, bend: 0.3, fold: 0.5 };
const ARM_UP: Arm = { down: -1.1, back: 0, bend: 0.4, fold: 0 };
const ARM_FLUNG: Arm = { down: 0.2, back: -1.1, bend: 0, fold: 0.1 };
const ARM_BLOWN: Arm = { down: -0.7, back: 0.45, bend: 0.25, fold: 0 };
const ARM_ASLEEP: Arm = { down: 0.85, back: -0.2, bend: 0.2, fold: 0.5 };
/** 이불 밖으로 내놓아 머리맡에 올린 팔 */
const ARM_OVER: Arm = { down: -0.9, back: -0.2, bend: 1.2, fold: 0 };
/** 뛰기 전에 뒤로 젖힌 팔 */
const ARM_WOUND: Arm = { down: 0.9, back: 0.9, bend: 0.1, fold: 0 };

/** 이불: 발치의 자리(누운 발 기준 x)·좌석 위로 뜬 높이·앞으로 나온 거리, 화면 쪽으로 기운 각 */
const COVER_FOOT = 0.2,
  COVER_LIFT = 0.3,
  COVER_FRONT = 0.34,
  COVER_ROLL = 0.62;
/** 이불의 길이(발치에서 가슴까지)와 폭 */
const COVER_LONG = 1.75,
  COVER_WIDE = 1.5;

const AX = new THREE.Vector3(1, 0, 0),
  AY = new THREE.Vector3(0, 1, 0),
  AZ = new THREE.Vector3(0, 0, 1),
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
  /** 몸이 도는 각(화면 쪽 반쪽 안)과, 등지고 달릴 때 고개를 돌리는 어깨(+1·-1) */
  private turn = 0;
  private shoulder = 1;
  /** 웅크린 정도와 공중에 뜬 정도(0..1) */
  private crouch = 0;
  private air = 0;
  /** 박은 지(초) */
  private lurchAge = 9;
  /** 들썩이는 높이와 그 빠르기 */
  private readonly bob = { x: 0, v: 0 };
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
    const wool = toyMaterial(0.9);
    this.cover = buildCover(wool);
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
    const gap = angle - this.turn,
      rel = wrapAngle(gap);
    this.sway.v += Math.sin(rel) * STEER_KICK;
    this.pitch.v += Math.cos(rel) * 1.6;
  }

  /** 박았다: 상체가 가던 쪽(벽 쪽)으로 크게 쏠렸다 돌아온다 */
  ouch() {
    this.lurchAge = 0;
    const wobble = this.time * 31;
    this.sway.v += Math.sin(wobble) * BONK_KICK;
    this.ouchFor = OUCH_SECONDS;
  }

  /** 먼지 하나를 먹었다: 몸이 들썩이고 한 팔을 번쩍 든다 */
  munch() {
    this.raised = 1 - this.raised;
    this.munchFor = MUNCH_SECONDS;
    this.pitch.v -= 1.4;
    this.bob.v += MUNCH_HOP;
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
    this.lurchAge += dt;
    this.thrill += (Number(isTurbo) - this.thrill) * ease(4, dt);
    this.fly(dt);
    const gap = yaw - this.yaw,
      turn = wrapAngle(gap);
    this.yaw += turn * ease(12, dt);
    this.face(dt);
    spring(this.bob, 0, dt);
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

  // 몸이 도는 각을 정한다: 화면 쪽 반쪽에서는 청소기를 따라 돌되 한도까지만, 화면 안쪽으로 달릴 때는 한쪽 어깨를 내준 채 버틴다
  private face(dt: number) {
    const heading = wrapAngle(this.yaw),
      aside = Math.sin(heading);
    if (Math.abs(aside) > 0.3) this.shoulder = Math.sign(aside);
    const isAway = Math.cos(heading) < -0.5,
      held = THREE.MathUtils.clamp(heading, -TURN_MAX, TURN_MAX),
      want = isAway ? this.shoulder * TURN_MAX : held;
    this.turn += (want - this.turn) * ease(10, dt);
  }

  private jump(mode: "on" | "off") {
    this.from.copy(this.root.position);
    this.fromTurn.copy(this.root.quaternion);
    this.mode = mode;
    this.leap = 0;
  }

  // 뛰는 중이면 나아가고, 닿으면 앉거나 눕는다
  private fly(dt: number) {
    if (this.mode !== "on" && this.mode !== "off") return;
    const stepped = this.leap + dt / (CROUCH_SECONDS + LEAP_SECONDS);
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
    RIDING.setFromAxisAngle(AY, this.turn);
    this.crouch = 0;
    this.air = 0;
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
    // 먼저 제자리에서 웅크리고(팔을 뒤로), 그다음 튀어 오른다
    const isBoarding = mode === "on",
      goal = isBoarding ? seat : this.bed,
      goalTurn = isBoarding ? RIDING : LYING,
      wound = this.leap / CROUCH_SHARE,
      flown = (this.leap - CROUCH_SHARE) / (1 - CROUCH_SHARE),
      air = THREE.MathUtils.clamp(flown, 0, 1),
      release = 1 - air * 5,
      t = air * air * (3 - 2 * air),
      swing = air * Math.PI;
    this.crouch = air > 0 ? Math.max(0, release) : Math.min(1, wound);
    this.air = Math.sin(swing);
    root.position.lerpVectors(this.from, goal, t);
    root.position.y += Math.sin(swing) * LEAP_TALL;
    root.quaternion.slerpQuaternions(this.fromTurn, goalTurn, t);
    return isBoarding ? t : 1 - t;
  }

  // 누우면 이불이 발끝에서부터 덮인다
  private tuck(dt: number) {
    const isLying = this.mode === "nap";
    this.tucked += (Number(isLying) - this.tucked) * ease(5, dt);
    // 이불의 발치는 제자리에 있고 가슴 쪽 끝이 펴지며 올라온다
    const shown = Math.max(0.01, this.tucked),
      { cover, bed } = this,
      x = bed.x + COVER_FOOT,
      y = bed.y + COVER_LIFT,
      z = bed.z + COVER_FRONT;
    cover.visible = this.tucked > 0.05;
    cover.scale.set(shown, 1, 1);
    cover.position.set(x, y, z);
    cover.rotation.x = COVER_ROLL;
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
    if (this.mode === "nap") return [ARM_ASLEEP, ARM_OVER];
    if (this.crouch > 0.3) return [ARM_WOUND, ARM_WOUND];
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
      hop = Math.abs(rattle) * 0.03 * this.thrill * seated + this.bob.x * seated,
      height = BODY_CENTER + (SIT_LIFT - BODY_CENTER) * seated + hop - this.crouch * 0.14,
      // 박으면 가던 쪽으로 왈칵 쏠렸다(앞 4분의 1) 제자리로 돌아온다
      lurchShare = this.lurchAge / LURCH_SECONDS,
      lurched = Math.min(1, lurchShare),
      lurchPhase = Math.sqrt(lurched) * Math.PI,
      lurch = Math.sin(lurchPhase) * LURCH,
      toward = this.yaw - this.turn,
      lean = this.pitch.x + lurch * Math.cos(toward) + this.crouch * 0.5 + this.air * 0.35,
      tip = this.sway.x + lurch * Math.sin(toward),
      forward = lean * 0.6 * Math.max(seated, this.crouch, this.air),
      aside = -tip * 0.7 * seated;
    tilt.position.set(0, height, 0);
    tilt.rotation.set(forward, 0, aside);
    const squash = 1 - this.crouch * 0.16;
    tilt.scale.set(1, squash, 1);
    poseBone(rig, "Hips", 0, 0);
    const spine = breath - lean * 0.5 * Math.max(seated, this.crouch);
    poseBone(rig, "Spine01", spine, 0);
    // 고개는 쏠리는 쪽을 보고, 터보에는 뒤로 젖혀진다. 몸이 못 따라간 만큼은 고개가 어깨 너머로 돈다
    const over = wrapAngle(toward) * 0.5,
      glance = THREE.MathUtils.clamp(over, -GLANCE_MAX, GLANCE_MAX),
      nod = (HEAD_UP + this.thrill * 0.2 - lean * 0.4) * seated,
      look = -(tip * 0.7 + glance * 0.7) * seated * side,
      neck = -glance * 0.3 * seated * side;
    poseBone(rig, "neck", 0, 0, neck);
    poseBone(rig, "Head", nod, 0, look);
    this.stow(rig, "Left", seated);
    this.stow(rig, "Right", seated);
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

  // 한쪽 다리: 통에 앉으면 줄여서 통 안에 감추고, 뛰는 동안에는 도로 자라 무릎을 끌어안는다
  private stow(rig: Rig, name: "Left" | "Right", seated: number) {
    const out = (1 - seated) * 2.5,
      grown = Math.min(1, out),
      size = LEGS_STOWED + (1 - LEGS_STOWED) * grown,
      thigh = TUCK_THIGH * this.air,
      knee = -TUCK_KNEE * this.air;
    rig.B[`${name}UpLeg`]?.scale.setScalar(size);
    poseBone(rig, `${name}UpLeg`, thigh, 0);
    poseBone(rig, `${name}Leg`, knee, 0);
    poseBone(rig, `${name}Foot`, 0, 0);
  }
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

// 이불: 발치(원점)에서 가슴 쪽(-x)으로 뻗는다. 가장자리가 둥근 얇은 깔개 위에 몸과 발의 둔덕이 볼록 솟고, 가슴 쪽 끝은 접어 넘긴 단이다
function buildCover(material: THREE.MeshStandardMaterial): Lump {
  const cover = new Solid(),
    mid = -COVER_LONG / 2,
    chest = -COVER_LONG,
    cuffLong = COVER_WIDE - 0.3,
    cuffEnd = cuffLong / 2;
  // 깔개는 두껍게 빚어 납작하게 누른다 — 위에서 본 네 귀가 둥글어진다
  cover.box([COVER_LONG, 0.6, COVER_WIDE], BLANKET, { at: [mid, 0, 0], size: [1, 0.22, 1] }, 0.3);
  cover.ball(0.5, BLANKET, { at: [mid, 0.02, -0.05], size: [1.6, 0.6, 1] });
  cover.ball(0.3, BLANKET, { at: [-0.3, 0.02, -0.05], size: [1.2, 0.7, 1.1] });
  cover.tube(0.11, 0.11, cuffLong, BLANKET_CUFF, {
    at: [chest, 0.03, 0],
    turn: [Math.PI / 2, 0, 0],
  });
  for (const end of [-cuffEnd, cuffEnd]) cover.ball(0.11, BLANKET_CUFF, { at: [chest, 0.03, end] });
  return cover.mesh(material);
}
