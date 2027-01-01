import * as THREE from "three";

import { danceFrame, stepOf } from "@/lib/avatar/dance";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";
import { flop } from "@/lib/game-kit/flop";

import { gatherHair } from "./gather";

// 훌라후프를 돌리는 사람: 허리가 후프를 밀며 돌고, 윗몸은 반대로 기운다. 팔은 옆으로 펴서 후프에 닿지 않는다

/** 허리가 도는 반지름(m) */
const SWAY = 0.075;
/** 놓친 뒤: 이때까지는 모르고 계속 돈다 · 이때까지 발밑을 내려다본다(초) */
const UNAWARE = 0.45,
  STARE = 0.85;
/** 후프 없이 도는 빠르기(rad/초) */
const EMPTY = 11;
/** 늘어진 머리를 누르기 시작하는 높이 · 끝이 멎는 높이(허리에서, m) — 가슴까지 오른 후프보다 위다 */
const SHOULDER = 0.52,
  HAIR_END = 0.24;
const MAT = new THREE.Vector3(-0.72, 0.05, -0.95);

/** 한 순간의 몸을 정하는 값 */
export interface HeroFrame {
  dt: number;
  time: number;
  /** 후프의 각과 빠르기(바퀴/초), 허리에 걸린 정도(0~1) */
  angle: number;
  speed: number;
  height: number;
  /** 놓친 뒤 지난 시간(초). 놓치지 않았으면 null */
  downFor: number | null;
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
  /** 이미 누른 머리 */
  private hair: THREE.Object3D | null = null;
  private readonly home = new THREE.Vector3();
  /** 허리의 자리(세계) — 후프가 여기에 걸린다 */
  readonly waist = new THREE.Vector3(0, 0.55, 0);
  /** 두 발의 가운데(세계) — 떨어지는 후프는 여기를 두르며 내려앉는다 */
  readonly feet = new THREE.Vector3();
  private readonly other = new THREE.Vector3();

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
      { dt, time, rested, downFor } = frame;
    if (rested > 0.8) {
      const since = rested - 0.8;
      flop(root, rig, { from: this.home, to: MAT }, since);
      return;
    }
    if (!rig) return;
    this.gather();
    const fade = -8 * dt,
      rate = 1 - Math.exp(fade),
      push = 0.25 + frame.speed * 0.6,
      isStaring = downFor !== null && downFor > UNAWARE && downFor < STARE,
      // 후프가 떨어진 줄 모르고 혼자 돌고, 알아챈 뒤에는 엉덩이를 흔들어 끌어올린다
      isAlone = downFor !== null && !isStaring,
      angle = frame.angle + (downFor ?? 0) * EMPTY,
      wanted = rested >= 0 || isStaring ? 0 : isAlone ? 1 : Math.min(1, push);
    this.effort += (wanted - this.effort) * rate;
    this.slump += ((isStaring ? 1 : 0) - this.slump) * rate;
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
    step.crouch = 0.08 + effort * 0.05 + tired * effort + bob * 0.16 + slump * 0.12;
    step.hipTurn = front * 0.14;
    step.chestTurn = -front * (0.08 + frame.groove * 0.14);
    step.nod = -climb * 0.25 + slump * 0.6 + bob * 0.12 - (frame.isSlipping ? 0.08 : 0);
    const flapPhase = time * 24,
      flap = frame.isSlipping ? Math.sin(flapPhase) * 0.2 : 0,
      // 팔을 어깨보다 높이 들면 긴 머리의 끝이 소매를 뚫는다 — 후프가 올라와도 옆으로만 편다
      // 후프가 늘어 자리가 높아질수록 팔도 높이 든다
      most = frame.stage >= 2 ? 0.16 : 0.08,
      low = -0.8 - most - climb * 0.1;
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
      lift = Math.sin(phase) * 0.22;
    }
    danceFrame(rig, step, -BODY_CENTER, lift);
    rig.hold.position.z = front * SWAY;
    if (rig.worn.hand) rig.worn.hand.visible = false;
    root.updateMatrixWorld(true);
    rig.B.Hips?.getWorldPosition(this.waist);
    rig.B.LeftFoot?.getWorldPosition(this.feet);
    rig.B.RightFoot?.getWorldPosition(this.other);
    this.feet.lerp(this.other, 0.5);
  }

  // 머리는 늦게 올 수 있어 왔을 때 한 번 누른다
  private gather() {
    const hair = this.actor.rig?.worn.hair ?? null;
    if (!hair || hair === this.hair) return;
    this.hair = hair;
    const shoulder = this.waist.y + SHOULDER,
      end = this.waist.y + HAIR_END;
    gatherHair(hair, shoulder, end);
  }
}
