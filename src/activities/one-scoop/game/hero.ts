import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig } from "@/lib/avatar/rig-body";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";

import { CONE_LENGTH, createCone } from "./cone";
import { wave } from "./noise";
import { RIM } from "./towerView";

// 콘을 든 사람: 내 아바타가 커다란 와플콘을 머리 위로 이고 있다. 탑이 휘면 그쪽으로 종종걸음을 치고,
// 스쿱이 얹힐 때마다 무릎이 움찔한다

/** 이번 프레임 */
export interface HeroFrame {
  dt: number;
  /** 탑이 쏠린 쪽과 정도(-1..1) */
  lean: number;
  /** 무너질 듯한 정도(0..1) */
  panic: number;
  isWon: boolean;
  /** 머리에 스쿱을 맞았다 */
  hasHat: boolean;
}

/** 내 아바타와 콘 */
export class Hero {
  readonly root: THREE.Group;
  readonly cone = createCone();
  private readonly tilt: THREE.Group;
  private time = 0;
  private stride = 0;
  private hurry = 0;
  private cheer = 0;
  private drift = 0;
  private hat = 0;
  /** 무릎이 눌린 정도와 빠르기 */
  private dip = 0;
  private dipSpeed = 0;

  constructor(private readonly actor: Actor) {
    this.root = actor.root;
    this.tilt = actor.tilt;
  }

  /** 스쿱이 얹힌 무게로 무릎이 움찔한다 */
  bear(power: number) {
    this.dipSpeed += power * 1.6;
  }

  /** 머리의 가로 자리(m) */
  get headX(): number {
    return this.root.position.x;
  }

  update({ dt, lean, panic, isWon, hasHat }: HeroFrame) {
    this.time += dt;
    this.hurry += (panic - this.hurry) * ease(8, dt);
    this.cheer += (Number(isWon) - this.cheer) * ease(5, dt);
    this.hat += (Number(hasHat) - this.hat) * ease(12, dt);
    this.dipSpeed += (-this.dip * 190 - this.dipSpeed * 14) * dt;
    this.dip += this.dipSpeed * dt;
    // 탑이 쏠리는 쪽으로 발을 옮겨 받친다
    const wanted = lean * 0.2 + wave(this.time, 5.5) * 0.09 * this.hurry;
    const before = this.drift;
    this.drift += (wanted - this.drift) * ease(7, dt);
    const shifted = this.drift - before;
    const moved = Math.abs(shifted);
    this.stride += moved * 26 + this.hurry * dt * 17;
    this.root.position.x = this.drift;
    this.placeCone(lean);
    const { rig } = this.actor;
    if (!rig) return;
    this.actor.hideBoard();
    const hop = wave(this.time, 8);
    const jump = Math.abs(hop) * 0.1 * this.cheer;
    this.tilt.position.y = BODY_CENTER - this.dip * 0.5 + jump;
    this.tilt.scale.y = 1 - Math.max(-0.08, this.dip) * 0.35;
    this.root.rotation.y = wave(this.time, 0.8) * 0.06 + lean * 0.2;
    this.tilt.rotation.z = -lean * 0.1 - wave(this.time, 5.5) * 0.05 * this.hurry;
    const speed = dt > 0 ? moved / dt : 0;
    this.pose(rig, speed);
  }

  dispose() {
    this.cone.traverse((c) => {
      if (!(c instanceof THREE.Mesh)) return;
      c.geometry.dispose();
      const material = c.material as THREE.MeshStandardMaterial;
      material.map?.dispose();
      material.dispose();
    });
    this.actor.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 콘의 입구는 탑 밑에 가만히 있고, 손에 쥔 끝이 몸을 따라간다
  private placeCone(lean: number) {
    this.cone.position.set(0, RIM, 0);
    const wanted = this.drift / CONE_LENGTH,
      reach = THREE.MathUtils.clamp(wanted, -0.4, 0.4);
    this.cone.rotation.z = Math.asin(reach) - lean * 0.02;
  }

  private pose(rig: Rig, speed: number) {
    const { leftDir } = rig;
    const rush = this.hurry + speed * 0.9;
    const busy = Math.min(1, rush);
    const step = Math.sin(this.stride) * busy,
      breath = wave(this.time, 2.1) * 0.03;
    const squat = Math.max(0, this.dip) * 1.6 + 0.08 + busy * 0.12;
    const sit = breath * 0.4,
      chest = 0.06 + breath;
    poseBone(rig, "Hips", sit, 0);
    poseBone(rig, "Spine01", chest, 0);
    poseBone(rig, "neck", 0.1, 0);
    // 위를 올려다보다가, 머리에 맞으면 푹 숙인다
    const gaze = 0.16 - this.hat * 0.4 + breath,
      shakeHead = wave(this.time, 9) * 0.05 * busy;
    poseBone(rig, "Head", gaze, shakeHead);
    const swing = step * 0.55,
      spread = 0.1 + busy * 0.1;
    this.poseLegs(rig, squat, swing, spread);
    // 두 팔을 머리 위로 모아 똬리를 붙든다
    const shake = wave(this.time, 21) * 0.05 * this.hurry;
    const raise = (-1.62 + shake) * leftDir,
      lower = -raise,
      bend = 0.5 * leftDir,
      unbend = -bend;
    poseBone(rig, "LeftArm", 0.12, raise);
    poseBone(rig, "RightArm", 0.12, lower);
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
