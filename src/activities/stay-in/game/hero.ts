import * as THREE from "three";

import { pointArm } from "@/lib/avatar/rig-arm";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";

import type { Spot } from "./rules";

// 이불 속의 사람: 내 아바타가 이불을 뒤집어쓰고 머리와 한 팔만 내놓은 채 집게를 뻗는다.
// 집게가 가는 쪽으로 고개를 돌리고, 이불이 벗겨지면 팔을 감싸 떨고, 다 끌어오면 두 팔을 든다

/** 이불 속에 앉은 만큼 몸을 낮춘다(m) — 어깨가 이불 깃 아래로 들어간다 */
const SINK = -0.14;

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
  private readonly rest = new THREE.Vector3(0, -1, 0.12);
  private time = 0;
  private look = 0;

  constructor(private readonly actor: Actor) {
    this.root = actor.root;
    this.tilt = actor.tilt;
    this.root.position.set(0, SINK, -0.05);
  }

  update({ dt, claw, long, isCold, isDone, joy }: HeroFrame) {
    const rig = this.actor.rig;
    if (!rig) return;
    this.time += dt;
    const { time } = this;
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
    // 두 팔은 늘 이불 속에 있다(아래로 늘어뜨린다) — 이불 밖으로는 머리만 나온다
    pointArm(rig, "left", this.rest, 0.2);
    pointArm(rig, "right", this.rest, 0.2);
    followHand(rig);
    // 이불 속이라 손가방은 내려놓는다(손을 따라가며 다시 보이므로 매번 감춘다)
    const bag = rig.worn.hand;
    if (bag) bag.visible = false;
    this.root.updateMatrixWorld(true);
  }
}
