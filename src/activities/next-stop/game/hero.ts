import * as THREE from "three";

import { danceFrame, stepOf } from "@/lib/avatar/dance";
import type { ArmSide } from "@/lib/avatar/rig-arm";
import { pointArm } from "@/lib/avatar/rig-arm";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";

import { shortest } from "./angle";

// 만원 열차의 나: 가는 쪽을 보고 종종걸음 치고, 끼면 홀쭉하게 늘어나고, 빠져나오면 통 하고 돌아온다

const SIZE = 0.84;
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
    daze = 0,
    slip = 0,
  ) {
    const { root, rig } = this.actor,
      speed = Math.hypot(spot.vx, spot.vz),
      fade = -11 * dt,
      rate = 1 - Math.exp(fade);
    if (speed > 0.25) {
      // 튕길 때는 뒤로 밀려도 앞을 본다
      const back = daze > 0 ? Math.PI : 0,
        wanted = Math.atan2(spot.vx, spot.vz) + back,
        raw = wanted - this.face,
        turn = shortest(raw);
      this.face += turn * rate;
    }
    const share = speed / 1.6,
      brisk = Math.min(1, share);
    this.pace += (brisk - this.pace) * rate;
    this.stride += dt * (5 + speed * 5.5);
    // 눌리면 홀쭉, 풀리면 통 튄다
    const pull = (squeeze - this.thin) * 210 - this.thinSpeed * 14;
    this.thinSpeed += pull * dt;
    this.thin += this.thinSpeed * dt;
    const thin = THREE.MathUtils.clamp(this.thin, -0.4, 1.2),
      across = SIZE * (1 - thin * 0.24),
      tall = SIZE * (1 + thin * 0.2),
      step = Math.sin(this.stride) * this.pace;
    const hop = spot.lift + Math.abs(step) * 0.045;
    root.position.set(spot.x, hop, spot.z);
    // 눌리면 어깨부터 비집고, 튕기면 뒤로 젖혀 휘청인다
    const edge = Math.max(0, thin) * 1.15,
      reelPhase = daze * 26,
      reel = daze > 0 ? Math.sin(reelPhase) * 0.34 : 0;
    const facing = this.face + edge;
    root.rotation.set(0, facing, 0);
    // 벽 쪽으로 갈 때는 덜 숙인다 — 머리가 좌석을 넘지 않는다
    const off = Math.abs(spot.x) - 0.6,
      sideways = Math.sin(this.face),
      toWall = Math.max(0, off) * Math.abs(sideways),
      room = 1 - toWall * 1.6,
      bow = Math.max(0, room),
      pitch = daze > 0 ? -0.55 : this.pace * (0.12 + slip * 0.16) * bow,
      roll = -sway * 0.03 + reel;
    root.rotateX(pitch);
    root.rotateZ(roll);
    root.scale.set(across, tall, across);
    if (!rig) return;
    rig.hold.position.set(0, 0, 0);
    const hipRoll = step * 0.12,
      spineBow = -0.1 * this.pace,
      spineRoll = -step * 0.14,
      headTurn = step * 0.05,
      back = -0.55 * step,
      leftKnee = Math.min(0, back) - 0.05,
      rightKnee = Math.min(0, -back) - 0.05;
    poseBone(rig, "Hips", 0, 0, hipRoll);
    poseBone(rig, "Spine01", spineBow, 0, spineRoll);
    poseBone(rig, "neck", 0, 0);
    poseBone(rig, "Head", 0.06, headTurn);
    const swing = step * 0.62;
    poseBone(rig, "LeftUpLeg", swing, 0.05);
    poseBone(rig, "RightUpLeg", -swing, -0.05);
    poseBone(rig, "LeftLeg", leftKnee, 0);
    poseBone(rig, "RightLeg", rightKnee, 0);
    poseBone(rig, "LeftFoot", 0, 0);
    poseBone(rig, "RightFoot", 0, 0);
    root.updateMatrixWorld(true);
    const puffed = Math.max(0, -thin),
      spread = spot.lift * 4 + puffed * 2 + daze * 4,
      open = Math.min(1, spread);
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

  /** 집 앞: 돌아서서 숨을 내쉬고, 쪼그려 앉아 고양이를 쓰다듬는다. t: 멈춰 선 뒤의 초 */
  rest(dt: number, x: number, z: number, t: number) {
    const { root, rig } = this.actor,
      fade = -8 * dt,
      raw = 0.35 - this.face,
      turn = shortest(raw);
    this.face += turn * (1 - Math.exp(fade));
    root.position.set(x, 0, z);
    root.rotation.set(0, this.face, 0);
    root.scale.setScalar(SIZE);
    if (!rig) return;
    const step = stepOf("stand", t),
      down = THREE.MathUtils.smoothstep(t, 0.15, 0.6),
      petPhase = t * 7,
      pet = Math.sin(petPhase) * down;
    step.crouch = down * 0.95;
    step.nod = down * 0.42;
    step.chestTurn = down * 0.18;
    step.headSide = -down * 0.12 + pet * 0.05;
    // rig 의 left 가 고양이 쪽이다
    step.left = { sw: 0.75 * down + pet * 0.1, low: 0.12 + pet * 0.08, bend: 0.15 };
    step.right = { sw: 0.2 * down, low: 0.45, bend: 0.4 };
    danceFrame(rig, step, -BODY_CENTER, 0);
    if (rig.worn.hand) rig.worn.hand.visible = false;
  }
}
