import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig } from "@/lib/avatar/rig-body";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";

import { wrapAngle } from "./fit";
import { BLANKET } from "./palette";
import type { Lump } from "./solid";
import { Solid, toyMaterial } from "./solid";

// 청소기에 올라탄 내 아바타: 청소기 등의 발판에 보드처럼 서서 방을 돈다 — 무릎을 살짝 굽히고 두 팔을 벌려 균형을 잡는다.
// 몸은 늘 화면 쪽을 보고(좌우로 조금만 돈다) 가는 쪽으로는 몸을 기울이고 고개를 돌린다 — 얼굴이 늘 남는다.
// 밀면 그쪽으로 몸이 쏠리고, 박으면 가던 쪽으로 휘청하며 팔을 허우적대고, 먼지를 먹으면 한 팔을 번쩍 들고, 터보에는 더 숙인다.
// 판이 깔리면 소파 앞에 서 있다가 폴짝 뛰어 올라서고, 다 치우면 소파로 뛰어 올라가 털썩 누워 이불을 덮는다.
// 뼈의 길이는 건드리지 않는다. 기울 때는 발밑을 축으로 몸을 통째로 기울이고, 발바닥은 발판에 평평하게 붙여 둔다(무릎이 그만큼 굽는다)

/** wait: 소파 앞에 서 있다 · on: 청소기로 뛰는 중 · ride: 타고 있다 · off: 소파로 뛰는 중 · flop: 눕는 중 · nap: 누워 있다 */
type Mode = "wait" | "on" | "ride" | "off" | "flop" | "nap";
type Side = "Left" | "Right";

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
  /** 청소기 발판의 윗면(세계)과 청소기가 보는 쪽 */
  seat: THREE.Vector3;
  yaw: number;
  isTurbo: boolean;
}

/** 집의 자리들(세계) */
export interface RiderHome {
  /** 판이 깔리기 전에 서 있는 자리(발밑) */
  wait: THREE.Vector3;
  /** 소파로 뛰어 올라서는 자리(발밑, 좌석 위) */
  couch: THREE.Vector3;
  /** 누웠을 때 발이 놓이는 자리 */
  bed: THREE.Vector3;
}

/** 탄 몸의 크기 — 청소기보다 사람이 크게 읽힌다 */
export const BODY_SCALE = 1.8;
/** 뛰기: 웅크리는 시간·날아가는 시간(초)과 솟는 높이 */
const CROUCH_SECONDS = 0.26,
  LEAP_SECONDS = 0.7,
  LEAP_TALL = 2.6;
/** 뛰기 전체에서 웅크리는 몫 */
const CROUCH_SHARE = CROUCH_SECONDS / (CROUCH_SECONDS + LEAP_SECONDS);
/** 소파에 올라선 뒤 털썩 눕는 시간(초) */
const FLOP_SECONDS = 0.5;
/** 무릎을 굽힌 각(라디안): 타고 있을 때·터보에 더·뛰기 전 웅크릴 때·공중에서 */
const KNEE_RIDE = 0.34,
  KNEE_TURBO = 0.16,
  KNEE_CROUCH = 0.62,
  KNEE_AIR = 0.3;
/** 몸이 화면 쪽에서 좌우로 도는 한도(라디안, 17도) */
const TURN_MAX = 0.3;
/** 가는 쪽으로 고개가 도는 한도(라디안) */
const GLANCE_MAX = 0.14;
/** 가는 쪽으로 기운 정도(라디안): 늘·터보에 더, 그리고 다 합친 한도 */
const LEAN_GO = 0.13,
  LEAN_TURBO = 0.13,
  LEAN_MAX = 0.4;
/** 박았을 때 가던 쪽으로 휘청했다 돌아오는 시간(초)과 휘청하는 정도(라디안) */
const LURCH_SECONDS = 0.3,
  LURCH = 0.3;
/** 타고 있을 때는 고개를 조금 든다 — 위에서 내려다보는 화면에 얼굴이 보인다 */
const HEAD_UP = 0.2;
/** 쏠림이 되돌아오는 세기와 잦아드는 정도 */
const STIFF = 130,
  DAMP = 9;
/** 밀었을 때·박았을 때 몸이 쏠리는 세기 */
const STEER_KICK = 2.2,
  BONK_KICK = 1.4;
