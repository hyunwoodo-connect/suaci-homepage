import * as THREE from "three";

import { danceFrame, stepOf } from "@/lib/avatar/dance";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";
import { flop } from "@/lib/game-kit/flop";

// 훌라후프를 돌리는 사람: 허리가 후프를 밀며 돌고, 윗몸은 반대로 기운다. 팔은 옆으로 펴서 후프에 닿지 않는다

/** 허리가 도는 반지름(m) */
const SWAY = 0.075;
const MAT = new THREE.Vector3(-0.68, 0.12, -0.95);

export interface HeroFrame {
  dt: number;
  time: number;
  /** 후프의 각과 빠르기(바퀴/초), 허리에 걸린 정도(0~1) */
  angle: number;
  speed: number;
  height: number;
  isDown: boolean;
  isSlipping: boolean;
  rested: number;
}

/** 내 아바타의 몸짓 */
export class Hero {
  private effort = 0;
  private slump = 0;
  private readonly home = new THREE.Vector3();
  /** 허리의 자리(세계) — 후프가 여기에 걸린다 */
  readonly waist = new THREE.Vector3(0, 0.55, 0);

  constructor(private readonly actor: Actor) {}

  reset() {
    this.effort = 0;
    this.slump = 0;
    const { root } = this.actor;
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    root.scale.setScalar(1);
  }

  update(frame: HeroFrame) {
    const { root, rig } = this.actor,
      { dt, time, rested, angle } = frame;
    if (rested > 0.8) {
      flop(root, rig, { from: this.home, to: MAT }, rested - 0.8);
      return;
    }
    if (!rig) return;
    const fade = -8 * dt,
      rate = 1 - Math.exp(fade),
      wanted = frame.isDown || rested >= 0 ? 0 : Math.min(1, 0.25 + frame.speed * 0.6);
    this.effort += (wanted - this.effort) * rate;
    this.slump += ((frame.isDown ? 1 : 0) - this.slump) * rate;
    const { effort, slump } = this,
      side = Math.cos(angle) * effort,
      front = Math.sin(angle) * effort,
      step = stepOf("stand", time);
    step.x = side * SWAY;
    step.hipSide = -side * 0.2;
    step.chestSide = side * 0.17;
    step.headSide = -side * 0.07;
    step.crouch = 0.1 + effort * 0.07 + slump * 0.35;
    step.nod = slump * 0.4 - (frame.isSlipping ? 0.08 : 0);
    const flapPhase = time * 24,
      flap = frame.isSlipping ? Math.sin(flapPhase) * 0.2 : 0,
      low = -0.5 + slump * 0.95 - side * 0.1;
    step.left = { sw: front * 0.12, low: low + flap, bend: 0.15 };
    step.right = { sw: front * 0.12, low: low + side * 0.2 - flap, bend: 0.15 };
    let lift = 0;
    if (rested >= 0) {
      const phase = Math.min(1, rested / 0.55) * Math.PI;
      lift = Math.sin(phase) * 0.35;
    }
    danceFrame(rig, step, -BODY_CENTER, lift);
    rig.hold.position.z = front * SWAY;
    if (rig.worn.hand) rig.worn.hand.visible = false;
    root.updateMatrixWorld(true);
    rig.B.Hips?.getWorldPosition(this.waist);
  }
}
