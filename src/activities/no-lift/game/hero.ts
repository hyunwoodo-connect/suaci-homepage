import * as THREE from "three";

import type { ArmSide } from "@/lib/avatar/rig-arm";
import { pointArm } from "@/lib/avatar/rig-arm";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

// 튀어 오르는 사람: 밟으면 납작해졌다 쭉 늘어나고, 꼭대기에서 팔을 펴고, 떨어지며 다리를 모은다.
// 가운데를 밟으면 한 바퀴 돈다. 팔은 어깨 위로 들지 않는다. 다 오르면 옆으로 돌아 침대에 뒤로 벌렁 눕는다

/** 몸의 크기 — 디딜 것 사이에 서도 머리가 닿지 않는다 */
const SIZE = 0.72;
/** 끝: 침대에서 한 번 더 튀고(초) 돌아서고 넘어간다 */
export const REST = { hop: 0.55, turn: 0.35, fall: 0.5, high: 0.55, x: 0.02 } as const;
/** 뒤로 넘어가는 각(rad): 머리가 베개에 얹히게 다 눕지는 않는다 */
const LIE = Math.PI / 2 - 0.12;
/** 누웠다(초) */
export const LAID = REST.hop + REST.turn + REST.fall;
const SIDES: readonly ArmSide[] = ["left", "right"],
  /** 팔의 자리: 솟을 때 · 꼭대기 · 떨어질 때 · 누웠을 때 */
  RISE = new THREE.Vector3(0.36, -0.92, 0.12),
  OPEN = new THREE.Vector3(1, -0.12, 0.22),
  DROP = new THREE.Vector3(0.95, 0, 0.1),
  FLAT = new THREE.Vector3(0.94, -0.34, -0.04);

/** 이번 프레임의 몸 */
export interface HeroFrame {
  x: number;
  y: number;
  z: number;
  vy: number;
  /** 좌우 빠르기(m/s) */
  run: number;
  dt: number;
  time: number;
  /** 바람(m/s, 오른쪽이 +) */
  wind: number;
  /** 다 오른 뒤 지난 시간(초). 오르는 중이면 -1 */
  rested: number;
}

/** 내 아바타의 몸짓 */
export class Hero {
  readonly root: THREE.Group;
  private readonly tilt: THREE.Group;
  private squash = 0;
  private squashSpeed = 0;
  private spin = 0;
  private lean = 0;
  /** 가운데를 밟고 솟는 몸짓(1 → 0) · 버둥거림(1 → 0) · 가는 쪽으로 돌린 몸(rad) */
  private star = 0;
  private panic = 0;
  private turn = 0;
  private fromX = 0;
  private readonly way = new THREE.Vector3();

  constructor(private readonly actor: Actor) {
    this.root = actor.root;
    this.tilt = actor.tilt;
    this.root.scale.setScalar(SIZE);
  }

  reset() {
    this.squash = 0;
    this.squashSpeed = 0;
    this.spin = 0;
    this.lean = 0;
    this.root.rotation.set(0, 0, 0);
  }

  /** 밟았다: 세게 떨어질수록 납작해진다. isSpin: 높이 튀어 한 바퀴 돈다, isTucked: 가운데를 밟아 무릎을 모았다 활짝 편다 */
  land(drop: number, isSpin: boolean, isTucked: boolean) {
    const force = 0.7 + drop * 0.12,
      power = Math.min(1.35, force);
    this.squashSpeed = -power * 7.5;
    if (isSpin && !REDUCED_MOTION) this.spin = Math.PI * 2;
    this.star = isTucked ? 1 : 0;
    this.panic = 0;
  }

  /** 헛디뎠다: 잠깐 버둥거린다 */
  slip() {
    this.panic = 1;
  }

  /** 다 올랐다: 여기서부터 침대 가운데로 옮겨 간다 */
  arrive(x: number) {
    this.fromX = x;
    this.spin = 0;
  }

  update(frame: HeroFrame) {
    const { dt, rested, vy } = frame;
    const pull = -this.squash * 240 - this.squashSpeed * 13;
    this.squashSpeed += pull * dt;
    this.squash += this.squashSpeed * dt;
    const spun = this.spin - dt * 11;
    this.spin = Math.max(0, spun);
    const pushed = -frame.run * 0.075 - frame.wind * 0.22,
      leaning = THREE.MathUtils.clamp(pushed, -0.3, 0.3),
      aside = frame.run * 0.16,
      facing = THREE.MathUtils.clamp(aside, -0.5, 0.5);
    const turnFade = -9 * dt,
      turnRate = 1 - Math.exp(turnFade);
    this.turn += (facing - this.turn) * turnRate;
    const star = this.star - dt * 1.05;
    this.star = Math.max(0, star);
    const panic = this.panic - dt * 1.1;
    this.panic = Math.max(0, panic);
    const leanFade = -10 * dt,
      leanRate = 1 - Math.exp(leanFade);
    this.lean += (leaning - this.lean) * leanRate;
    if (rested >= 0) this.rest(frame);
    else {
      this.root.position.set(frame.x, frame.y, frame.z);
      const yaw = this.spin + this.turn;
      this.root.rotation.set(0, yaw, this.lean);
    }
    const stretched = 1 + this.squash,
      tall = THREE.MathUtils.clamp(stretched, 0.66, 1.2),
      wide = 1 / Math.sqrt(tall);
    const across = SIZE * wide,
      upright = SIZE * tall;
    this.root.scale.set(across, upright, across);
    this.pose(vy, rested, frame.time);
  }