/** 몸짓이 이어지는 시간(초): 먹고 팔 들기·좋아하기·허우적 */
const MUNCH_SECONDS = 0.34,
  CHEER_SECONDS = 0.9,
  OUCH_SECONDS = 0.3;
/** 누운 몸이 화면 쪽으로 돌아누운 각 — 얼굴이 비스듬히 위에서 보는 화면을 향한다 */
const LYING_ROLL = 0.5;

/** 보드 위에서 균형을 잡는 팔 */
const ARM_BALANCE: Arm = { down: 0.14, back: -0.1, bend: 0.25, fold: 0.15 };
const ARM_UP: Arm = { down: -0.85, back: 0, bend: 0.35, fold: 0 };
/** 터보: 뒤로 쓸린 팔 */
const ARM_SWEPT: Arm = { down: 0.5, back: 0.55, bend: 0.1, fold: 0 };
/** 서 있을 때 내린 팔 */
const ARM_DOWN: Arm = { down: 1.05, back: -0.05, bend: 0.12, fold: 0.1 };
/** 뛰기 전에 뒤로 젖힌 팔 */
const ARM_WOUND: Arm = { down: 0.9, back: 0.6, bend: 0.1, fold: 0 };
/** 공중에서 벌린 팔 */
const ARM_AIR: Arm = { down: -0.25, back: 0, bend: 0.25, fold: 0 };
/** 누워서 이불 밖 가슴 위에 모은 팔 */
const ARM_ASLEEP: Arm = { down: 1, back: -0.25, bend: 0.1, fold: 2.1 };
/** 누우면 무릎을 세워 웅크린다(허벅지·정강이, 라디안) — 소파 안에 몸이 다 들어간다. 발끝은 편다 */
const CURL_THIGH = 0.55,
  CURL_SHIN = -1.1,
  CURL_TOES = -0.5;

/** 이불: 발치의 자리(누운 발 기준 x)·누운 몸의 가운데보다 낮춘 높이·앞으로 나온 거리 */
const COVER_FOOT = 0.4,
  COVER_DROP = 0,
  COVER_FRONT = 0.05;
/** 이불의 길이(발치에서 가슴까지)·폭·두께 */
const COVER_LONG = 2.15,
  COVER_WIDE = 1.8,
  COVER_THICK = 1.1;

const AX = new THREE.Vector3(1, 0, 0),
  AY = new THREE.Vector3(0, 1, 0),
  AZ = new THREE.Vector3(0, 0, 1),
  RIDING = new THREE.Quaternion(),
  UPRIGHT = new THREE.Quaternion(),
  LYING = lyingTurn(),
  SPOT = new THREE.Vector3(),
  HELD = new THREE.Quaternion(),
  FLAT = new THREE.Quaternion();
const SIDES: readonly Side[] = ["Left", "Right"];

/** 청소기에 탄 사람 */
export class Rider {
  /** 장면에 넣는다(세계의 자리로 움직인다) */
  readonly root = new THREE.Group();
  /** 누우면 덮이는 이불 — 장면에 따로 넣는다 */
  readonly cover: Lump;
  private mode: Mode = "wait";
  private leap = 1;
  private flop = 0;
  private readonly from = new THREE.Vector3();
  private readonly fromTurn = new THREE.Quaternion();
  private readonly home: RiderHome = {
    wait: new THREE.Vector3(),
    couch: new THREE.Vector3(),
    bed: new THREE.Vector3(),
  };
  private yaw = 0;
  /** 몸이 도는 각(화면 쪽에서 좌우로) */
  private turn = 0;
  /** 웅크린 정도와 공중에 뜬 정도(0..1) */
  private crouch = 0;
  private air = 0;
  /** 박은 지(초) */
  private lurchAge = 9;
  /** 무릎이 더 눌린 정도와 그 빠르기 */
  private readonly dip = { x: 0, v: 0 };
  /** 옆으로(몸의 왼쪽이 +)·앞으로(+) 쏠린 정도(라디안)와 그 빠르기 */
  private readonly sway = { x: 0, v: 0 };
  private readonly pitch = { x: 0, v: 0 };
  private readonly arms: [Arm, Arm] = [{ ...ARM_DOWN }, { ...ARM_DOWN }];
  private readonly flail: [Arm, Arm] = [{ ...ARM_BALANCE }, { ...ARM_BALANCE }];
  private thrill = 0;
  private time = 0;
  private munchFor = 0;
  private cheerFor = 0;
  private ouchFor = 0;
  /** 이번에 드는 팔(0 오른팔 · 1 왼팔) — 먹을 때마다 번갈아 든다 */
  private raised = 0;
  /** 누워서 이불을 덮은 정도(0..1) */
  private tucked = 0;
  /** 곧게 섰을 때의 발목 높이와 발의 방향(뿌리 기준), 다리 길이 — 몸을 받으면 한 번 잰다 */
  private stood: { ankle: number; leg: number; feet: Record<Side, THREE.Quaternion> } | null = null;

