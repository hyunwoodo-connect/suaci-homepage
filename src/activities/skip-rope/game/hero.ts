import * as THREE from "three";

import type { Step } from "@/lib/avatar/dance";
import { danceFrame, stepOf } from "@/lib/avatar/dance";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";
import { flop } from "@/lib/game-kit/flop";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { MAT } from "./roof";
import { DOWN } from "./rules";

// 줄을 넘는 사람: 뛰면 쭉 늘어나고 닿으면 납작해지며 머리카락이 튄다. 팔은 어깨 아래에서 옆으로만 편다

/** 몸의 크기 — 머리 위로 도는 줄에 닿지 않는다 */
const SIZE = 0.84;
/** 카메라 쪽으로 돌아선 각(rad) */
const FACE = 0.42;
/** 걸려 넘어질 때 돌아가는 각 — 옆모습이 보이는 쪽으로 넘어진다 */
const FALLEN = -0.45,
  /** 옆(왼쪽)에 동료가 있으면 반대쪽으로 넘어진다 */
  FALLEN_ASIDE = 0.5;
/** 깬 뒤 돗자리로 뛰기까지(초) */
export const CHEER = 0.55;
/** 내가 눕는 자리 */
export const BED = new THREE.Vector3(-0.55, 0.05, 0.04).add(MAT);

/** 이번 프레임의 몸 */
export interface HeroFrame {
  dt: number;
  time: number;
  x: number;
  y: number;
  vy: number;
  /** 옆에 동료가 있다 */
  isBeside: boolean;
  /** 뛸 때가 가까운 정도(0~1) */
  ready: number;
  /** 넘어져 있는 남은 시간(초) */
  down: number;
  rested: number;
}

/** 내 아바타의 몸짓 */
export class Hero {
  private squash = 0;
  private speed = 0;
  private spin = 0;
  private hair = 0;
  private hairSpeed = 0;
  private hairBase: { of: THREE.Object3D; y: number } | null = null;
  private readonly from = new THREE.Vector3();

  constructor(private readonly actor: Actor) {}

  reset() {
    this.squash = 0;
    this.speed = 0;
    this.spin = 0;
    this.hair = 0;
    this.hairSpeed = 0;
    const { root } = this.actor;
    root.position.set(0, 0, 0);
    root.rotation.order = "YXZ";
    root.rotation.set(0, FACE, 0);
    root.scale.setScalar(SIZE);
  }

  /** 뛰었다 */
  leap() {
    this.speed = 5.2;
    this.hairSpeed = -4;
  }

  /** 닿았다. isHard: 걸려 넘어지며 쿵 */
  land(isHard = false) {
    this.speed = isHard ? -9 : -6;
    this.hairSpeed = 7;
  }

  /** 한 바퀴 돈다 */
  twirl() {
    if (!REDUCED_MOTION) this.spin = Math.PI * 2;
  }

  /** 옆 사람에게 밀렸다 */
  bump() {
    this.speed = -4;
  }

