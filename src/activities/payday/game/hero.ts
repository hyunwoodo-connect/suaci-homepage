import type * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig } from "@/lib/avatar/rig-body";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";

import { Piggy } from "./piggy";
import { CATCH_Y } from "./rules";

// 받는 사람: 내 아바타가 돼지저금통을 머리에 이고 두 팔로 붙든 채 좌우로 종종걸음을 친다.
// 동전이 들어오면 무릎이 움찔하고, 고지서를 맞으면 휘청이고, 다 모으면 폴짝거린다

/** 이번 프레임 */
export interface HeroFrame {
  dt: number;
  /** 가로 자리(m) */
  x: number;
  /** 휘청이는 중인가 */
  isDazed: boolean;
  /** 깨고 나서 폴짝거린다 */
  isCheering: boolean;
  /** 끝 장면: 빈 저금통을 거꾸로 뒤집은 정도(0..1)와 터는 손짓(-1..1) */
  flip: number;
  shake: number;
  /** 끝 장면: 어이없어 웃는 정도(0..1) */
  laugh: number;
}

/** 머리 꼭대기의 높이(m) — 아바타의 키 */
const HEAD_TOP = 1.5;

/** 내 아바타와 저금통 */
export class Hero {
  readonly root: THREE.Group;
  readonly piggy = new Piggy();
  private readonly tilt: THREE.Group;
  private time = 0;
  private stride = 0;
  private lastX = 0;
  /** 달리는 쪽과 세기(-1..1), 바쁜 정도(0..1) */
  private lean = 0;
  private busy = 0;
  private daze = 0;
  private cheer = 0;
  /** 무릎이 눌린 정도와 그 빠르기 */
  private dip = 0;
  private dipSpeed = 0;

  constructor(private readonly actor: Actor) {
    this.root = actor.root;
    this.tilt = actor.tilt;
  }

  /** 동전이 들어온 무게로 무릎이 움찔한다 */
  bear(power: number) {
    this.dipSpeed += power * 1.5;
    this.piggy.gulp(power);
  }

  /** 고지서를 맞았다 */
  flinch() {
    this.dipSpeed += 2.2;
    this.piggy.flinch();
  }

  /** 자리를 바로 옮긴다(판을 새로 시작할 때 — 달려온 것으로 치지 않는다) */
  jump(x: number) {
    this.lastX = x;
    this.lean = 0;
    this.busy = 0;
    this.daze = 0;
    this.cheer = 0;
  }

  update({ dt, x, isDazed, isCheering, flip, shake, laugh }: HeroFrame) {
    this.time += dt;
    const moved = x - this.lastX,
      speed = dt > 0 ? moved / dt : 0;
    this.lastX = x;
    const drive = speed / 4.5,
      capped = Math.min(1, drive),
      pull = Math.max(-1, capped),
      pace = Math.abs(speed) / 2.4,
      hurry = Math.min(1, pace);
    this.lean += (pull - this.lean) * ease(14, dt);
    this.busy += (hurry - this.busy) * ease(10, dt);
    this.daze += (Number(isDazed) - this.daze) * ease(12, dt);
    this.cheer += (Number(isCheering) - this.cheer) * ease(6, dt);
    this.dipSpeed += (-this.dip * 200 - this.dipSpeed * 15) * dt;
    this.dip += this.dipSpeed * dt;
    this.stride += Math.abs(moved) * 9.5 + this.busy * dt * 4;
    const hopBeat = this.time * 8.5,
      reelBeat = this.time * 19,
      hopWave = Math.sin(hopBeat),
      stepWave = Math.sin(this.stride);
    const hop = Math.abs(hopWave) * 0.16 * this.cheer,
      bounce = Math.abs(stepWave) * 0.035 * this.busy,
      reel = Math.sin(reelBeat) * this.daze;
    // 웃음: 어깨가 들썩인다
    const gigglePhase = this.time * 17,
      giggleWave = Math.sin(gigglePhase),
      giggle = Math.abs(giggleWave) * 0.035 * laugh;
    const lift = hop + bounce + giggle - this.dip * 0.45;
    this.root.position.set(x, 0, 0);
    this.root.rotation.y = this.lean * 0.85 + reel * 0.25;
    this.tilt.position.y = BODY_CENTER + lift;
    this.tilt.scale.y = 1 - Math.max(-0.08, this.dip) * 0.3;
    this.tilt.rotation.z = -this.lean * 0.17 + reel * 0.1;
    this.tilt.rotation.x = -this.daze * 0.16;
    // 저금통은 머리 위에 얹혀 있다 — 입구가 판정의 높이(CATCH_Y)에 온다
    const seat = CATCH_Y - this.piggy.tall + lift * 0.9 + flip * 0.16;
    const seatX = x + this.lean * 0.05 + reel * 0.05;
    this.piggy.root.position.set(seatX, seat, 0.03);
    this.piggy.update(dt, this.lean, flip, shake);
    const { rig } = this.actor;
    if (!rig) return;
    this.actor.hideBoard();
    this.pose(rig, { flip, shake, laugh });
  }