  constructor(private readonly actor: Actor) {
    actor.root.scale.setScalar(BODY_SCALE);
    const wool = toyMaterial(0.9);
    this.cover = buildCover(wool);
    this.cover.visible = false;
    this.root.add(actor.root);
  }

  /** 집의 자리들을 알려 준다. 누우면 머리는 화면 왼쪽으로 간다 */
  setHome({ wait, couch, bed }: RiderHome) {
    this.home.wait.copy(wait);
    this.home.couch.copy(couch);
    this.home.bed.copy(bed);
  }

  /** 누워 잠든 정도(0..1) */
  get nap(): number {
    return this.tucked;
  }

  /** 청소기로 뛰어 올라선다 */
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
    this.pitch.v += Math.cos(rel) * STEER_KICK;
  }

  /** 박았다: 가던 쪽(벽 쪽)으로 휘청하며 두 팔을 허우적댄다 */
  ouch() {
    this.lurchAge = 0;
    const wobble = this.time * 31;
    this.sway.v += Math.sin(wobble) * BONK_KICK;
    this.ouchFor = OUCH_SECONDS;
  }

  /** 먼지 하나를 먹었다: 청소기와 같이 폴짝 뜨고 한 팔을 번쩍 든다 */
  munch() {
    this.raised = 1 - this.raised;
    this.munchFor = MUNCH_SECONDS;
    this.dip.v += 1.6;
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
    // 몸은 화면 쪽을 본 채 가는 쪽으로 조금만 돈다 — 화면 안쪽으로 달려도 등을 보이지 않는다
    const want = Math.sin(this.yaw) * TURN_MAX;
    this.turn += (want - this.turn) * ease(10, dt);
    // 가는 쪽으로 늘 조금 기울고, 터보에는 더 숙인다
    const isRiding = this.mode === "ride",
      toward = this.yaw - this.turn,
      lean = isRiding ? LEAN_GO + this.thrill * LEAN_TURBO : 0,
      aside = Math.sin(toward) * lean,
      ahead = Math.cos(toward) * lean;
    spring(this.dip, 0, dt);
    spring(this.sway, aside, dt);
    spring(this.pitch, ahead, dt);
    const stance = this.place(seat);
    this.tuck(dt);
    const { rig } = this.actor;
    if (!rig) return;
    this.actor.hideBoard();
    const { hand } = rig.worn;
    if (hand) hand.visible = false;
    this.bend(dt);
    this.pose(rig, stance);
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

  // 뛰는 중이면 나아가고, 닿으면 올라서거나 눕기 시작한다. 눕는 중이면 마저 눕는다
  private fly(dt: number) {
    if (this.mode === "flop") {
      this.flop += dt / FLOP_SECONDS;
      if (this.flop >= 1) this.mode = "nap";
      return;
    }
    if (this.mode !== "on" && this.mode !== "off") return;
    const stepped = this.leap + dt / (CROUCH_SECONDS + LEAP_SECONDS);
    this.leap = Math.min(1, stepped);
    if (this.leap < 1) return;
    const hasBoarded = this.mode === "on";
    this.mode = hasBoarded ? "ride" : "flop";
    this.flop = 0;
    // 내려서는 순간 무릎이 한 번 눌린다
    this.dip.v += 3;
  }

  // 몸의 자리와 방향을 놓는다. 돌려주는 것: 보드 타는 자세인 정도(0..1)
  private place(seat: THREE.Vector3): number {
    const { root, mode, home } = this;
    RIDING.setFromAxisAngle(AY, this.turn);
    this.crouch = 0;
    this.air = 0;
    if (mode === "ride") {
      root.position.copy(seat);
      root.quaternion.copy(RIDING);
      return 1;
    }
    if (mode === "wait") {
      root.position.copy(home.wait);
      root.quaternion.copy(UPRIGHT);
      return 0;
    }
    if (mode === "flop" || mode === "nap") {
      // 발을 축으로 옆으로 넘어가 눕는다
      const share = Math.min(1, this.flop),
        t = share * share * (3 - 2 * share);
      root.position.lerpVectors(home.couch, home.bed, t);
      root.quaternion.slerpQuaternions(UPRIGHT, LYING, t);
      return 0;
    }
    // 먼저 제자리에서 웅크리고(팔을 뒤로), 그다음 선 채로 뛰어 건너간다
    const isBoarding = mode === "on",
      goal = isBoarding ? seat : home.couch,
      goalTurn = isBoarding ? RIDING : UPRIGHT,
      wound = this.leap / CROUCH_SHARE,
      flown = (this.leap - CROUCH_SHARE) / (1 - CROUCH_SHARE),
      air = THREE.MathUtils.clamp(flown, 0, 1),
      release = 1 - air * 5,
      t = air * air * (3 - 2 * air),
      swing = air * Math.PI;
    this.crouch = air > 0 ? Math.max(0, release) : Math.min(1, wound);
    this.air = Math.sin(swing);
    root.position.lerpVectors(this.from, goal, t);
    root.position.y += this.air * LEAP_TALL;
    root.quaternion.slerpQuaternions(this.fromTurn, goalTurn, t);
    return isBoarding ? t : 1 - t;
  }

  // 누우면 이불이 발치에서 부풀어 올라 덮인다
  private tuck(dt: number) {
    const isLying = this.mode === "nap";
    this.tucked += (Number(isLying) - this.tucked) * ease(5, dt);
    const shown = Math.max(0.01, this.tucked),
      { cover } = this,
      { bed } = this.home,
      x = bed.x + COVER_FOOT,
      y = bed.y - COVER_DROP,
      z = bed.z + COVER_FRONT;
    // 이불은 덮지 않는다 — 둥근 덩어리가 몸 위에 얹혀 공처럼 읽혔다. 소파에 누운 몸이 그대로 보인다
    cover.visible = false;
    cover.scale.setScalar(shown);
    cover.position.set(x, y, z);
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
    const { mode } = this;
    if (mode === "nap" || mode === "flop") return [ARM_ASLEEP, ARM_ASLEEP];
    if (mode === "wait") return [ARM_DOWN, ARM_DOWN];
    if (this.crouch > 0.3) return [ARM_WOUND, ARM_WOUND];
    if (mode !== "ride") return [ARM_AIR, ARM_AIR];
    if (this.ouchFor > 0) return this.flailing();
    if (this.cheerFor > 0) return [ARM_UP, ARM_UP];
    const rest = this.thrill > 0.5 ? ARM_SWEPT : ARM_BALANCE;
    if (this.munchFor <= 0) return [rest, rest];
    return this.raised === 0 ? [ARM_UP, rest] : [rest, ARM_UP];
  }

  // 허우적: 두 팔이 엇갈려 위아래로 젓는다
  private flailing(): readonly [Arm, Arm] {
    const beat = this.time * 34,
      wave = Math.sin(beat) * 0.55;
    this.flail[0].down = ARM_BALANCE.down - 0.35 + wave;
    this.flail[1].down = ARM_BALANCE.down - 0.35 - wave;
    return this.flail;
  }

  private pose(rig: Rig, stance: number) {
    const { faceDir, leftDir } = rig,
      { tilt, root: body } = this.actor,
      side = faceDir * leftDir,
      breathPhase = this.time * 2.1,
      breath = Math.sin(breathPhase) * 0.025,
      // 박으면 가던 쪽으로 왈칵 쏠렸다(앞 4분의 1) 제자리로 돌아온다
      lurchShare = this.lurchAge / LURCH_SECONDS,
      lurched = Math.min(1, lurchShare),
      lurchPhase = Math.sqrt(lurched) * Math.PI,
      lurch = Math.sin(lurchPhase) * LURCH,
      toward = this.yaw - this.turn,
      ahead = this.pitch.x + lurch * Math.cos(toward),
      aside = this.sway.x + lurch * Math.sin(toward),
      forward = THREE.MathUtils.clamp(ahead, -LEAN_MAX, LEAN_MAX) * stance,
      tip = THREE.MathUtils.clamp(aside, -LEAN_MAX, LEAN_MAX) * stance,
      // 발이 땅(발판·바닥)에 붙어 있는 정도: 공중과 누운 동안은 0
      lifted = this.air * 6,
      isDown = this.mode === "flop" || this.mode === "nap",
      grounded = isDown ? 0 : 1 - Math.min(1, lifted);
    // 발밑을 축으로 몸을 통째로 기울인다(+x 로 기울면 z 로는 거꾸로 돈다)
    body.rotation.set(forward, 0, -tip);
    body.position.set(0, 0, 0);
    tilt.rotation.set(0, 0, 0);
    tilt.scale.setScalar(1);
    poseBone(rig, "Hips", 0, 0);
    // 허리는 기운 쪽으로 조금 더 숙이고, 고개는 그만큼 들어 얼굴을 남긴다. 가는 쪽으로는 고개가 돈다
    const waist = this.crouch * 0.35 + forward * 0.5,
      spine = breath - waist,
      glance = Math.sin(toward) * GLANCE_MAX * stance,
      nod = HEAD_UP * stance + forward * 0.4,
      look = -(glance + tip * 0.3) * side,
      neck = -glance * 0.3 * side;
    poseBone(rig, "Spine01", spine, 0);
    poseBone(rig, "neck", 0, 0, neck);
    poseBone(rig, "Head", nod, 0, look);
    const knee =
      stance * (KNEE_RIDE + this.thrill * KNEE_TURBO) +
      this.crouch * KNEE_CROUCH +
      this.air * KNEE_AIR +
      this.dip.x;
    this.stand(rig, knee, grounded);
    // 균형: 기운 쪽 팔은 내려가고 반대쪽 팔은 올라간다(몸의 왼쪽이 +x)
    const [right, left] = this.arms,
      counter = tip * 0.9,
      rightDown = -(right.down - counter) * leftDir,
      rightBack = right.back * side,
      rightBend = right.bend * leftDir,
      rightFold = -right.fold * side,
      leftDown = (left.down + counter) * leftDir,
      leftBack = -left.back * side,
      leftBend = -left.bend * leftDir,
      leftFold = left.fold * side;
    poseBone(rig, "RightArm", 0, rightDown, rightBack);
    poseBone(rig, "RightForeArm", 0, rightBend, rightFold);
    poseBone(rig, "LeftArm", 0, leftDown, leftBack);
    poseBone(rig, "LeftForeArm", 0, leftBend, leftFold);
    followHand(rig);
  }

  // 두 다리: 무릎을 knee 만큼 굽히고, 땅에 있으면(grounded) 두 발바닥이 제자리에 평평하게 붙도록 몸의 높이와 무릎을 맞춘다
  private stand(rig: Rig, knee: number, grounded: number) {
    const stood = this.stood ?? this.measure(rig),
      bent = THREE.MathUtils.clamp(knee, 0.02, 1.2);
    for (const name of SIDES) fold(rig, name, bent);
    if (this.mode === "flop" || this.mode === "nap") this.curl(rig);
    if (grounded <= 0) return;
    // 기울면 한쪽 엉덩이가 올라간다 — 그쪽 다리는 펴고 반대쪽은 더 굽혀 두 발목의 높이를 맞춘다
    this.root.updateMatrixWorld(true);
    const left = this.ankle(rig, "Left"),
      right = this.ankle(rig, "Right"),
      uneven = (left - right) / 2,
      slack = stood.leg * Math.sin(bent),
      fix = uneven / slack,
      leftBent = bent - fix,
      rightBent = bent + fix,
      leftKnee = THREE.MathUtils.clamp(leftBent, 0.02, 1.2),
      rightKnee = THREE.MathUtils.clamp(rightBent, 0.02, 1.2);
    fold(rig, "Left", leftKnee);
    fold(rig, "Right", rightKnee);
    this.root.updateMatrixWorld(true);
    const mean = (this.ankle(rig, "Left") + this.ankle(rig, "Right")) / 2;
    this.actor.root.position.y = (stood.ankle - mean) * grounded;
    // 발바닥은 기울지 않는다: 발의 방향을 뿌리 기준으로 곧게 섰을 때 그대로 둔다
    this.root.getWorldQuaternion(HELD);
    for (const name of SIDES) {
      const foot = rig.B[`${name}Foot`];
      if (!foot?.parent) continue;
      foot.parent.getWorldQuaternion(FLAT);
      FLAT.invert().multiply(HELD).multiply(stood.feet[name]);
      foot.quaternion.slerp(FLAT, grounded);
    }
  }

  // 누운 다리: 눕는 동안 무릎이 서며 웅크린다
  private curl(rig: Rig) {
    const share = Math.min(1, this.flop),
      thigh = CURL_THIGH * share,
      shin = CURL_SHIN * share,
      toes = CURL_TOES * share;
    for (const name of SIDES) {
      poseBone(rig, `${name}UpLeg`, thigh, 0);
      poseBone(rig, `${name}Leg`, shin, 0);
      poseBone(rig, `${name}Foot`, toes, 0);
    }
  }

  // 곧게 선 몸을 한 번 잰다: 발목 높이·다리 길이·발의 방향(모두 뿌리 기준)
  private measure(rig: Rig) {
    const { root: body } = this.actor;
    body.rotation.set(0, 0, 0);
    body.position.set(0, 0, 0);
    for (const name of SIDES) fold(rig, name, 0);
    this.root.updateMatrixWorld(true);
    const ankle = (this.ankle(rig, "Left") + this.ankle(rig, "Right")) / 2,
      hip = rig.B.LeftUpLeg?.getWorldPosition(SPOT),
      hipTall = hip ? this.root.worldToLocal(hip).y : ankle,
      reach = hipTall - ankle,
      leg = Math.max(0.2, reach),
      upright = this.root.getWorldQuaternion(HELD).invert(),
      feet = { Left: new THREE.Quaternion(), Right: new THREE.Quaternion() };
    for (const name of SIDES) {
      rig.B[`${name}Foot`]?.getWorldQuaternion(feet[name]);
      feet[name].premultiply(upright);
    }
    this.stood = { ankle, leg, feet };
    return this.stood;
  }

  // 한쪽 발목의 높이(뿌리 기준)
  private ankle(rig: Rig, name: Side): number {
    const foot = rig.B[`${name}Foot`];
    if (!foot) return 0;
    foot.getWorldPosition(SPOT);
    return this.root.worldToLocal(SPOT).y;
  }
}

