import * as THREE from "three";

import { reachHand } from "@/lib/avatar/rig-arm";
import type { Rig } from "@/lib/avatar/rig-body";
import { followHand } from "@/lib/avatar/rig-hand";
import { Mitts } from "@/lib/game-kit/mitts";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";

import type { Tower } from "./props";
import type { Phase } from "./rules";
import { FALL } from "./rules";

// 나르는 사람: 내 아바타가 갠 빨래 탑을 두 손으로 받쳐 안고 카메라 쪽으로 걸어온다.
// 탑이 기울면 엉덩이를 반대로 빼고 고개를 기울여 본다. 엎으면 두 팔을 들고 놀랐다가 허리를 숙여 다시 갠다

/** 탑을 받치는 자리(아바타 기준 m — 높이·앞) */
const HOLD = { y: 0.64, z: 0.32 } as const;

/** 이번 프레임 */
export interface HeroFrame {
  dt: number;
  /** 복도를 걸어온 거리(m)와 걸음(m/s) */
  dist: number;
  pace: number;
  lean: number;
  phase: Phase;
  /** 지금 단계에 들어선 뒤(초) */
  since: number;
  /** 휘청임(0..1)과 그 쪽 */
  stumble: number;
  stumbleSide: number;
  /** 신이 난 정도(0..1) */
  zest: number;
}

/** 내 아바타 */
export class Hero {
  readonly root: THREE.Group;
  private readonly tilt: THREE.Group;
  private readonly spot = new THREE.Vector3();
  private readonly way = new THREE.Vector3();
  private time = 0;
  private stride = 0;
  private turn = 0;

  private readonly mitts: Mitts | null;

  constructor(private readonly actor: Actor) {
    this.mitts = actor.rig ? new Mitts(actor.rig, "#ff9ec4") : null;
    this.root = actor.root;
    this.tilt = actor.tilt;
  }

  /** 탑을 받칠 자리(세계 좌표) */
  hold(out: THREE.Vector3): THREE.Vector3 {
    out.set(0, HOLD.y, HOLD.z);
    return this.root.localToWorld(out);
  }

  update(frame: HeroFrame, tower: Tower) {
    const rig = this.actor.rig;
    if (!rig) return;
    const { dt, dist, pace, lean, phase, since, stumble, stumbleSide, zest } = frame;
    this.time += dt;
    this.stride += pace * dt * 4.6;
    const { time } = this;
    const isStowing = phase === "stow",
      isSpilt = phase === "spill",
      isDone = phase === "done";
    // 옷장 앞에서는 옷장 쪽으로 돌아선다
    const facing = isStowing || isDone ? 0.9 : 0,
      quick = dt * 8,
      ease = Math.min(1, quick);
    this.turn += (facing - this.turn) * ease;
    const jumpPhase = time * 7,
      jump = Math.sin(jumpPhase),
      step = Math.sin(this.stride),
      brisk = Math.min(1, pace);
    const hop = isDone ? Math.abs(jump) * 0.1 : 0,
      bob = Math.abs(step) * 0.025 * brisk,
      stoop = isSpilt && since > 0.7 ? 1 : 0;
    this.root.position.set(0, 0, dist);
    this.root.rotation.y = this.turn;
    this.tilt.position.y = BODY_CENTER + bob + hop;
    const tip = lean / FALL,
      trip = stumble * stumbleSide;
    // 몸통: 탑이 기운 반대로 엉덩이를 빼고, 휘청이면 그쪽으로 쏠린다
    const sway = -tip * 0.16 + trip * 0.22,
      crouch = stoop > 0 ? -0.06 : -0.06 - zest * 0.05;
    poseBone(rig, "Hips", crouch, sway);
    const waist = sway * 0.5;
    poseBone(rig, "Spine01", 0, waist);
    poseBone(rig, "neck", 0, 0);
    const peek = isSpilt || isDone ? 0 : tip * 0.3,
      nod = stoop > 0 ? 0.3 : 0.08;
    poseBone(rig, "Head", nod, peek);
    this.legs(rig, pace);
    this.root.updateMatrixWorld(true);
    const flailPhase = time * 22,
      wavePhase = time * 9;
    const flail = Math.sin(flailPhase) * 0.25,
      wave = Math.sin(wavePhase) * 0.3;
    // 두 손은 늘 바구니 손잡이를 쥔다 — 놀라거나 기뻐도 팔을 머리 위로 들지 않는다(소매가 깨져 보인다)
    const lift = isSpilt && since < 0.7 ? flail * 0.12 : isDone ? Math.abs(wave) * 0.2 : 0;
    const left = tower.grip(1, this.spot);
    left.y += lift;
    reachHand(rig, "left", left);
    const right = tower.grip(-1, this.spot);
    right.y += lift;
    reachHand(rig, "right", right);
    followHand(rig);
    this.mitts?.follow();
    const bag = rig.worn.hand;
    if (bag) bag.visible = false;
  }

  /* ─── 내부 ─────────────────────────── */

  // 두 팔을 위로 든다(놀람·만세). wave: 좌우로 흔드는 정도
  private legs(rig: Rig, pace: number) {
    const reach = Math.min(1, pace) * 0.5,
      swing = Math.sin(this.stride) * reach,
      lift = Math.cos(this.stride),
      leftLift = Math.max(0, -lift),
      rightLift = Math.max(0, lift),
      leftKnee = leftLift * reach * 1.4,
      rightKnee = rightLift * reach * 1.4;
    poseBone(rig, "LeftUpLeg", -swing, 0);
    poseBone(rig, "RightUpLeg", swing, 0);
    poseBone(rig, "LeftLeg", leftKnee, 0);
    poseBone(rig, "RightLeg", rightKnee, 0);
  }
}
