import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import { ease } from "@/lib/avatar/motion";
import type { Rig } from "@/lib/avatar/rig-body";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { BALL_Z } from "./balls";
import { CUSHION, CUSHION_BUTTON } from "./palette";
import { PADDLE_WIDTH, PADDLE_Y } from "./rules";

// 쿠션을 머리에 인 내 아바타: 벽을 보고 서서 손가락을 따라 옆걸음치고, 공을 받으면 출렁, 놓치면 풀썩, 다 떼면 돌아서서 쿠션을 던진다

/** 몸짓: 받아치는 중 · 놓쳐서 풀이 죽음 · 다 떼고 신남 */
export type HeroAct = "play" | "slump" | "cheer";

/** 이번 프레임 */
export interface HeroFrame {
  dt: number;
  act: HeroAct;
  /** 쿠션의 가운데(m)와 폭 */
  x: number;
  width: number;
  /** 넓어진 쿠션이 곧 돌아간다(미리 깜빡인다) */
  isShrinking: boolean;
  /** 눈으로 쫓는 공의 가로 자리(없으면 null) */
  watch: number | null;
}

/** 쿠션의 두께와 앞뒤 길이(m) */
const THICK = 0.26,
  DEEP = 0.52;
/** 옆걸음 1m 에 도는 걸음의 각(라디안) */
const STRIDE = 7.5;

/** 사람과 쿠션 */
export class Hero {
  readonly root = new THREE.Group();
  private readonly cushion = new THREE.Group();
  private readonly owned: { dispose(): void }[] = [];
  private x = 0;
  private lean = 0;
  private stride = 0;
  private time = 0;
  /** 쿠션이 눌린 깊이와 그 빠르기(용수철), 맞은 쪽으로 기운 각 */
  private dip = 0;
  private dipSpeed = 0;
  private tip = 0;
  /** 쿠션의 폭(보통 때의 몇 배)과 그 빠르기 */
  private wide = 1;
  private wideSpeed = 0;
  private slump = 0;
  private cheer = 0;
  private cheerTime = 0;
  private look = 0;

  constructor(private readonly actor: Actor) {
    const { rig } = actor;
    this.buildCushion();
    this.root.add(actor.root, this.cushion);
    actor.root.rotation.y = Math.PI;
    actor.root.position.z = BALL_Z;
    if (rig) {
      this.pose(rig, 0);
      this.fit(rig);
    }
  }

  /** 공을 받았다: off 는 쿠션의 어디에 맞았나(-1..1) */
  catch(off: number) {
    this.dipSpeed -= 2.6;
    this.tip = off * 0.3;
  }

  /** 쿠션이 넓어지거나 돌아왔다 — 출렁하며 바뀐다 */
  stretch() {
    this.wideSpeed += 5;
  }

  /** 한 프레임 */
  update({ dt, act, x, width, isShrinking, watch }: HeroFrame) {
    this.time += dt;
    const was = this.x;
    this.x = x;
    const moved = this.x - was,
      speed = dt > 0 ? moved / dt : 0,
      pull = THREE.MathUtils.clamp(speed, -8, 8) * (REDUCED_MOTION ? 0.01 : 0.03);
    this.lean += (pull - this.lean) * ease(12, dt);
    this.stride += Math.abs(moved) * STRIDE;
    this.dipSpeed += (-260 * this.dip - 14 * this.dipSpeed) * dt;
    this.dip += this.dipSpeed * dt;
    this.tip *= 1 - ease(7, dt);
    const flicker = this.time * 26,
      blink = isShrinking && Math.sin(flicker) > 0 ? 0.88 : 1,
      wanted = (width / PADDLE_WIDTH) * blink;
    this.wideSpeed += (-190 * (this.wide - wanted) - 13 * this.wideSpeed) * dt;
    this.wide += this.wideSpeed * dt;
    this.slump += (Number(act === "slump") - this.slump) * ease(10, dt);
    this.cheer += (Number(act === "cheer") - this.cheer) * ease(7, dt);
    this.cheerTime = act === "cheer" ? this.cheerTime + dt : 0;
    const aside = watch === null ? 0 : (watch - this.x) * 0.5,
      toward = THREE.MathUtils.clamp(aside, -0.6, 0.6);
    this.look += (toward - this.look) * ease(8, dt);

    this.root.position.x = this.x;
    // 다 떼면 벽을 등지고 돌아선다
    this.actor.root.rotation.y = Math.PI * (1 - smooth(this.cheer));
    this.placeCushion();
    const { rig } = this.actor;
    if (!rig) return;
    this.actor.hideBoard();
    const { hand } = rig.worn;
    if (hand) hand.visible = false;
    const pace = Math.abs(speed);
    this.pose(rig, pace);
  }

