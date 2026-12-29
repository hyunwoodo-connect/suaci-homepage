import * as THREE from "three";

import { pointArm, reachHand, shoulderAt } from "@/lib/avatar/rig-arm";
import type { ArmSide } from "@/lib/avatar/rig-arm";
import { fistCenter, gripHand } from "@/lib/avatar/rig-grip";
import { followHand } from "@/lib/avatar/rig-hand";
import { poseBone } from "@/lib/avatar/rig-pose";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";

import { GRIP, SEAT_BACK, SUPPER_PULL } from "./props";
import { LEVER, POT, SUPPER } from "./stage";

// 냄비 앞의 사람: 한 손(화면 오른쪽)은 국자를 쥐고 어깨에서 크게 젓고, 다른 손은 불 손잡이를 쥐고 민다.
// 두 손은 늘 쥔 주먹이고 쥔 것을 놓지 않는다 — 국자와 손잡이는 이 주먹의 자리에 건다(Game).
// 팔꿈치는 깊게 접지 않는다: 손을 어깨에서 앞으로 뻗은 자리에만 둔다

/** 국자 머리가 냄비 안에서 도는 반지름(m), 국자 머리에서 쥔 주먹까지(국자 길이와 같다) */
const STIR = 0.05,
  HOLD = new THREE.Vector3(0.13, 0.205, -0.175);
/** 국자를 들어 보일 때: 어깨에서 주먹까지, 주먹에서 국자 머리 쪽 */
const SHOW = new THREE.Vector3(0.09, -0.1, 0.28),
  SHOW_WAY = new THREE.Vector3(-0.08, 0.26, 0.2);
/** 불 손잡이의 기울기(rad): 약한 불(몸 쪽) · 센 불(냄비 쪽) */
const WEAK = -0.42,
  STRONG = 0.12;
/** 서 있는 자리(z), 앉으며 내려가는 높이 */
const STAND = 0,
  SEAT_DROP = 0.45;
/** 젓가락 끝에서 쥔 주먹까지 — 주먹은 입보다 아래·바깥에 둔다(얼굴을 가리지 않는다) */
const PINCH = new THREE.Vector3(0.14, -0.035, -0.085);

/** 이번 프레임 */
export interface HeroFrame {
  dt: number;
  /** 누르고 있는가, 지금 띠 안인가 */
  isDown: boolean;
  isRight: boolean;
  /** 넘침 거품(0..1) — 찰수록 몸을 뒤로 뺀다 */
  foam: number;
  /** 냄비의 물 높이(바닥에서, m) — 국자 머리가 여기서 돈다 */
  surface: number;
  /** 전화에 한눈파는 중인가 */
  isGlancing: boolean;
  /** 끓이는 중 · 넘쳤다 · 식었다 · 그릇에 담는 중 · 저녁상에서 먹는 중 */
  mood: "cook" | "spill" | "cold" | "serve" | "eat";
  /** 먹는 중: 젓가락을 든 정도(0 = 그릇, 1 = 입 앞) */
  bite: number;
}

/** 내 아바타 */
export class Hero {
  readonly root: THREE.Group;
  /** 국자(젓가락)를 쥔 주먹의 가운데와 그 끝이 향하는 곳, 불 손잡이를 쥔 주먹의 가운데(세계) */
  readonly ladleAt = new THREE.Vector3();
  readonly ladleTo = new THREE.Vector3();
  readonly leverAt = new THREE.Vector3();
  /** 불 손잡이를 민 정도(0..1) */
  fire = 0;
  private readonly tilt: THREE.Group;
  private readonly goal = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly got = new THREE.Vector3();
  private readonly shown = new THREE.Vector3();
  private readonly rest = new THREE.Vector3(-0.15, -1, 0.25);
  private time = 0;
  private lean = 0;
  private lift = 0;
  private look = 0;
  private startle = 0;

  constructor(private readonly actor: Actor) {
    this.root = actor.root;
    this.tilt = actor.tilt;
    if (!actor.rig) return;
    gripHand(actor.rig, "left");
    gripHand(actor.rig, "right");
  }

  /** 움찔 놀란다(넘쳤을 때, 불이 확 올랐을 때) */
  flinch() {
    this.startle = 1;
  }

