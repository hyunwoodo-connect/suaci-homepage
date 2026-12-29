import * as THREE from "three";

import type { ArmSide } from "@/lib/avatar/rig-arm";
import { pointArm } from "@/lib/avatar/rig-arm";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";

import type { Spot } from "./rules";
import { HAND } from "./rules";

// 이불 속의 사람: 내 아바타가 이불을 뒤집어쓰고 머리와 한 팔만 내놓은 채 집게를 뻗는다.
// 집게가 가는 쪽으로 고개를 돌리고, 이불이 벗겨지면 팔을 감싸 떨고, 다 끌어오면 두 팔을 든다

/** 이번 프레임 */
export interface HeroFrame {
  dt: number;
  /** 집게 끝의 바닥 자리 */
  claw: Spot;
  /** 집게가 뻗어 있는 정도(m) */
  long: number;
  /** 이불이 벗겨졌는가, 다 끌어왔는가 */
  isCold: boolean;
  isDone: boolean;
  /** 방금 끌어온 기쁨(0..1) */
  joy: number;
}

/** 내 아바타 */
export class Hero {
  readonly root: THREE.Group;
  private readonly tilt: THREE.Group;
  private readonly way = new THREE.Vector3();
  private readonly rest = new THREE.Vector3(0, -1, 0.25);
  private readonly grip = new THREE.Vector3();
  private time = 0;
  private arm: ArmSide = "right";
  private look = 0;

  constructor(private readonly actor: Actor) {
    this.root = actor.root;
    this.tilt = actor.tilt;
    this.root.position.set(0, 0, -0.05);
  }

  /** 집게를 쥔 손의 자리(세계 좌표). 몸을 받기 전에는 바닥의 HAND 위 */
  hand(out: THREE.Vector3): THREE.Vector3 {
    const rig = this.actor.rig;
    if (!rig) return out.set(HAND.x, 0.6, HAND.z);
    const bone = this.arm === "left" ? rig.B.LeftHand : rig.B.RightHand;
    return bone.getWorldPosition(out);
  }

  update({ dt, claw, long, isCold, isDone, joy }: HeroFrame) {
    const rig = this.actor.rig;
    if (!rig) return;
    this.time += dt;
    const { time } = this;
    // 집게가 몸의 가운데를 넉넉히 넘어가야 팔을 바꾼다(가운데에서 팔이 오락가락하지 않게)
    if (claw.x > 0.18) this.arm = "left";
    if (claw.x < -0.18) this.arm = "right";
    const shiverPhase = time * 40,
      shiver = isCold ? Math.sin(shiverPhase) * 0.012 : 0,
      hopPhase = time * 8,
      bounce = Math.sin(hopPhase),
      hop = isDone ? Math.abs(bounce) * 0.08 : joy * 0.05;
    this.root.position.x = shiver;
    this.tilt.position.y = BODY_CENTER + hop;
    const share = long / 2.5,
      ahead = claw.z + 0.4,
      quick = dt * 7;
    const reach = Math.min(1, share),
      aside = Math.atan2(claw.x, ahead),
      wanted = isCold || isDone ? 0 : aside * 0.55,
      ease = Math.min(1, quick);
    this.look += (wanted - this.look) * ease;
    const lean = -reach * 0.08,
      side = -this.look * 0.2 * reach;
    poseBone(rig, "Hips", lean, side);
    const twist = this.look * 0.3;
    poseBone(rig, "Spine01", 0, 0, twist);
    poseBone(rig, "neck", 0, 0);
    // 카메라가 위에서 보므로 고개를 살짝 들어 얼굴이 보이게 한다
    const nod = isCold ? 0.1 : 0.4 - reach * 0.12;
    poseBone(rig, "Head", nod, 0, this.look);
    this.root.updateMatrixWorld(true);
    if (isDone) {
      const wavePhase = time * 9,
        wave = Math.sin(wavePhase) * 0.3,
        up = 0.05 + wave * 0.5;
      // 팔은 어깨 아래에서 옆·앞으로만 편다 — 머리 위로 들면 소매가 깨져 보인다
      this.way.set(0.9, up, 0.55);
      pointArm(rig, "left", this.way, 0.35);
      this.way.set(-0.9, up, 0.55);
      pointArm(rig, "right", this.way, 0.35);
    } else if (isCold) {
      // 벗겨졌다: 두 팔로 몸을 감싼다
      this.way.set(-0.35, -0.2, 0.6);
      pointArm(rig, "left", this.way, 0.7);
      this.way.set(0.35, -0.2, 0.6);
      pointArm(rig, "right", this.way, 0.7);
    } else {
      this.hand(this.grip);
      const toX = claw.x - this.grip.x,
        toZ = claw.z - this.grip.z,
        far = Math.hypot(toX, toZ),
        flat = Math.max(0.2, far),
        drop = -0.28 - (1 - reach) * 0.5,
        wayX = toX / flat,
        wayZ = toZ / flat;
      this.way.set(wayX, drop, wayZ);
      const bend = 0.45 - reach * 0.35,
        other: ArmSide = this.arm === "left" ? "right" : "left";
      pointArm(rig, this.arm, this.way, bend);
      pointArm(rig, other, this.rest, 0.3);
    }
    followHand(rig);
    // 이불 속이라 손가방은 내려놓는다(손을 따라가며 다시 보이므로 매번 감춘다)
    const bag = rig.worn.hand;
    if (bag) bag.visible = false;
    this.root.updateMatrixWorld(true);
  }
}