  dispose() {
    this.piggy.root.removeFromParent();
    this.actor.dispose();
  }

  /** 머리 위(말풍선이 붙는 자리)의 높이(m) */
  get top(): number {
    return HEAD_TOP + this.piggy.tall;
  }

  /* ─── 내부 ─────────────────────────── */

  private pose(rig: Rig, { flip, shake, laugh }: Pick<HeroFrame, "flip" | "shake" | "laugh">) {
    const { leftDir } = rig;
    const { busy, daze, time } = this;
    const breathBeat = time * 2.2,
      step = Math.sin(this.stride) * busy,
      breath = Math.sin(breathBeat) * 0.03;
    const squat = Math.max(0, this.dip) * 1.5 + 0.06 + busy * 0.14 + daze * 0.2;
    const sway = breath * 0.4,
      spine = 0.05 + breath - daze * 0.2;
    poseBone(rig, "Hips", sway, 0);
    poseBone(rig, "Spine01", spine, 0);
    poseBone(rig, "neck", 0.08, 0);
    // 위를 올려다보며 받는다. 털 때는 저금통 속을 들여다보고, 웃을 때는 고개를 젖히고 절레절레 흔든다
    const gaze = 0.2 + breath + daze * 0.25 + flip * 0.12 + laugh * 0.3;
    const bobBeat = time * 9,
      noBeat = time * 7,
      no = Math.sin(noBeat) * 0.3 * laugh,
      bob = Math.sin(bobBeat) * 0.05 * busy + no,
      pace = step * 0.7,
      spread = 0.09 + busy * 0.07 + daze * 0.12;
    poseBone(rig, "Head", gaze, bob);
    this.poseLegs(rig, squat, pace, spread);
    // 두 팔을 머리 위로 올려 저금통의 옆구리를 붙든다
    const dazeBeat = time * 23,
      wobble = Math.sin(dazeBeat) * 0.06 * daze + shake * 0.12;
    const raise = (-1.5 + wobble) * leftDir,
      lower = -raise,
      bend = 0.42 * leftDir,
      unbend = -bend;
    poseBone(rig, "LeftArm", 0.1, raise);
    poseBone(rig, "RightArm", 0.1, lower);
    poseBone(rig, "LeftForeArm", 0, unbend);
    poseBone(rig, "RightForeArm", 0, bend);
    followHand(rig);
  }

  // 무릎을 굽히고(squat) 두 다리를 번갈아 내딛는다(step). spread: 벌린 각
  private poseLegs(rig: Rig, squat: number, step: number, spread: number) {
    const right = spread * rig.leftDir,
      left = -right;
    const leftThigh = squat + step,
      rightThigh = squat - step;
    poseBone(rig, "LeftUpLeg", leftThigh, left);
    poseBone(rig, "RightUpLeg", rightThigh, right);
    // 뒤로 간 다리만 무릎이 더 접힌다
    const kick = step * 1.45,
      leftKnee = Math.min(0, kick) - squat * 1.9,
      rightKnee = Math.min(0, -kick) - squat * 1.9;
    poseBone(rig, "LeftLeg", leftKnee, 0);
    poseBone(rig, "RightLeg", rightKnee, 0);
    const ankle = squat * 0.9;
    poseBone(rig, "LeftFoot", ankle, 0);
    poseBone(rig, "RightFoot", ankle, 0);
  }
}