  /* ─── 내부 ─────────────────────────── */

  // 침대에서 한 번 더 튀며 가운데로 → 옆으로 돌고 → 뒤로 넘어가 통 튄다
  private rest(frame: HeroFrame) {
    const { rested, y, z } = frame,
      hopped = rested / REST.hop,
      along = THREE.MathUtils.clamp(hopped, 0, 1),
      arc = along * Math.PI,
      lift = Math.sin(arc) * REST.high,
      turnFrom = REST.hop * 0.5,
      turnTo = REST.hop + REST.turn,
      turned = THREE.MathUtils.smoothstep(rested, turnFrom, turnTo),
      falling = (rested - REST.hop - REST.turn) / REST.fall,
      fell = THREE.MathUtils.clamp(falling, 0, 1),
      settled = (rested - LAID) / 0.45,
      after = THREE.MathUtils.clamp(settled, 0, 1),
      swing = after * Math.PI,
      rebound = REDUCED_MOTION ? 0 : Math.sin(swing) * (1 - after) * 0.16,
      laid = fell ** 2.2 - rebound,
      x = THREE.MathUtils.lerp(this.fromX, -REST.x, along);
    const height = y + lift + laid * 0.075;
    this.root.position.set(x, height, z);
    // 머리가 베개(+x) 쪽으로 눕는다: 왼쪽을 보고 서서 뒤로 넘어간다
    this.root.rotation.set(0, 0, 0);
    const aside = -turned * (Math.PI / 2 - 0.18);
    this.root.rotateY(aside);
    const back = -laid * LIE;
    this.root.rotateX(back);
  }

  private pose(vy: number, rested: number, time: number) {
    const rig = this.actor.rig;
    if (!rig) return;
    const isResting = rested >= 0,
      falling = (rested - REST.hop - REST.turn) / REST.fall,
      laid = THREE.MathUtils.clamp(falling, 0, 1),
      climbing = vy / 6,
      up = isResting ? 0 : THREE.MathUtils.clamp(climbing, 0, 1),
      dropping = -vy / 6,
      down = isResting ? 0 : THREE.MathUtils.clamp(dropping, 0, 1),
      starPhase = this.star * Math.PI,
      // 활짝 펴는 것은 다 솟은 꼭대기에서
      burst = Math.sin(starPhase) * (isResting ? 0 : 1 - up),
      knees = this.star > 0.72 ? (this.star - 0.72) / 0.28 : 0,
      fright = isResting ? 0 : this.panic,
      flapPhase = time * 22,
      flap = Math.sin(flapPhase) * (0.1 * down + 0.42 * fright),
      lollPhase = time * 1.7,
      loll = Math.sin(lollPhase) * 0.1 * laid,
      breathPhase = time * 2.2,
      breath = Math.sin(breathPhase) * 0.035 * laid;
    poseBone(rig, "Hips", 0, 0);
    const spine = -0.06 * up + 0.08 * down + breath;
    poseBone(rig, "Spine01", spine, 0);
    poseBone(rig, "neck", 0, 0);
    // 솟을 때는 위를, 떨어질 때는 발밑을 본다
    const nod = -0.16 * up + 0.2 * down - laid * 0.05;
    poseBone(rig, "Head", nod, loll);
    const tuck = down * 0.5,
      trail = up * 0.16,
      apart = 0.06 + down * 0.1 + laid * 0.1 + burst * 0.42,
      pedalPhase = time * 19,
      pedal = Math.sin(pedalPhase) * 0.6 * fright,
      kickPhase = time * 5,
      kick = Math.sin(kickPhase) * 0.07 * laid;
    const leftThigh = laid * 0.17 - tuck + trail - knees * 0.9 + pedal + Math.max(0, kick);
    poseBone(rig, "LeftUpLeg", leftThigh, apart);
    poseBone(
      rig,
      "RightUpLeg",
      laid * 0.17 - tuck * 0.55 - trail - knees * 0.9 - pedal + Math.max(0, -kick),
      -apart,
    );
    const leftKnee = tuck * 1.5 + trail + knees * 1.3;
    poseBone(rig, "LeftLeg", leftKnee, 0);
    const rightKnee = tuck * 0.9 + trail * 1.6 + knees * 1.3;
    poseBone(rig, "RightLeg", rightKnee, 0);
    this.tilt.updateMatrixWorld(true);
    this.root.updateMatrixWorld(true);
    for (const side of SIDES) {
      const sign = side === "left" ? 1 : -1;
      this.way.copy(OPEN).lerp(RISE, up).lerp(DROP, down).lerp(OPEN, burst).lerp(FLAT, laid);
      // 버둥거릴 때는 두 팔이 엇갈려 퍼덕인다
      this.way.y += fright > 0 ? flap * sign : flap;
      this.way.x *= sign;
      pointArm(rig, side, this.way, 0.12);
    }
    followHand(rig);
    // 손에 든 것은 두고 온다(팔을 펴고 도는 몸에 걸린다)
    const bag = rig.worn.hand;
    if (bag) bag.visible = false;
  }
}
