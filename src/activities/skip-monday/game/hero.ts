import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import type { Rig } from "@/lib/avatar/rig-body";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";

// 달력을 뛰는 사람: 사이트의 내 아바타가 지금 차림 그대로 나온다. 누르면 웅크리고, 떼면 몸을 말아 한 바퀴 돌고, 떨어지면 허우적댄다

/** 몸짓: 서 있기 · 공중제비 · 떨어지기 · 만세 · 의자에 눕기 */
export type HeroAct = "stand" | "flip" | "fall" | "cheer" | "lie";

/** 이번 프레임 */
export interface HeroFrame {
  dt: number;
  act: HeroAct;
  /** 모은 힘(0..1) */
  load: number;
  /** 뛴 만큼(0..1)과 도는 바퀴 수 */
  flight: number;
  turns: number;
  /** 볼 쪽(라디안) */
  heading: number;
}

/** 출렁임: 되돌리는 힘과 잦아드는 빠르기 */
const STIFFNESS = 300,
  DAMPING = 15;
/** 다리를 접었을 때 몸이 내려오는 몫(m) */
const LEG = 0.42;

/** 내 아바타 */
export class Hero {
  readonly root: THREE.Group;
  private readonly tilt: THREE.Group;
  private time = 0;
  private squash = 0;
  private speed = 0;
  private crouch = 0;
  private tuck = 0;
  private flail = 0;
  private cheer = 0;
  private lie = 0;

  constructor(private readonly actor: Actor) {
    this.root = actor.root;
    this.tilt = actor.tilt;
  }

  /** 출렁이게 한다(음수면 눌린다) */
  kick(speed: number) {
    this.speed += speed;
  }

  /** 한 프레임 */
  update({ dt, act, load, flight, turns, heading }: HeroFrame) {
    this.time += dt;
    this.speed += (-this.squash * STIFFNESS - this.speed * DAMPING) * dt;
    const squashed = this.squash + this.speed * dt;
    this.squash = THREE.MathUtils.clamp(squashed, -0.4, 0.4);
    const quick = ease(26, dt),
      soft = ease(11, dt);
    this.crouch += (load - this.crouch) * quick;
    // 뛰어오를 때와 닿기 직전에는 몸을 편다
    const arc = flight * Math.PI,
      curl = act === "flip" ? Math.sin(arc) : 0;
    this.tuck += (curl - this.tuck) * quick;
    this.flail += (Number(act === "fall") - this.flail) * quick;
    this.cheer += (Number(act === "cheer") - this.cheer) * soft;
    this.lie += (Number(act === "lie") - this.lie) * soft;
    const { rig } = this.actor;
    if (!rig) return;
    this.actor.hideBoard();
    const turning = ease(16, dt);
    this.root.rotation.y = turnToward(this.root.rotation.y, heading, turning);
    this.lean(act, flight, turns);
    this.pose(rig);
  }

  dispose() {
    this.actor.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 몸 전체: 눌림과 늘어남, 공중제비, 눕기
  private lean(act: HeroAct, flight: number, turns: number) {
    const { tilt, crouch, cheer, lie } = this;
    const shiverPhase = this.time * 70,
      tremble = crouch > 0.9 ? Math.sin(shiverPhase) * 0.012 : 0;
    const tall = 1 + this.squash - crouch * 0.24,
      wide = 1 - this.squash * 0.5 + crouch * 0.13;
    tilt.scale.set(wide, tall, wide);
    const hopPhase = this.time * 10,
      hopWave = Math.sin(hopPhase),
      hop = Math.abs(hopWave) * 0.2 * cheer * (1 - lie);
    const knee = crouch * 1.1,
      drop = LEG * (1 - Math.cos(knee)),
      middle = BODY_CENTER * tall - drop + hop;
    tilt.position.set(tremble, middle, 0);
    // 처음과 끝은 천천히 — 뛰어오르는 몸과 닿는 몸이 보이게
    const spun = THREE.MathUtils.smoothstep(flight, 0.08, 0.9);
    const spin = act === "flip" ? spun * turns * Math.PI * 2 : 0;
    const swayPhase = this.time * 16,
      sway = this.flail * Math.sin(swayPhase) * 0.25,
      pitch = spin + crouch * 0.16 - lie * 1.02;
    tilt.rotation.set(pitch, 0, sway);
  }

  private pose(rig: Rig) {
    const { crouch, tuck, flail, cheer, lie } = this;
    const idle = 1 - tuck - flail - cheer - lie,
      rest = Math.max(0, idle);
    const breathPhase = this.time * 2.4,
      breath = Math.sin(breathPhase) * 0.04 * rest,
      wavePhase = this.time * 15,
      wave = Math.sin(wavePhase);
    const hips = -crouch * 0.5 - tuck * 0.35;
    poseBone(rig, "Hips", hips, 0);
    const spine = breath - tuck * 0.35 - crouch * 0.12;
    poseBone(rig, "Spine01", spine, 0);
    const chin = -tuck * 0.35 + crouch * 0.2 + lie * 0.1;
    poseBone(rig, "neck", chin, 0);
    const nod = crouch * 0.4 - tuck * 0.2 + cheer * 0.18 - lie * 0.25;
    poseBone(rig, "Head", nod, 0);
    // 다리: 웅크리면 무릎을 굽히고, 돌 때는 끌어안고, 떨어지면 버둥거린다
    const kick = flail * wave * 0.7,
      bent = crouch * 1.35 + tuck * 1.75 + lie * 0.75;
    const spread = 0.12 * crouch + 0.1 * cheer + 0.05 * lie;
    const leftThigh = bent + kick,
      rightThigh = bent - kick + lie * 0.25;
    const leftSide = spread * rig.leftDir,
      rightSide = -spread * rig.leftDir;
    poseBone(rig, "LeftUpLeg", leftThigh, leftSide);
    poseBone(rig, "RightUpLeg", rightThigh, rightSide);
    const knee = -crouch * 1.5 - tuck * 1.9 - flail * 0.5 - lie * 0.35,
      rightKnee = knee - lie * 0.6;
    poseBone(rig, "LeftLeg", knee, 0);
    poseBone(rig, "RightLeg", rightKnee, 0);
    const toe = tuck * 0.5;
    poseBone(rig, "LeftFoot", toe, 0);
    poseBone(rig, "RightFoot", toe, 0);
    // 팔: 양수면 내리고 음수면 든다. 웅크리면 뒤로 젖히고, 누우면 머리 뒤로 깍지
    const drop = 1.0 * rest - 1.2 * cheer - 1.1 * flail - 1.05 * lie + 0.45 * tuck,
      flap = wave * (0.3 * cheer + 0.55 * flail);
    const swing = -crouch * 1.25 + tuck * 1.2;
    const leftArm = (drop + flap) * rig.leftDir,
      rightArm = -(drop - flap) * rig.leftDir;
    poseBone(rig, "LeftArm", swing, leftArm);
    poseBone(rig, "RightArm", swing, rightArm);
    const elbow = 0.2 + tuck * 0.8 + crouch * 0.25,
      fold = lie * 1.5;
    const leftFold = -fold * rig.leftDir,
      rightFold = fold * rig.leftDir;
    poseBone(rig, "LeftForeArm", elbow, leftFold);
    poseBone(rig, "RightForeArm", elbow, rightFold);
    followHand(rig);
  }
}

/* ─── 내부 ─────────────────────────── */

// 가까운 쪽으로 돌아선다
function turnToward(from: number, to: number, step: number): number {
  const away = to - from,
    rounds = away / (Math.PI * 2),
    around = Math.round(rounds) * Math.PI * 2;
  return from + (away - around) * step;
}
