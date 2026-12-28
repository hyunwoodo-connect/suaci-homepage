import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig } from "@/lib/avatar/rig-body";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";

import { SEAT_HEIGHT, SEAT_X, SEAT_Z } from "./den";
import { BLANKET } from "./palette";
import type { Dir } from "./room";
import type { Lump } from "./solid";
import { Solid, toyMaterial } from "./solid";

// 소파에 앉은 내 아바타: 청소는 청소기가 하고 나는 손가락으로 시킨다. 가만있을 때는 다리를 까딱이며 턱을 괴고, 밀면 그쪽으로 팔을 휙 뻗고,
// 청소기가 박으면 "아이고" 두 손을 볼에 대고, 먼지를 연달아 먹으면 두 팔을 든다. 다 치우면 그대로 소파에 누워 이불을 덮는다

/** 몸짓: 쉬기 · 가리키기 · 아이고 · 좋아하기 */
type Act = "rest" | "point" | "ouch" | "cheer";

/** 앉은 몸의 크기 — 장난감 방에서 사람은 크다 */
const BODY_SCALE = 3.7;
/** 몸짓이 이어지는 시간(초) */
const LASTS: Readonly<Record<Act, number>> = { rest: 0, point: 0.55, ouch: 0.9, cheer: 1.1 };
/** 누웠을 때 발이 놓이는 자리(소파 자리 기준 x)와 몸이 뜨는 높이 */
const LYING_FEET_X = 2.55,
  LYING_LIFT = 0.5;

/** 뼈마다의 값: 한 몸짓은 이 표 하나다(오른팔 = 화면의 왼쪽 팔, off = 왼팔) */
interface Pose {
  /** 허리를 앞으로 숙임·옆으로 기울임 */
  lean: number;
  side: number;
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

/** 소파에 기대앉아 있다 */
const REST: Pose = {
  lean: -0.14,
  side: 0,
  nod: -0.32,
  look: 0,
  armDown: 0.5,
  armBack: -0.3,
  elbowUp: 0.2,
  elbowFront: 0.5,
  offDown: 0.5,
  offBack: -0.3,
  offElbowUp: 0.2,
  offElbowFront: 0.5,
};
/** 턱을 괸다 */
const MUNCH: Partial<Pose> = { offDown: 0.1, offBack: -0.7, offElbowUp: 1.7, nod: -0.05 };
/**
 * 화면의 쪽마다 가리키는 몸짓. 고개는 든 채로 둔다 — 숙이거나 많이 돌리면 앞머리가 긴 얼굴이 가려진다.
 * 팔은 몸 바깥쪽으로만 뻗는다(얼굴 앞을 지나가지 않게)
 */
const POINT: Readonly<Record<Dir, Partial<Pose>>> = {
  left: { side: 0.2, look: 0.28, armDown: -0.62, armBack: 0, elbowUp: 0, elbowFront: 0 },
  right: { side: -0.2, look: -0.28, offDown: -0.62, offBack: 0, offElbowUp: 0, offElbowFront: 0 },
  up: { lean: -0.2, nod: -0.36, armDown: -1.15, armBack: 0.15, elbowUp: 0, elbowFront: 0 },
  down: { lean: -0.04, nod: -0.3, armDown: -0.1, armBack: -1.05, elbowUp: 0, elbowFront: 0 },
};
/** 아이고: 두 손을 볼에 대고 움찔한다 */
const OUCH: Partial<Pose> = {
  lean: -0.22,
  nod: -0.15,
  armDown: -0.2,
  armBack: -0.5,
  elbowUp: 1.9,
  elbowFront: 0.2,
  offDown: -0.2,
  offBack: -0.5,
  offElbowUp: 1.9,
  offElbowFront: 0.2,
};
/** 좋아한다: 두 팔을 머리 옆으로 넓게 든다 */
const CHEER: Partial<Pose> = {
  lean: -0.05,
  nod: -0.2,
  armDown: -1.15,
  armBack: 0,
  elbowUp: 0.5,
  elbowFront: 0,
  offDown: -1.15,
  offBack: 0,
  offElbowUp: 0.5,
  offElbowFront: 0,
};
/** 누워 잔다: 두 팔을 모으고 고개를 떨군다 */
const ASLEEP: Partial<Pose> = { lean: 0, nod: 0.2, armDown: 0.6, offDown: 0.6, look: 0 };

/** 소파의 사람 */
export class Lounger {
  /** 소파 자리에 넣는다 */
  readonly root = new THREE.Group();
  private readonly blanket: Lump;
  private readonly pose: Pose = { ...REST };
  private readonly want: Pose = { ...REST };
  private act: Act = "rest";
  private pointing: Dir = "up";
  private actFor = 0;
  private time = 0;
  /** 신난 정도(0..1) — 터보에는 다리를 동동 구른다 */
  private thrill = 0;

  constructor(private readonly actor: Actor) {
    actor.root.scale.setScalar(BODY_SCALE);
    const cover = new Solid();
    cover.box([3.9, 0.9, 2.1], BLANKET, { at: [0, 0, 0] }, 0.4);
    const wool = toyMaterial(0.9),
      coverY = SEAT_HEIGHT + 0.5,
      coverZ = SEAT_Z + 0.2;
    this.blanket = cover.mesh(wool);
    this.blanket.position.set(1, coverY, coverZ);
    this.blanket.visible = false;
    this.root.add(actor.root, this.blanket);
    this.update(0, false, 0);
  }

  /** 화면의 dir 쪽을 가리킨다 */
  point(dir: Dir) {
    this.pointing = dir;
    this.begin("point");
  }

