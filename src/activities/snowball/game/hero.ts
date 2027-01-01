import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { ArmSide } from "@/lib/avatar/rig-arm";
import { pointArm } from "@/lib/avatar/rig-arm";
import type { Rig } from "@/lib/avatar/rig-body";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";
import { flop, FLOPPED } from "@/lib/game-kit/flop";
import { clamp } from "@/lib/game-kit/maths";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Limb } from "./angel";
import { LIVELY } from "./math";

// 눈덩이 꼭대기의 사람: 구르는 윗면을 따라 발이 밀려가면 얼른 되디디며 동동거리고, 어깨 아래로 벌린 팔로 비틀비틀 버틴다

const SIDES: readonly ArmSide[] = ["left", "right"];
/** 한 걸음의 폭(rad) */
const STRIDE = 0.42;
/** 박고 허우적거리는 시간 · 폴짝 뛰는 시간(초) */
const FLAIL = 0.7,
  JUMP = 0.4;
/** 눈 천사: 팔다리를 젓는 횟수 · 한 번의 길이(초) */
const STROKES = 3,
  STROKE = 0.85;
/** 눕고 나서 눈 천사가 다 되기까지(초) */
export const ANGEL = 0.25 + STROKES * STROKE;

/** 눈에 자국을 내는 부분: 뼈에서 뼈까지와 두께의 반(m) */
const PARTS = [
  // long: 소매와 신발 끝까지 늘이는 배수
  { from: "LeftArm", to: "LeftHand", wide: 0.13, long: 1.6 },
  { from: "RightArm", to: "RightHand", wide: 0.13, long: 1.6 },
  { from: "LeftUpLeg", to: "LeftFoot", wide: 0.14, long: 1.4 },
  { from: "RightUpLeg", to: "RightFoot", wide: 0.14, long: 1.4 },
  { from: "Hips", to: "neck", wide: 0.2, long: 1 },
] as const;

const way = new THREE.Vector3(),
  foot = new THREE.Vector3(),
  middle = new THREE.Vector3();

/** 눈덩이의 움직임 */
export interface Ride {
  /** 꼭대기의 자리 */
  x: number;
  y: number;
  z: number;
  /** 반지름 · 빠르기 */
  r: number;
  vx: number;
  vz: number;
}

/** 내 아바타 */
export class Hero {
  private phase = 0;
  private yaw = 0;
  private leanX = 0;
  private leanZ = 0;
  private swayX = 0;
  private swayZ = 0;
  private lastX = 0;
  private lastZ = 0;
  private flail = 9;
  private jump = 9;
  private high = 0;
  private readonly from = new THREE.Vector3();
  private readonly pressed = PARTS.map((part) => ({
    ...part,
    a: new THREE.Vector3(),
    b: new THREE.Vector3(),
  }));

  constructor(private readonly actor: Actor) {}

  reset() {
    this.phase = 0;
    this.yaw = 0;
    this.leanX = 0;
    this.leanZ = 0;
    this.high = 0;
    this.swayX = 0;
    this.swayZ = 0;
    this.lastX = 0;
    this.lastZ = 0;
    this.flail = 9;
    this.jump = 9;
    const { root } = this.actor;
    root.rotation.set(0, 0, 0);
    root.scale.setScalar(1);
  }

  /** 박았다: (nx, nz) 쪽으로 몸이 쏠린다 */
  knock(nx: number, nz: number, power: number) {
    this.flail = FLAIL * (1 - power);
    this.swayX += nx * 5 * power;
    this.swayZ += nz * 5 * power;
    if (power > 0.8) this.hop(0.24);
  }

  /** 제자리에서 폴짝 */
  hop(high: number) {
    this.jump = 0;
    this.high = high;
  }

  /** 눈덩이 위에서 버틴다 */
  ride(dt: number, time: number, on: Ride) {
    const { root } = this.actor;
    this.flail += dt;
    this.jump += dt;
    const speed = Math.hypot(on.vx, on.vz),
      hopped = this.jump / JUMP,
      arc = Math.min(1, hopped) * Math.PI,
      lift = this.jump < JUMP ? Math.sin(arc) * this.high * LIVELY : 0;
    // 얼굴은 늘 이쪽을 본다: 다가올 때는 가는 쪽으로, 멀어질 때는 등 뒤로 구르며
    const along = speed > 0.3 ? on.vz / speed : 0,
      across = speed > 0.3 ? on.vx / speed : 0,
      toward = along * 1.5 + 0.8,
      facing = clamp(toward, -0.7, 1),
      wanted = across * facing * 0.95;
    this.yaw += (wanted - this.yaw) * ease(7, dt);
    this.balance(dt, on);
    root.position.set(on.x, on.y, on.z);
    root.rotation.set(0, this.yaw, 0);
    // 빨라질수록 발이 바빠진다
    const quick = 0.7 + speed * 0.75,
      pace = Math.min(3.4, quick),
      share = speed / 2.2,
      moving = clamp(share, 0, 1),
      still = 0.12 + moving * 0.88;
    this.phase += dt * pace;
    const cos = Math.cos(this.yaw),
      sin = Math.sin(this.yaw),
      side = (across * cos - along * sin) * still,
      ahead = (across * sin + along * cos) * still;
    this.pose(time, on.r, { side, ahead, still, lift });
  }

