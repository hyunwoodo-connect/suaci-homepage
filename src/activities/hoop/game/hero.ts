import * as THREE from "three";

import { danceFrame, stepOf } from "@/lib/avatar/dance";
import type { ArmSide } from "@/lib/avatar/rig-arm";
import { pointArm } from "@/lib/avatar/rig-arm";
import type { Rig } from "@/lib/avatar/rig-body";
import { followHand } from "@/lib/avatar/rig-hand";
import type { Actor } from "@/lib/game-kit/actor";
import { BODY_CENTER } from "@/lib/game-kit/actor";
import { flop } from "@/lib/game-kit/flop";
import { unit } from "@/lib/game-kit/maths";
import { Solid } from "@/lib/game-kit/solid";

import type { Hoop, Slot, Way } from "./rules";
import { DROOP, isSpinning } from "./rules";

// 후프를 건 사람: 걸린 자리마다 그 마디가 돈다. 많이 걸수록 온몸으로 허우적대고, 목에 걸면 어지럽다

const ROUND = Math.PI * 2;
/** 허리가 도는 반지름(m) */
const SWAY = 0.07;
const MAT = new THREE.Vector3(-0.72, 0.05, -0.95);
/** 화면의 왼쪽은 아바타의 오른팔이다 */
const ARMS: readonly (readonly [Slot, ArmSide, number])[] = [
  ["left", "right", -1],
  ["right", "left", 1],
];

const way = new THREE.Vector3(),
  spare = new THREE.Vector3();

/** 내 아바타의 몸짓 */
export class Hero {
  /** 후프가 걸리는 자리(세계) */
  readonly anchors: Record<Slot, THREE.Vector3> = {
    waist: new THREE.Vector3(0, 0.55, 0),
    knees: new THREE.Vector3(0, 0.25, 0),
    left: new THREE.Vector3(-0.5, 0.9, 0),
    right: new THREE.Vector3(0.5, 0.9, 0),
    neck: new THREE.Vector3(0, 0.95, 0),
  };
  /** 머리 위(세계) */
  readonly crown = new THREE.Vector3(0, 1.6, 0);
  /** 목에 후프를 걸면 머리 위를 도는 별 */
  private readonly stars = new THREE.Group();
  private readonly home = new THREE.Vector3();
  /** 자리마다 도는 정도(0~1) — 걸리고 떨어질 때 튀지 않게 천천히 따라간다 */
  private readonly effort: Record<Slot, number> = {
    waist: 0,
    knees: 0,
    left: 0,
    right: 0,
    neck: 0,
  };
  private slump = 0;
  private busy = 0;
  /** 쓸어 준 순간의 몸짓: 자리와 방향, 남은 세기 */
  private thrust: { slot: Slot; way: Way; power: number } | null = null;

  constructor(
    private readonly actor: Actor,
    toy: THREE.Material,
  ) {
    for (let i = 0; i < 3; i += 1) {
      const shape = starShape(),
        star = new Solid().add(shape, "#ffe04a").mesh(toy, false);
      const angle = (i / 3) * ROUND,
        x = Math.cos(angle) * 0.3,
        z = Math.sin(angle) * 0.3;
      star.position.set(x, 0, z);
      this.stars.add(star);
    }
    this.stars.visible = false;
  }

  /** 무대에 세울 것 */
  get extras(): THREE.Object3D {
    return this.stars;
  }

  reset() {
    for (const slot of Object.keys(this.effort) as Slot[]) this.effort[slot] = 0;
    this.slump = 0;
    this.busy = 0;
    this.thrust = null;
    const { root } = this.actor;
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    root.scale.setScalar(1);
  }

  /** 그 자리의 후프를 쓸어 주었다. 톡 건드린 것이면 power 가 작다 */
  push(slot: Slot, toward: Way, power = 1) {
    this.thrust = { slot, way: toward, power };
  }