  update(frame: HeroFrame) {
    const rig = this.actor.rig;
    if (!rig) return;
    const { dt, isDown, isRight, foam, mood, bite } = frame;
    this.time += dt;
    const { time } = this;
    const isEating = mood === "eat",
      isServing = mood === "serve",
      quick = dt * 9,
      ease = Math.min(1, quick),
      snap = dt * 14,
      fast = Math.min(1, snap),
      calm = this.startle - dt * 2.2;
    this.startle = Math.max(0, calm);
    this.fire += ((isDown ? 1 : 0) - this.fire) * fast;
    // 넘칠 듯하면 몸을 뒤로 빼고, 넘치면 움찔 물러선다
    const over = foam - 0.3,
      brim = Math.max(0, over) * 0.36,
      scared = mood === "spill" ? 0.22 : brim + this.startle * 0.2;
    this.lean += (scared - this.lean) * ease;
    const hopPhase = time * 8,
      bounce = Math.sin(hopPhase),
      hop = isServing ? Math.abs(bounce) * 0.05 : 0,
      seatZ = SUPPER.z + SUPPER_PULL - SEAT_BACK,
      back = this.lean * 0.12;
    const y = isEating ? -SEAT_DROP : 0,
      z = isEating ? seatZ : STAND - back;
    this.root.position.set(0, y, z);
    this.tilt.position.y = BODY_CENTER + hop;
    // 알맞게 끓으면 냄새를 맡으며 흔들거린다
    const isSniffing = isRight && mood === "cook",
      swayPhase = time * (isSniffing ? 4.4 : 2.2),
      sway = Math.sin(swayPhase) * (isSniffing ? 0.07 : 0.025),
      cookBow = 0.02 + this.fire * 0.05 - this.lean,
      bow = isEating ? 0.03 + bite * 0.07 : cookBow;
    // 뼈의 앞뒤 값은 음수가 앞으로 숙이는 쪽이다
    poseBone(rig, "Hips", -bow, sway);
    poseBone(rig, "Spine01", 0, 0);
    const turned = frame.isGlancing ? 1 : 0;
    this.look += (turned - this.look) * ease;
    const sniffPhase = swayPhase * 2,
      sniff = isSniffing ? 0.05 + Math.sin(sniffPhase) * 0.04 : 0,
      droop = mood === "cold" ? 0.13 : 0,
      nod = -0.1 + sniff + droop + bite * 0.06 - this.lean * 0.6;
    const tip = -sway * 0.8,
      yaw = this.look * 0.7;
    poseBone(rig, "Head", -nod, tip, yaw);
    this.root.updateMatrixWorld(true);
    if (isEating) this.eat(bite);
    else this.cook(frame);
    followHand(rig);
    // 요리하는 동안 손가방은 내려놓는다
    const bag = rig.worn.hand;
    if (bag) bag.visible = false;
    this.root.updateMatrixWorld(true);
    fistCenter(rig, "left", this.ladleAt);
    fistCenter(rig, "right", this.leverAt);
  }

  /* ─── 내부 ─────────────────────────── */

  // 끓인다: 국자 머리가 냄비 안에서 돌고 주먹은 그 위에서 같이 돈다. 담을 때·넘칠 때는 국자를 들어 보인다
  private cook({ dt, isRight, surface, mood }: HeroFrame) {
    const rig = this.actor.rig;
    if (!rig) return;
    const isShown = mood === "serve" || mood === "spill",
      quick = dt * 7,
      ease = Math.min(1, quick);
    this.lift += ((isShown ? 1 : 0) - this.lift) * ease;
    const pace = isRight ? 5.5 : 2.6,
      turn = this.time * pace,
      wavePhase = this.time * 9,
      wave = mood === "serve" ? Math.sin(wavePhase) * 0.03 : 0;
    // 국자 머리는 물에 잠겨 돈다
    const scoopX = POT.x + Math.cos(turn) * STIR,
      scoopY = POT.y + surface - 0.03,
      scoopZ = POT.z + Math.sin(turn) * STIR;
    this.ladleTo.set(scoopX, scoopY, scoopZ);
    this.goal.copy(this.ladleTo).add(HOLD);
    shoulderAt(rig, "left", this.shown);
    this.shown.add(SHOW);
    this.shown.y += wave;
    this.goal.lerp(this.shown, this.lift);
    this.shown.add(SHOW_WAY);
    this.ladleTo.lerp(this.shown, this.lift);
    this.reachFist("left", this.goal);
    const angle = WEAK + (STRONG - WEAK) * this.fire;
    const gripY = LEVER.y + Math.cos(angle) * GRIP,
      gripZ = LEVER.z + Math.sin(angle) * GRIP;
    this.goal.set(LEVER.x, gripY, gripZ);
    this.reachFist("right", this.goal);
  }

  // 먹는다: 젓가락 끝이 그릇에서 입 앞까지 오르내린다. 다른 손은 내려 둔다
  private eat(bite: number) {
    const rig = this.actor.rig;
    if (!rig) return;
    const tipY = SUPPER.y + 0.13 + bite * 0.19,
      tipZ = this.root.position.z + 0.42 - bite * 0.11;
    this.ladleTo.set(0.01, tipY, tipZ);
    this.goal.copy(this.ladleTo).add(PINCH);
    this.reachFist("left", this.goal);
    pointArm(rig, "right", this.rest, 0.2);
  }

  // 주먹 가운데를 goal 에 가져간다(reachHand 는 손목을 옮기므로 어긋난 만큼 고쳐 다시 뻗는다)
  private reachFist(side: ArmSide, goal: THREE.Vector3) {
    const rig = this.actor.rig;
    if (!rig) return;
    this.aim.copy(goal);
    for (let pass = 0; pass < 3; pass += 1) {
      reachHand(rig, side, this.aim);
      fistCenter(rig, side, this.got);
      this.aim.add(goal).sub(this.got);
    }
    reachHand(rig, side, this.aim);
  }
}