  /** 옛 눈덩이에서 새 눈덩이로 건너뛴다. t: 0..1, isSpun: 한 바퀴 돈다 */
  leap(from: THREE.Vector3, to: THREE.Vector3, t: number, isSpun: boolean) {
    const { root, rig } = this.actor,
      arc = t * Math.PI,
      high = Math.sin(arc),
      isTurning = isSpun && !REDUCED_MOTION,
      spin = isTurning ? THREE.MathUtils.smoothstep(t, 0.1, 0.9) * Math.PI * 2 : 0;
    root.position.lerpVectors(from, to, t);
    root.position.y += high * 1.05;
    root.rotation.set(0, spin, 0);
    this.yaw = 0;
    if (!rig) return;
    const tuck = high * 0.5,
      otherTuck = tuck * 0.7,
      knee = -tuck * 1.5,
      otherKnee = -tuck * 1.2,
      bow = -0.06 * high;
    rig.hold.position.set(0, 0, 0);
    this.body(rig, bow, 0);
    poseBone(rig, "LeftUpLeg", tuck, 0.16);
    poseBone(rig, "RightUpLeg", otherTuck, -0.16);
    poseBone(rig, "LeftLeg", knee, 0);
    poseBone(rig, "RightLeg", otherKnee, 0);
    poseBone(rig, "LeftFoot", 0, 0);
    poseBone(rig, "RightFoot", 0, 0);
    this.arms(rig, -0.08, 0, 0);
  }

  /** 끝: from 에서 to 로 뛰어 벌렁 눕고, 팔다리를 저어 눈 천사를 만든다. 젓는 정도(-1..1)를 돌려준다 */
  rest(from: THREE.Vector3, to: THREE.Vector3, t: number): number {
    const { root, rig } = this.actor;
    this.from.copy(from);
    flop(root, rig, { from: this.from, to }, t);
    const lain = t - FLOPPED - 0.25;
    if (!rig || lain <= 0) return 0;
    const share = lain / 0.3,
      eased = Math.min(1, share),
      strokes = lain / STROKE,
      stroked = Math.min(STROKES, strokes),
      beat = stroked * Math.PI * 2,
      // 다 젓고 나면 팔다리를 모아 제 자국을 보여 준다
      wave = -Math.cos(beat),
      // 한 번 저을 때마다 더 넓게 쓴다
      nth = Math.floor(stroked) + 1,
      round = Math.min(STROKES, nth),
      swing = ((1 + wave) / 2) * (0.4 + round * 0.2),
      open = 0.08 + swing * 0.5,
      apart = 0.16 + (open - 0.16) * eased;
    poseBone(rig, "LeftUpLeg", 0.09, apart);
    poseBone(rig, "RightUpLeg", 0.09, -apart);
    root.updateMatrixWorld(true);
    const swept = -0.45 + swing * 1.25,
      angle = -0.35 + (swept + 0.35) * eased,
      y = Math.sin(angle),
      reach = Math.cos(angle);
    for (const side of SIDES) {
      const x = side === "left" ? reach : -reach;
      way.set(x, y, -0.02);
      pointArm(rig, side, way, 0.08);
    }
    followHand(rig);
    return wave;
  }

  /** 누운 몸이 눈에 닿은 부분들 */
  limbs(): readonly Limb[] {
    const { rig } = this.actor;
    if (!rig) return [];
    for (const limb of this.pressed) {
      const from = rig.B[limb.from],
        to = rig.B[limb.to];
      if (from) limb.a.setFromMatrixPosition(from.matrixWorld);
      if (to) limb.b.setFromMatrixPosition(to.matrixWorld);
      limb.b.lerpVectors(limb.a, limb.b, limb.long);
    }
    return this.pressed;
  }

  /* ─── 내부 ─────────────────────────── */

  // 윗몸은 용수철처럼 쏠렸다 돌아온다: 눈덩이가 튀어 나가면 뒤로, 멈추면 앞으로
  private balance(dt: number, on: Ride) {
    if (REDUCED_MOTION) {
      this.leanX = 0;
      this.leanZ = 0;
      return;
    }
    const safe = Math.max(dt, 0.004),
      pullX = (on.vx - this.lastX) / safe,
      pullZ = (on.vz - this.lastZ) / safe;
    this.lastX = on.vx;
    this.lastZ = on.vz;
    const backX = -pullX * 0.03,
      backZ = -pullZ * 0.03,
      aimX = clamp(backX, -0.32, 0.32),
      aimZ = clamp(backZ, -0.32, 0.32),
      drag = 1 - ease(6, dt);
    this.swayX = (this.swayX + (aimX - this.leanX) * 70 * dt) * drag;
    this.swayZ = (this.swayZ + (aimZ - this.leanZ) * 70 * dt) * drag;
    const nextX = this.leanX + this.swayX * dt,
      nextZ = this.leanZ + this.swayZ * dt;
    this.leanX = clamp(nextX, -0.42, 0.42);
    this.leanZ = clamp(nextZ, -0.42, 0.42);
  }