  /** 치운다 */
  dispose() {
    for (const thing of this.owned) thing.dispose();
    this.actor.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private buildCushion() {
    const shape = new RoundedBoxGeometry(PADDLE_WIDTH, THICK, DEEP, 6, 0.125),
      cloth = new THREE.MeshStandardMaterial({ color: CUSHION, roughness: 0.75 }),
      pillow = new THREE.Mesh(shape, cloth);
    pillow.castShadow = true;
    const knob = new THREE.SphereGeometry(0.045, 12, 8),
      bone = new THREE.MeshStandardMaterial({ color: CUSHION_BUTTON, roughness: 0.6 });
    this.owned.push(shape, cloth, knob, bone);
    this.cushion.add(pillow);
    const front = DEEP / 2 - 0.012;
    for (const side of [-0.24, 0, 0.24]) {
      const button = new THREE.Mesh(knob, bone);
      button.position.set(side, 0, front);
      button.scale.z = 0.4;
      this.cushion.add(button);
    }
  }

  // 쿠션은 판정의 자리에 정확히 있다 — 눌리고 기우는 것은 그 위에 얹는 눈속임이다
  private placeCushion() {
    const { cushion } = this;
    const toss = this.tossOf(),
      squash = 1 + this.dip * 1.6;
    const y = PADDLE_Y - THICK / 2 + this.dip * 0.5 + toss.y,
      roll = -this.tip + this.lean * 0.5,
      tall = Math.max(0.5, squash);
    cushion.position.set(0, y, BALL_Z);
    cushion.rotation.set(toss.turn, 0, roll);
    cushion.scale.set(this.wide, tall, 1);
  }

  // 다 뗐을 때 쿠션을 던졌다 받는다: 높이와 도는 각
  private tossOf(): { y: number; turn: number } {
    const t = this.cheerTime;
    if (t <= 0 || REDUCED_MOTION) return { y: 0, turn: 0 };
    const beat = t % 1.3,
      up = 5.2 * beat - 4 * beat * beat,
      y = Math.max(0, up),
      turn = y > 0 ? beat * 9.67 : 0;
    return { y, turn };
  }

  // 쿠션은 머리에 인다(팔이 짧아 머리 위로 들지 못한다): 머리 모양까지 얹은 정수리가 쿠션 밑에 닿도록 몸의 크기를 맞춘다
  private fit(rig: Rig) {
    this.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rig.hold, true),
      crown = Math.max(1.2, box.max.y),
      under = PADDLE_Y - THICK + 0.05,
      wanted = under / crown,
      scale = THREE.MathUtils.clamp(wanted, 0.9, 1.4);
    this.actor.root.scale.setScalar(scale);
  }

  private pose(rig: Rig, speed: number) {
    const { time, slump, cheer } = this;
    const pace = speed / 2.5,
      busy = Math.min(1, pace),
      step = Math.sin(this.stride),
      beat = swing(time, TURN),
      hopWave = swing(time, 9),
      hop = hopWave * 0.2 * cheer;
    const { tilt } = this.actor;
    // 받을 때 무릎이 살짝 꺼지고, 놓치면 주저앉는다
    const sink = Math.max(0, -this.dip) * 0.9 + slump * 0.13,
      bob = beat * 0.018 * (1 - slump);
    tilt.position.y = BODY_CENTER - sink + bob + hop;
    tilt.rotation.z = this.lean * (1 - cheer);
    const hips = 0.04 - slump * 0.16,
      spine = 0.08 - slump * 0.3;
    poseBone(rig, "Hips", hips, 0);
    poseBone(rig, "Spine01", spine, 0);
    poseBone(rig, "neck", 0, 0);
    // 공을 올려다본다. 놓치면 고개를 떨군다
    const nod = 0.42 * (1 - cheer) - slump * 0.95 + cheer * 0.15,
      turn = this.look * (1 - cheer) * (1 - slump);
    poseBone(rig, "Head", nod, 0, turn);
    const bend = sink * 2.2 + cheer * hopWave * 0.3,
      stepping = step * 0.26 * busy;
    const spread = (0.07 + Math.abs(stepping)) * rig.leftDir;
    const leftThigh = bend + stepping * 0.4,
      rightThigh = bend - stepping * 0.4,
      leftKnee = -bend * 1.8 - Math.max(0, stepping) * 0.9,
      rightKnee = -bend * 1.8 - Math.max(0, -stepping) * 0.9,
      foot = bend * 0.8;
    poseBone(rig, "LeftUpLeg", leftThigh, spread);
    poseBone(rig, "RightUpLeg", rightThigh, -spread);
    poseBone(rig, "LeftLeg", leftKnee, 0);
    poseBone(rig, "RightLeg", rightKnee, 0);
    poseBone(rig, "LeftFoot", foot, 0);
    poseBone(rig, "RightFoot", foot, 0);
    this.poseArms(rig);
    followHand(rig);
  }

  // 두 팔은 머리에 인 쿠션을 양옆에서 붙든다. 놓치면 팔꿈치가 꺾이고, 신나면 번갈아 흔든다
  private poseArms(rig: Rig) {
    const { slump, cheer, time } = this;
    const shake = time * 13,
      wave = Math.sin(shake) * 0.22 * cheer,
      raise = -2.3 + slump * 0.5 + cheer * 0.25,
      push = -this.dip * 1.4,
      left = (raise + wave + push) * rig.leftDir,
      right = -(raise - wave + push) * rig.leftDir;
    poseBone(rig, "LeftArm", 0.05, left);
    poseBone(rig, "RightArm", 0.05, right);
    const elbow = slump * 0.5 + cheer * 0.3 + Math.max(0, -this.dip) * 2;
    poseBone(rig, "LeftForeArm", elbow, 0);
    poseBone(rig, "RightForeArm", elbow, 0);
  }
}

/* ─── 내부 ─────────────────────────── */

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

const TURN = Math.PI * 2;

// 0 과 1 사이를 오가는 박자
function swing(time: number, rate: number): number {
  const at = time * rate,
    wave = Math.sin(at);
  return Math.abs(wave);
}