  update(dt: number, time: number, hoops: readonly Hoop[], isIdle: boolean, rested: number) {
    const { root, rig } = this.actor;
    this.stars.visible = false;
    if (rested > 0.8) {
      const since = rested - 0.8;
      flop(root, rig, { from: this.home, to: MAT }, since);
      return;
    }
    if (!rig) return;
    const closing = -7 * dt,
      share = 1 - Math.exp(closing),
      isOver = rested >= 0,
      isStunned = !isIdle && !isOver && hoops.length === 0,
      worn = hoops.filter((hoop) => hoop.flight <= 0),
      shaky = worn.filter((hoop) => !isSpinning(hoop)).length,
      crowded = (worn.length - 1) / 4,
      busyWanted = isOver ? 0 : unit(crowded),
      slumpWanted = isStunned ? 1 : 0;
    this.busy += (busyWanted - this.busy) * share;
    this.slump += (slumpWanted - this.slump) * share;
    for (const slot of Object.keys(this.effort) as Slot[]) {
      const hoop = worn.find((each) => each.slot === slot),
        left = hoop ? hoop.vigor / DROOP : 0,
        wanted = !hoop || isOver ? 0 : 0.55 + 0.45 * unit(left);
      this.effort[slot] += (wanted - this.effort[slot]) * share;
    }
    const waist = this.swingOf("waist", worn),
      knees = this.swingOf("knees", worn),
      neck = this.swingOf("neck", worn),
      { busy, slump } = this,
      step = stepOf("stand", time),
      side = waist.x + knees.x * 0.5,
      front = waist.z + knees.z * 0.4;
    this.ease(dt);
    const shove = (slot: Slot) =>
      this.thrust?.slot === slot ? this.thrust.way * this.thrust.power : 0;
    const hip = shove("waist") + shove("knees") * 0.6,
      nudge = shove("neck");
    step.x = side * SWAY + hip * 0.09;
    step.hipSide = -side * 0.2 - hip * 0.22;
    step.chestSide = side * 0.16 + hip * 0.2;
    step.hipTurn = front * 0.16;
    step.chestTurn = -front * (0.08 + busy * 0.16);
    step.headSide = -side * 0.06 + neck.x * 0.24 + nudge * 0.3 + slump * 0.16;
    step.nod = neck.z * 0.2 + slump * 0.2 + Math.abs(hip) * 0.06;
    const bob = Math.abs(front) * busy;
    step.crouch = 0.1 + busy * 0.16 + bob * 0.1 + Math.abs(knees.z) * 0.14 + slump * 0.14;
    step.kickL = Math.max(0, knees.x) * 0.16;
    step.kickR = Math.max(0, -knees.x) * 0.16;
    const hopped = rested / 0.55,
      hopAt = unit(hopped) * Math.PI,
      lift = isOver ? Math.sin(hopAt) * 0.22 : 0;
    danceFrame(rig, step, -BODY_CENTER, lift);
    rig.hold.position.z = front * SWAY;
    this.spread(rig, worn, time, shaky);
    if (rig.worn.hand) rig.worn.hand.visible = false;
    root.updateMatrixWorld(true);
    this.measure(rig);
    this.stars.visible = this.effort.neck > 0.3;
    this.stars.position.copy(this.crown);
    this.stars.rotation.y = time * 4;
  }

  /* ─── 내부 ─────────────────────────── */

  private ease(dt: number) {
    if (!this.thrust) return;
    const fading = -6 * dt;
    this.thrust.power *= Math.exp(fading);
    if (this.thrust.power < 0.02) this.thrust = null;
  }

  // 그 자리의 몸이 후프와 함께 도는 만큼(x 는 화면 오른쪽, z 는 앞). 몸은 후프가 밀린 반대로 간다
  private swingOf(slot: Slot, worn: readonly Hoop[]): { x: number; z: number } {
    const hoop = worn.find((each) => each.slot === slot),
      effort = this.effort[slot];
    if (!hoop) return { x: 0, z: 0 };
    const phase = -hoop.way * hoop.angle * ROUND;
    return { x: -Math.cos(phase) * effort, z: -Math.sin(phase) * effort };
  }

  // 두 팔: 옆으로 펴서 균형을 잡고, 후프를 걸면 그 팔이 원을 그린다. 급하면 파닥인다
  private spread(rig: Rig, worn: readonly Hoop[], time: number, shaky: number) {
    const { slump, busy } = this;
    for (const [slot, side, outward] of ARMS) {
      const hoop = worn.find((each) => each.slot === slot),
        effort = this.effort[slot],
        phase = hoop ? hoop.way * hoop.angle * ROUND : 0,
        flapAt = time * 15 + outward,
        flap = Math.sin(flapAt) * Math.min(2, shaky) * 0.07 * busy,
        waveAt = time * 3.4 + outward * 1.5,
        wave = Math.sin(waveAt) * 0.05,
        shoved = this.thrust?.slot === slot ? this.thrust.way * this.thrust.power : 0,
        y = -0.2 - Math.sin(phase) * 0.13 * effort + flap + wave - shoved * 0.2 - slump * 1.1,
        z = 0.14 + Math.cos(phase) * 0.13 * effort;
      way.set(outward, y, z);
      const bend = 0.08 + slump * 0.1;
      pointArm(rig, side, way, bend);
    }
    followHand(rig);
  }

  private measure({ B }: Rig) {
    const { waist, knees, neck, left, right } = this.anchors;
    B.Hips?.getWorldPosition(waist);
    B.LeftLeg?.getWorldPosition(knees);
    B.RightLeg?.getWorldPosition(spare);
    knees.lerp(spare, 0.5);
    B.neck?.getWorldPosition(neck);
    B.Head?.getWorldPosition(this.crown);
    this.crown.y += 0.64;
    for (const [at, name] of [
      [left, "Right"],
      [right, "Left"],
    ] as const) {
      B[`${name}ForeArm`]?.getWorldPosition(at);
      B[`${name}Hand`]?.getWorldPosition(spare);
      at.lerp(spare, 0.45);
    }
  }
}

function starShape(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i += 1) {
    const far = i % 2 === 0 ? 0.075 : 0.036,
      angle = (i / 10) * ROUND + Math.PI / 2,
      x = Math.cos(angle) * far,
      y = Math.sin(angle) * far;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.025,
    bevelSize: 0.01,
    bevelThickness: 0.01,
    bevelSegments: 2,
  });
}