  private pose(
    time: number,
    r: number,
    walk: { side: number; ahead: number; still: number; lift: number },
  ) {
    const { rig } = this.actor;
    if (!rig) return;
    const cos = Math.cos(this.yaw),
      sin = Math.sin(this.yaw),
      // 세계의 쏠림을 몸 기준으로
      leanSide = this.leanX * cos - this.leanZ * sin,
      leanAhead = this.leanX * sin + this.leanZ * cos,
      rock = time * 5.2,
      wobble = REDUCED_MOTION ? 0 : Math.sin(rock) * 0.06 * walk.still;
    const tipped = leanSide + wobble;
    this.body(rig, -leanAhead, tipped);
    // 작은 눈덩이에서는 종종걸음
    const roomy = r + 0.25,
      reach = STRIDE * clamp(roomy, 0.65, 1.1);
    for (const side of SIDES) {
      const isLeft = side === "left",
        name = isLeft ? "Left" : "Right",
        turn = isLeft ? this.phase : this.phase + 0.5,
        part = turn - Math.floor(turn),
        isDown = part < 0.5,
        // 디딘 발은 윗면과 같이 밀려가고, 뜬 발은 되돌아온다
        gone = isDown ? part * 4 - 1 : 3 - part * 4,
        airPhase = (part - 0.5) * 2 * Math.PI,
        air = isDown ? 0 : Math.sin(airPhase) * (0.25 + walk.still * 0.75),
        spread = isLeft ? 0.17 : -0.17,
        swing = gone * walk.ahead * reach,
        thigh = 0.14 + swing + air * 0.5,
        knee = -0.28 - air * 1.05,
        lateral = spread + gone * walk.side * reach * 0.6,
        slope = (swing * 0.5) / Math.max(0.5, r),
        ankle = -(thigh + knee) - slope;
      poseBone(rig, `${name}UpLeg`, thigh, lateral);
      poseBone(rig, `${name}Leg`, knee, 0);
      poseBone(rig, `${name}Foot`, ankle, -lateral);
    }
    this.stand(rig, r, walk.lift);
    const left = 1 - this.flail / FLAIL,
      wild = Math.max(0, left),
      wildPhase = time * 26,
      seesaw = leanSide * 1.1,
      tilt = clamp(seesaw, -0.3, 0.3) + wobble * 2.4,
      flap = REDUCED_MOTION ? 0 : Math.sin(wildPhase) * wild * 0.3;
    this.arms(rig, -0.3, tilt, flap);
  }

  // 두 발 가운데 낮은 발이 둥근 윗면에 딱 닿게 몸의 높이를 맞춘다
  private stand(rig: Rig, r: number, lift: number) {
    const { hold, tiltG } = rig;
    hold.position.set(0, 0, 0);
    hold.updateWorldMatrix(true, true);
    tiltG.getWorldPosition(middle);
    let lowest = Infinity;
    for (const name of ["LeftFoot", "RightFoot"]) {
      const bone = rig.B[name];
      if (!bone) continue;
      foot.setFromMatrixPosition(bone.matrixWorld);
      const dx = foot.x - middle.x,
        dz = foot.z - middle.z,
        squared = r * r - dx * dx - dz * dz,
        inside = Math.max(0, squared),
        drop = Math.sqrt(inside) - r,
        height = foot.y - middle.y - drop;
      lowest = Math.min(lowest, height);
    }
    if (Number.isFinite(lowest)) hold.position.y = rig.sole - BODY_CENTER - lowest + lift;
    hold.updateWorldMatrix(true, true);
  }

  private body(rig: Rig, ahead: number, side: number) {
    const tip = side * rig.faceDir,
      hipAhead = ahead * 0.15,
      hipSide = tip * 0.15,
      chestAhead = ahead * 0.85,
      chestSide = tip * 0.8,
      // 고개는 거꾸로 세워 얼굴이 카메라를 본다
      headAhead = -ahead * 0.5 + (rig.worn.hat ? 0.46 : 0.26),
      headSide = -tip * 0.6;
    poseBone(rig, "Hips", hipAhead, hipSide, 0);
    poseBone(rig, "Spine01", chestAhead, chestSide, 0);
    poseBone(rig, "neck", 0, 0);
    poseBone(rig, "Head", headAhead, headSide);
  }

  // 두 팔을 어깨 아래로 벌린다. tilt: 시소처럼 한쪽이 오르고 한쪽이 내린다, wild: 허우적
  private arms(rig: Rig, low: number, tilt: number, wild: number) {
    this.actor.root.updateMatrixWorld(true);
    const front = 0.1 + wild * 0.6;
    for (const side of SIDES) {
      const out = side === "left" ? 1 : -1,
        wanted = low + (tilt + wild) * out,
        y = clamp(wanted, -0.75, -0.04);
      way.set(out, y, front);
      pointArm(rig, side, way, 0.12);
    }
    followHand(rig);
    if (rig.worn.hand) rig.worn.hand.visible = false;
  }
}