  /** 아이고 */
  ouch() {
    this.begin("ouch");
  }

  /** 좋아한다 */
  cheer() {
    this.begin("cheer");
  }

  /** 한 프레임. isThrilled: 터보 중인가, sleep: 누운 정도(0..1) */
  update(dt: number, isThrilled: boolean, sleep: number) {
    this.time += dt;
    this.actFor += dt;
    if (this.actFor >= LASTS[this.act]) this.act = "rest";
    this.thrill += (Number(isThrilled) - this.thrill) * ease(4, dt);
    this.choose(sleep);
    const rate = this.act === "rest" ? 9 : 24;
    const { pose, want } = this;
    for (const key of Object.keys(pose) as (keyof Pose)[])
      pose[key] += (want[key] - pose[key]) * ease(rate, dt);
    const { rig } = this.actor;
    if (!rig) return;
    this.actor.hideBoard();
    const { hand } = rig.worn;
    if (hand) hand.visible = false;
    this.settle(sleep);
    this.apply(rig, sleep);
  }

  /** 치운다 */
  dispose() {
    this.blanket.geometry.dispose();
    this.blanket.material.dispose();
    this.root.removeFromParent();
    this.actor.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private begin(act: Act) {
    this.act = act;
    this.actFor = 0;
  }

  // 이번 프레임에 가려는 몸짓을 want 에 담는다
  private choose(sleep: number) {
    const { want } = this;
    Object.assign(want, REST);
    if (sleep > 0) {
      Object.assign(want, ASLEEP);
      return;
    }
    // 4초에 한 번 손을 턱에 가져간다
    const isMunching = this.time % 4 > 3;
    if (this.act === "rest" && isMunching) Object.assign(want, MUNCH);
    if (this.act === "point") Object.assign(want, POINT[this.pointing]);
    if (this.act === "ouch") Object.assign(want, OUCH);
    if (this.act === "cheer") Object.assign(want, CHEER);
  }

  // 앉은 자리에서 누운 자리로: 발을 소파 끝에 두고 몸을 옆으로 눕힌다. 이불이 따라 덮인다
  private settle(sleep: number) {
    const { root } = this.actor,
      lying = sleep * sleep * (3 - 2 * sleep),
      x = SEAT_X + (LYING_FEET_X - SEAT_X) * lying,
      y = (SEAT_HEIGHT + LYING_LIFT) * lying;
    root.position.set(x, y, SEAT_Z);
    root.rotation.z = (Math.PI / 2) * lying;
    this.blanket.visible = lying > 0.3;
    const cover = (lying - 0.3) / 0.7,
      shown = Math.max(0.01, cover);
    this.blanket.scale.set(shown, 1, 1);
    this.blanket.position.x = 2.9 - shown * 1.9;
  }

  private apply(rig: Rig, sleep: number) {
    const { pose, time, thrill } = this;
    const { faceDir, leftDir } = rig;
    const upright = 1 - sleep,
      breathPhase = time * 2.1,
      breath = Math.sin(breathPhase) * 0.025,
      hopPhase = time * 11,
      hopWave = Math.sin(hopPhase),
      hop = Math.abs(hopWave) * 0.04 * thrill * upright;
    const { tilt } = this.actor;
    // 앉으면 엉덩이가 소파에 닿는다. 누우면 선 몸 그대로 눕는다
    const seated = SEAT_HEIGHT / BODY_SCALE + 0.27 + hop,
      height = BODY_CENTER + (seated - BODY_CENTER) * upright;
    tilt.position.set(0, height, 0);
    const hipSide = pose.side * leftDir;
    poseBone(rig, "Hips", -pose.lean, hipSide);
    const spineLean = breath - pose.lean * 0.4,
      spineSide = hipSide * 0.6;
    poseBone(rig, "Spine01", spineLean, spineSide);
    poseBone(rig, "neck", 0, 0);
    const headTurn = pose.look * faceDir * leftDir;
    poseBone(rig, "Head", -pose.nod, 0, headTurn);
    const kickPhase = time * (1.6 + thrill * 9),
      kick = Math.sin(kickPhase) * (0.1 + 0.2 * thrill) * upright,
      spread = 0.12 * leftDir,
      leftThigh = (1.36 + kick) * upright,
      rightThigh = (1.36 - kick) * upright,
      leftKnee = (-1.1 + kick * 2) * upright,
      rightKnee = (-1.1 - kick * 2) * upright;
    poseBone(rig, "LeftUpLeg", leftThigh, spread);
    poseBone(rig, "RightUpLeg", rightThigh, -spread);
    poseBone(rig, "LeftLeg", leftKnee, 0);
    poseBone(rig, "RightLeg", rightKnee, 0);
    poseBone(rig, "LeftFoot", 0.1, 0);
    poseBone(rig, "RightFoot", 0.1, 0);
    const side = faceDir * leftDir,
      armSide = -pose.armDown * leftDir,
      armTwist = pose.armBack * side;
    poseBone(rig, "RightArm", 0, armSide, armTwist);
    const elbowSide = pose.elbowUp * leftDir,
      elbowTwist = -pose.elbowFront * side;
    poseBone(rig, "RightForeArm", 0, elbowSide, elbowTwist);
    const offSide = pose.offDown * leftDir,
      offTwist = -pose.offBack * side;
    poseBone(rig, "LeftArm", 0, offSide, offTwist);
    const offElbowSide = -pose.offElbowUp * leftDir,
      offElbowTwist = pose.offElbowFront * side;
    poseBone(rig, "LeftForeArm", 0, offElbowSide, offElbowTwist);
    followHand(rig);
  }
}
