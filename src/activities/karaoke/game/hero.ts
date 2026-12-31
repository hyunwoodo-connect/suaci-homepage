import * as THREE from "three";

import type { Step } from "@/lib/avatar/dance";
import { danceFrame, stepOf } from "@/lib/avatar/dance";
import { BODY_CENTER } from "@/lib/game-kit/actor";
import type { Actor } from "@/lib/game-kit/actor";
import { flop } from "@/lib/game-kit/flop";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Way } from "./rules";

// 춤추는 사람: 박자를 타다가, 민 쪽으로 크게 한 동작을 한다. 팔은 어깨 위로 들지 않는다

/** 한 동작의 길이 · 휘청거리는 길이(초) */
const MOVE = 0.44,
  STUMBLE = 0.55;
const ARM_OUT = { sw: 0, low: -0.18, bend: 0.12 },
  ARM_DOWN = { sw: 0.1, low: 0.5, bend: 0.3 };
/** 끝에 눕는 소파의 자리 */
const SOFA = new THREE.Vector3(-0.68, 0.38, -1.2);

/** 내 아바타의 춤 */
export class Hero {
  private way: Way | null = null;
  private since = 9;
  private power = 1;
  private spin = 0;
  private stumble = 9;
  private readonly home = new THREE.Vector3();

  constructor(private readonly actor: Actor) {}

  reset() {
    this.way = null;
    this.since = 9;
    this.stumble = 9;
    this.spin = 0;
    const { root } = this.actor;
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    root.scale.setScalar(1);
  }

  /** 그쪽 춤을 춘다. isBig: 딱 맞았다, isSpun: 한 바퀴 돈다 */
  dance(way: Way, isBig: boolean, isSpun: boolean) {
    this.way = way;
    this.since = 0;
    this.power = isBig ? 1 : 0.7;
    this.stumble = 9;
    if (isSpun && !REDUCED_MOTION) this.spin = Math.PI * 2;
  }

  /** 발이 꼬였다 */
  trip() {
    this.stumble = 0;
    this.way = null;
    this.since = 9;
  }

  /** beats: 지금까지의 박자, rested: 깬 뒤의 초(추는 중이면 -1) */
  update(dt: number, beats: number, rested: number) {
    const { root, rig } = this.actor;
    this.since += dt;
    this.stumble += dt;
    if (rested > 0.9) {
      flop(root, rig, { from: this.home, to: SOFA }, rested - 0.9);
      return;
    }
    const spun = this.spin - dt * 14;
    this.spin = Math.max(0, spun);
    // 놓치면 뒤로 휘청 젖혀진다 — 아래로 앉는 춤과 헷갈리지 않게
    const gone = Math.min(1, this.stumble / STUMBLE),
      reel = Math.sin(gone * Math.PI),
      rockPhase = gone * 15,
      rock = Math.sin(rockPhase) * (1 - gone);
    root.rotation.set(-reel * 0.42, this.spin, rock * 0.24);
    if (!rig) return;
    const step = stepOf("bounce", beats),
      lift = this.shape(step);
    danceFrame(rig, step, -BODY_CENTER, lift);
    if (rig.worn.hand) rig.worn.hand.visible = false;
  }

  /* ─── 내부 ─────────────────────────── */

  // 박자 타는 자세(step)에 지금 동작을 섞는다. 뜬 높이를 돌려준다
  private shape(step: Step): number {
    if (this.stumble < STUMBLE) {
      const gone = this.stumble / STUMBLE,
        left = 1 - gone,
        phase = gone * 13,
        wobble = Math.sin(phase) * left,
        // 털썩 주저앉았다 일어난다
        dip = Math.sin(gone * Math.PI);
      step.chestSide += wobble * 0.42;
      step.hipSide -= wobble * 0.16;
      step.nod -= left * 0.3;
      step.crouch += dip * 0.25;
      step.x += wobble * 0.12;
      step.kickL = Math.max(0, wobble) * 0.6;
      step.left = ARM_OUT;
      step.right = ARM_OUT;
      return 0;
    }
    if (!this.way || this.since > MOVE) return 0;
    // 0.07초 만에 가장 크게 갔다가 천천히 돌아온다
    const gone = this.since / MOVE,
      up = Math.min(1, this.since / 0.07),
      down = 1 - gone ** 2.4,
      much = up * down * this.power;
    const blend = (from: number, to: number) => from + (to - from) * much;
    const arm = (from: Step["left"], to: Step["left"]) => ({
      sw: blend(from.sw, to.sw),
      low: blend(from.low, to.low),
      bend: blend(from.bend, to.bend),
    });
    if (this.way === "up") {
      step.crouch = blend(step.crouch, 0.02);
      step.left = arm(step.left, ARM_OUT);
      step.right = arm(step.right, ARM_OUT);
      step.kickL = 0.5 * much;
      const arc = gone * Math.PI;
      return Math.sin(arc) * 0.34 * this.power;
    }
    if (this.way === "down") {
      step.crouch = blend(step.crouch, 0.95);
      step.nod = blend(step.nod, -0.1);
      step.left = arm(step.left, ARM_OUT);
      step.right = arm(step.right, ARM_OUT);
      return 0;
    }
    const side = this.way === "left" ? -1 : 1;
    step.x = blend(step.x, side * 0.52);
    step.hipSide = blend(step.hipSide, side * 0.32);
    step.chestSide = blend(step.chestSide, -side * 0.36);
    step.headSide = blend(step.headSide, side * 0.16);
    step.crouch = blend(step.crouch, 0.34);
    // 가는 쪽 다리를 뻗는다
    if (side < 0) step.kickR = 0.42 * much;
    else step.kickL = 0.42 * much;
    step.chestTurn = blend(step.chestTurn, side * 0.3);
    const isLeft = side < 0;
    // 가는 쪽 팔을 펴고 반대쪽은 내린다. rig 의 left 는 화면 오른쪽이다
    step.left = arm(step.left, isLeft ? ARM_DOWN : ARM_OUT);
    step.right = arm(step.right, isLeft ? ARM_OUT : ARM_DOWN);
    return 0;
  }
}
