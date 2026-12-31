import * as THREE from "three";

import { danceFrame, stepOf } from "@/lib/avatar/dance";
import type { ArmSide } from "@/lib/avatar/rig-arm";
import { pointArm } from "@/lib/avatar/rig-arm";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";

// 만원 열차의 나: 가는 쪽을 보고 종종걸음 치고, 끼면 홀쭉하게 늘어나고, 빠져나오면 통 하고 돌아온다

const SIZE = 0.78;
const SIDES: readonly ArmSide[] = ["left", "right"],
  LOOSE = new THREE.Vector3(0.62, -0.72, 0.1),
  WIDE = new THREE.Vector3(1, -0.18, 0.1);

/** 내 아바타의 몸짓 */
export class Hero {
  private face = Math.PI;
  private pace = 0;
  private stride = 0;
  private thin = 0;
  private thinSpeed = 0;
  private readonly way = new THREE.Vector3();

  constructor(private readonly actor: Actor) {}

  reset() {
    this.face = Math.PI;
    this.pace = 0;
    this.thin = 0;
    this.thinSpeed = 0;
  }

  /** x, z: 자리, vx, vz: 빠르기, squeeze: 눌린 정도, lift: 뜬 높이, sway: 열차가 미는 힘 */
  update(
    dt: number,
    spot: { x: number; z: number; vx: number; vz: number; lift: number },
    squeeze: number,
    sway: number,
  ) {
    const { root, rig } = this.actor,
      speed = Math.hypot(spot.vx, spot.vz),
      fade = -11 * dt,
      rate = 1 - Math.exp(fade);
    if (speed > 0.25) {
      const wanted = Math.atan2(spot.vx, spot.vz),
        raw = wanted - this.face,
        turn = Math.atan2(Math.sin(raw), Math.cos(raw));
      this.face += turn * rate;
    }
    this.pace += (Math.min(1, speed / 1.6) - this.pace) * rate;
    this.stride += dt * (5 + speed * 5.5);
    // 눌리면 홀쭉, 풀리면 통 튄다
    const pull = (squeeze - this.thin) * 210 - this.thinSpeed * 14;
    this.thinSpeed += pull * dt;
    this.thin += this.thinSpeed * dt;
    const thin = Math.max(-0.4, Math.min(1.2, this.thin)),
      across = SIZE * (1 - thin * 0.2),
      tall = SIZE * (1 + thin * 0.15),
      step = Math.sin(this.stride) * this.pace;
    root.position.set(spot.x, spot.lift + Math.abs(step) * 0.045, spot.z);
    root.rotation.set(0, this.face, -sway * 0.03);
    root.scale.set(across, tall, across);
    if (!rig) return;
    rig.hold.position.set(0, 0, 0);
    poseBone(rig, "Hips", 0, 0, step * 0.12);
    poseBone(rig, "Spine01", -0.1 * this.pace, 0, -step * 0.14);
    poseBone(rig, "neck", 0, 0);
    poseBone(rig, "Head", 0.06, step * 0.05);
    const swing = step * 0.62;
    poseBone(rig, "LeftUpLeg", swing, 0.05);
    poseBone(rig, "RightUpLeg", -swing, -0.05);
    poseBone(rig, "LeftLeg", Math.min(0, -0.55 * step) - 0.05, 0);
    poseBone(rig, "RightLeg", Math.min(0, 0.55 * step) - 0.05, 0);
    poseBone(rig, "LeftFoot", 0, 0);
    poseBone(rig, "RightFoot", 0, 0);
    root.updateMatrixWorld(true);
    const open = Math.min(1, spot.lift * 4 + Math.max(0, -thin) * 2);
    for (const side of SIDES) {
      const sign = side === "left" ? 1 : -1;
      this.way.copy(LOOSE).lerp(WIDE, open);
      this.way.x *= sign * (1 - Math.max(0, thin) * 0.5);
      this.way.z += -step * sign * 0.5;
      pointArm(rig, side, this.way, 0.2);
    }
    followHand(rig);
    if (rig.worn.hand) rig.worn.hand.visible = false;
  }

  /** 집 앞에서 춤춘다. beats: 박자, lift: 뜬 높이 */
  cheer(dt: number, x: number, z: number, beats: number, lift: number) {
    const { root, rig } = this.actor,
      fade = -7 * dt,
      raw = -this.face,
      turn = Math.atan2(Math.sin(raw), Math.cos(raw));
    this.face += turn * (1 - Math.exp(fade));
    root.position.set(x, 0, z);
    root.rotation.set(0, this.face, 0);
    root.scale.setScalar(1);
    if (!rig) return;
    danceFrame(rig, stepOf("sway", beats), -BODY_CENTER, lift);
    root.scale.setScalar(SIZE);
    if (rig.worn.hand) rig.worn.hand.visible = false;
  }
}
