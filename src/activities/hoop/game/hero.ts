import * as THREE from "three";

import { danceFrame, stepOf } from "@/lib/avatar/dance";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";
import { flop } from "@/lib/game-kit/flop";

// 훌라후프를 돌리는 사람: 허리가 후프를 밀며 돌고, 윗몸은 반대로 기운다. 팔은 옆으로 펴서 후프에 닿지 않는다

/** 허리가 도는 반지름(m) */
const SWAY = 0.075;
const MAT = new THREE.Vector3(-0.72, 0.05, -0.95);

/** 한 순간의 몸을 정하는 값 */
export interface HeroFrame {
  dt: number;
  time: number;
  /** 후프의 각과 빠르기(바퀴/초), 허리에 걸린 정도(0~1) */
  angle: number;
  speed: number;
  height: number;
  isDown: boolean;
  isSlipping: boolean;
  /** 흥(0~1) · 판(0~4) */
  groove: number;
  stage: number;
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
      const since = rested - 0.8;
      flop(root, rig, { from: this.home, to: MAT }, since);
      return;
    }
    if (!rig) return;
    const fade = -8 * dt,
      rate = 1 - Math.exp(fade),
      push = 0.25 + frame.speed * 0.6,
      wanted = frame.isDown || rested >= 0 ? 0 : Math.min(1, push);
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
    // 판이 오를수록 무릎이 내려가고 온몸으로 돌린다
    const beatPhase = angle * 2,
      beat = Math.sin(beatPhase),
      bob = Math.max(0, beat) * frame.groove,
      tired = frame.stage * 0.045,
      above = frame.height - 1,
      climb = Math.max(0, above);
    step.crouch = 0.08 + effort * 0.05 + tired * effort + bob * 0.16 + slump * 0.35;
    step.hipTurn = front * 0.14;
    step.chestTurn = -front * (0.08 + frame.groove * 0.14);
    step.nod = -climb * 0.25 + slump * 0.4 + bob * 0.12 - (frame.isSlipping ? 0.08 : 0);
    const flapPhase = time * 24,
      flap = frame.isSlipping ? Math.sin(flapPhase) * 0.2 : 0,
      // 후프가 가슴으로 오르면 팔을 번쩍 들어 비켜 준다
      // 후프가 늘어 자리가 높아질수록 팔도 높이 든다
      most = frame.stage >= 2 ? 0.16 : 0.08,
      low = -0.8 - most - climb * 1.1 + slump * (1.26 + most);
    // 팔: 처음엔 옆으로 균형, 흥이 오르면 번갈아 출렁인다
    const wavePhase = angle + Math.PI / 2,
      wave = Math.sin(wavePhase) * (0.24 + frame.groove * 0.34),
      swing = front * (0.24 + frame.groove * 0.34),
      fold = 0.15 + frame.groove * 0.35;
    const leftUp = Math.max(0, wave) * 0.3;
    step.left = { sw: swing, low: low + flap + leftUp, bend: fold };
    const rightUp = Math.max(0, -wave) * 0.3;
    step.right = { sw: -swing, low: low - flap + rightUp, bend: fold };
    let lift = 0;
    if (rested >= 0) {
      const hopAt = rested / 0.55,
        phase = Math.min(1, hopAt) * Math.PI;
      lift = Math.sin(phase) * 0.35;
    }
    danceFrame(rig, step, -BODY_CENTER, lift);
    rig.hold.position.z = front * SWAY;
    if (rig.worn.hand) rig.worn.hand.visible = false;
    root.updateMatrixWorld(true);
    rig.B.Hips?.getWorldPosition(this.waist);
  }
}