// 한쪽 다리의 무릎을 굽힌다: 허벅지는 앞으로, 정강이는 그 두 배만큼 뒤로 — 발이 엉덩이 바로 아래에 남는다
function fold(rig: Rig, name: Side, knee: number) {
  const shin = -knee * 2;
  poseBone(rig, `${name}UpLeg`, knee, 0);
  poseBone(rig, `${name}Leg`, shin, 0);
  poseBone(rig, `${name}Foot`, knee, 0);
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

// 누운 몸의 방향: 머리가 화면 왼쪽으로 가게 눕히고, 얼굴이 화면을 향하게 조금 돌아눕힌다
function lyingTurn(): THREE.Quaternion {
  const quarter = Math.PI / 2,
    roll = new THREE.Quaternion().setFromAxisAngle(AX, -LYING_ROLL),
    down = new THREE.Quaternion().setFromAxisAngle(AZ, quarter);
  return roll.multiply(down);
}

// 이불: 발치(원점)에서 가슴 쪽(-x)으로 뻗는 볼록하고 둥근 한 장 — 웅크려 누운 몸을 통째로 품고 가슴에서 둥글게 잦아든다
function buildCover(material: THREE.MeshStandardMaterial): Lump {
  const cover = new Solid(),
    long = COVER_LONG / 2,
    wide = COVER_WIDE / 2,
    thick = COVER_THICK / 2;
  cover.ball(1, BLANKET, { at: [-long, 0, 0], size: [long, thick, wide] });
  return cover.mesh(material);
}