  update(frame: HeroFrame) {
    const { root, rig } = this.actor,
      { dt, rested, x, time } = frame;
    if (rested > CHEER) {
      const since = rested - CHEER;
      root.rotation.order = "XYZ";
      this.from.set(x, 0, 0);
      flop(root, rig, { from: this.from, to: BED }, since, SIZE);
      this.sway(dt);
      return;
    }
    this.spring(dt);
    const spun = this.spin - dt * 13;
    this.spin = Math.max(0, spun);
    let y = frame.y,
      pitch = 0,
      yaw = FACE + this.spin;
    const tall = 1 + this.squash;
    const step = stepOf("stand", time);
    this.shape(step, frame);
    if (rested >= 0) {
      const phase = (rested / CHEER) * Math.PI;
      y = Math.sin(phase) * 0.4;
    }
    const { down } = frame;
    if (down > 0) {
      const gone = DOWN - down,
        falling = gone / 0.3,
        fell = THREE.MathUtils.clamp(falling, 0, 1) ** 2,
        upFrom = DOWN - 0.62,
        upTo = DOWN - 0.14,
        rising = THREE.MathUtils.smoothstep(gone, upFrom, upTo),
        laid = fell * (1 - rising),
        landed = (gone - 0.3) / 0.3,
        bouncePhase = THREE.MathUtils.clamp(landed, 0, 1) * Math.PI,
        bounce = Math.sin(bouncePhase) * 0.07;
      const turned = 1 - THREE.MathUtils.smoothstep(gone, 0, 0.2),
        back = Math.max(turned, rising);
      const aside = frame.isBeside ? FALLEN_ASIDE : FALLEN;
      yaw = THREE.MathUtils.lerp(aside, FACE, back);
      pitch = laid * 1.42;
      y = laid * 0.2 + bounce;
      this.sprawl(step, laid, time);
    }
    const safe = THREE.MathUtils.clamp(tall, 0.52, 1.2),
      thick = 1 / Math.sqrt(safe),
      wide = Math.min(1.2, thick),
      across = SIZE * wide,
      upright = SIZE * safe;
    root.position.set(x, y, 0);
    root.rotation.set(pitch, yaw, 0);
    root.scale.set(across, upright, across);
    if (!rig) return;
    danceFrame(rig, step, -BODY_CENTER, 0);
    if (rig.worn.hand) rig.worn.hand.visible = false;
    this.sway(dt);
  }

  /* ─── 내부 ─────────────────────────── */

  private shape(step: Step, frame: HeroFrame) {
    const { y, vy, ready } = frame;
    if (y > 0.01 || frame.rested >= 0) {
      // 오를 때는 다리를 뻗고 꼭대기에서 무릎을 모은다
      const slow = 1 - Math.abs(vy) / 3,
        top = THREE.MathUtils.clamp(slow, 0, 1);
      step.crouch = 0.1 + top * 0.34;
      step.nod = -0.08;
      const low = -0.12 - top * 0.08;
      step.left = { sw: 0, low, bend: 0.14 };
      step.right = { sw: 0, low, bend: 0.14 };
      return;
    }
    // 줄이 다가오면 무릎을 굽혀 채비한다
    step.crouch += ready * 0.24;
    step.nod += ready * 0.1;
    const low = 0.36 - ready * 0.22;
    step.left = { sw: 0, low, bend: 0.24 };
    step.right = { sw: 0, low, bend: 0.24 };
  }

  // 앞으로 철퍼덕: 두 팔은 옆으로, 다리는 번갈아 동동
  private sprawl(step: Step, laid: number, time: number) {
    const phase = time * 13,
      kick = REDUCED_MOTION ? 0 : Math.sin(phase) * 0.12 * laid,
      out = 0.36 - laid * 0.5;
    step.crouch *= 1 - laid;
    step.kickL = kick < 0 ? kick : 0;
    step.kickR = kick > 0 ? -kick : 0;
    step.nod = -laid * 0.42;
    step.left = { sw: 0, low: out, bend: 0.12 };
    step.right = { sw: 0, low: out, bend: 0.12 };
  }

  private spring(dt: number) {
    const pull = -this.squash * 250 - this.speed * 15;
    this.speed += pull * dt;
    this.squash += this.speed * dt;
  }

  // 머리카락은 몸보다 늦게 튄다
  private sway(dt: number) {
    const pull = -this.hair * 190 - this.hairSpeed * 7;
    this.hairSpeed += pull * dt;
    this.hair += this.hairSpeed * dt;
    const hair = this.actor.rig?.worn.hair;
    if (!hair || REDUCED_MOTION) return;
    if (this.hairBase?.of !== hair) this.hairBase = { of: hair, y: hair.scale.y };
    // 줄어들면 정수리가 드러난다: 늘어나기만 한다
    const grown = THREE.MathUtils.clamp(this.hair, 0, 0.2);
    hair.scale.y = this.hairBase.y * (1 + grown);
  }
}
