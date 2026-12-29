import * as THREE from "three";

import { pointArm, reachHand } from "@/lib/avatar/rig-arm";
import { followHand } from "@/lib/avatar/rig-hand";
import { Mitts } from "@/lib/game-kit/mitts";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";

import { KNOB } from "./stage";

// 냄비 앞의 사람: 내 아바타가 조리대 뒤에 서서 한 손으로 젓고, 누르면 다른 손으로 불을 올린다.
// 넘치면 두 팔을 들고 놀라고, 식으면 고개를 떨구고, 한 그릇을 담으면 폴짝 뛴다

/** 국자를 쥔 손이 도는 자리(몸의 바깥 앞)와 반지름(m) */
const STIR = { x: 0.3, y: 0.86, z: 0.14, wide: 0.035 } as const;

/** 이번 프레임 */
export interface HeroFrame {
  dt: number;
  /** 누르고 있는가, 지금 띠 안인가 */
  isDown: boolean;
  isRight: boolean;
  /** 거품(0..1) — 찰수록 몸을 뒤로 뺀다 */
  foam: number;
  /** 넘쳤는가 · 식었는가 · 그릇에 담는 중인가 · 다 끓였는가 */
  mood: "cook" | "spill" | "cold" | "serve" | "done";
}

/** 내 아바타 */
export class Hero {
  readonly root: THREE.Group;
  private readonly tilt: THREE.Group;
  private readonly way = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private readonly rest = new THREE.Vector3(-0.15, -1, 0.2);
  private time = 0;
  private lean = 0;

  private readonly mitts: Mitts | null;

  constructor(private readonly actor: Actor) {
    this.mitts = actor.rig ? new Mitts(actor.rig, "#f4543b") : null;
    this.root = actor.root;
    this.tilt = actor.tilt;
    this.root.position.set(0, 0, -0.06);
  }

  /** 젓는 손의 자리(세계 좌표) — 재료가 여기서 날아간다 */
  hand(out: THREE.Vector3): THREE.Vector3 {
    const rig = this.actor.rig;
    if (!rig) return out.set(STIR.x, STIR.y, STIR.z);
    return rig.B.LeftHand.getWorldPosition(out);
  }

  update({ dt, isDown, isRight, foam, mood }: HeroFrame) {
    const rig = this.actor.rig;
    if (!rig) return;
    this.time += dt;
    const { time } = this;
    const isHappy = mood === "serve" || mood === "done",
      hopPhase = time * 8,
      bounce = Math.sin(hopPhase),
      hop = isHappy ? Math.abs(bounce) * 0.07 : 0;
    this.tilt.position.y = BODY_CENTER + hop;
    // 거품이 차오르면 몸을 뒤로 뺀다
    const scared = mood === "spill" ? 0.22 : foam * 0.16,
      quick = dt * 8,
      ease = Math.min(1, quick);
    this.lean += (scared - this.lean) * ease;
    const swayPhase = time * 2.2,
      sway = Math.sin(swayPhase) * 0.03,
      bow = 0.08 - this.lean;
    poseBone(rig, "Hips", bow, sway);
    poseBone(rig, "Spine01", 0, 0);
    const nodPhase = time * 4.4,
      beat = isRight ? Math.sin(nodPhase) * 0.05 : 0,
      nod = mood === "cold" ? -0.3 : 0.12 + beat - this.lean * 0.5;
    poseBone(rig, "Head", nod, 0);
    this.root.updateMatrixWorld(true);
    if (mood === "spill" || isHappy) {
      const wavePhase = time * (isHappy ? 9 : 20),
        wave = Math.sin(wavePhase) * 0.25,
        up = 0.05 + wave * 0.5;
      // 팔은 어깨 아래에서 옆·앞으로만 편다 — 머리 위로 들면 소매가 깨져 보인다
      this.way.set(0.9, up, 0.55);
      pointArm(rig, "left", this.way, 0.12);
      this.way.set(-0.9, up, 0.55);
      pointArm(rig, "right", this.way, 0.12);
    } else {
      // 냄비 쪽(화면 오른쪽) 손이 국자를 쥐고 젓는다 — 손은 몸 바깥쪽에 두고 국자가 냄비까지 간다
      const pace = isRight ? 5.5 : 2.4,
        turn = time * pace,
        x = STIR.x + Math.cos(turn) * STIR.wide,
        z = STIR.z + Math.sin(turn) * STIR.wide;
      this.spot.set(x, STIR.y, z);
      reachHand(rig, "left", this.spot);
      // 반대쪽 손: 누르면 불 손잡이를 잡는다
      if (isDown) {
        this.spot.set(KNOB.x, KNOB.y, KNOB.z);
        reachHand(rig, "right", this.spot);
      } else pointArm(rig, "right", this.rest, 0.25);
    }
    followHand(rig);
    this.mitts?.follow();
    // 요리하는 동안 손가방은 내려놓는다
    const bag = rig.worn.hand;
    if (bag) bag.visible = false;
    this.root.updateMatrixWorld(true);
  }
}
