import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { clamp, swing } from "@/lib/game-kit/maths";
import { Solid } from "@/lib/game-kit/solid";

import { ramp } from "./beat";
import type { Diver } from "./rules";
import { offUpright } from "./rules";

// 물 위의 것들: 튜브, 갈매기, 넥타이를 맨 고무 오리. 오리들은 물보라가 칠 때마다 들썩이고, 배치기에는 날아간다

/** 튜브의 한 칸 · 눕힌 각(rad) */
const SLICE = Math.PI / 6,
  FLAT = Math.PI / 2;
const CUT = { corner: 2, radius: 0.04, sides: 24, ball: [22, 14] } as const;
/** 오리들이 떠 있는 자리 */
const FLOCK = [
  { x: -1.64, z: -3.46, turn: 0.5, tie: "#e5484d" },
  { x: 1.64, z: -3.38, turn: -0.5, tie: "#3b6fd4" },
  { x: 2.9, z: -1.2, turn: -0.9, tie: "#3aa76d" },
  { x: -3.1, z: -1.5, turn: 0.9, tie: "#8a55c7" },
] as const;

/** 튜브가 물에 뜬 높이(m) */
const AFLOAT = 0.07;
/** 낀 튜브의 자리: 몸 가운데에서 이만큼(m) 아래 허리 */
const WAIST = -0.12;
/** 벗겨진 튜브가 고래 머리 위에 걸리는 높이(m) */
const SLIPPED = 1.5;
/** 튜브가 물줄기를 타고 오르기 시작하는 때 · 오르는 시간(초) · 오르는 높이(m, 고래 위에 선 머리보다 높다) */
const RIDE = { at: 0.16, long: 0.26, high: 3.6 } as const;
/** 잘못 떨어지는 몸에 눌려 잠기는 깊이(m) · 잠긴 채 옆으로 빠져 솟구치는 때(초)와 자리(m) */
const DUNK = { deep: 1.05, at: 0.1, aside: 2.15 } as const;
/** 옆에서 솟구친 튜브가 넘어오는 폭 · 오르는 높이(m) · 떠 있는 시간(초). 몸 위로 넘어왔다가 제자리로 떨어진다 */
const LEAP = { over: 1, high: 3.9, flop: 1.15, ball: 0.85 } as const;

/** 날아가는 튜브 */
interface Fling {
  at: THREE.Vector3;
  by: THREE.Vector3;
  /** 빠르기가 바뀌는 정도(m/s²) */
  pull: THREE.Vector3;
  age: number;
}

interface Duck {
  mesh: THREE.Group;
  y: number;
  vy: number;
  roll: number;
  spin: number;
}

/** 소품들 */
export class Props {
  readonly root = new THREE.Group();
  readonly tube: THREE.Mesh;
  private readonly gull = new THREE.Group();
  private readonly wings: THREE.Mesh[] = [];
  private readonly ducks: Duck[] = [];
  /** 튜브에 낀 채 고래 머리로 올라왔다 */
  private isWorn = false;
  /** 쏘아 올려지는 몸에서 벗겨지는 중 */
  private isSlipping = false;
  private fling: Fling | null = null;
  /** 이번 번의 튜브는 이미 솟구쳐 날아갔다 */
  private isGone = false;
  /** 몸에 눌려 잠긴 정도(0..1) */
  private dunked = 0;
  /** 튜브를 끼고 있어 갈매기가 높이 떠서 기다렸다 */
  private isHigh = false;
  private hitAt = -1;
  private readonly up = new THREE.Vector3();
  private readonly from = new THREE.Vector3();

  constructor(toy: THREE.Material) {
    const ring = new Solid(CUT);
    for (let i = 0; i < 12; i += 1) {
      const turn = (i / 12) * Math.PI * 2,
        arc = new THREE.TorusGeometry(0.72, 0.2, 14, 5, SLICE),
        color = i % 2 ? "#fff3e2" : "#ff6f91";
      ring.add(arc, color, { turn: [FLAT, 0, turn] });
    }
    this.tube = ring.mesh(toy);
    const bird = new Solid(CUT)
      .ball(0.2, "#ffffff", { size: [0.85, 0.85, 1.5] })
      .ball(0.14, "#ffffff", { at: [0, 0.16, 0.26] })
      .ball(0.05, "#ff9f2e", { at: [0, 0.13, 0.43], size: [0.8, 0.7, 2] })
      .ball(0.024, "#26324d", { at: [0.085, 0.2, 0.36] })
      .ball(0.024, "#26324d", { at: [-0.085, 0.2, 0.36] })
      .ball(0.13, "#8b98ad", { at: [0, 0.02, -0.28], size: [0.9, 0.35, 1.3] })
      .mesh(toy);
    this.gull.add(bird);
    for (const side of [-1, 1]) {
      const armX = side * 0.3,
        tipX = side * 0.62,
        rootX = side * 0.1;
      const wing = new Solid(CUT)
        .ball(0.3, "#a9b6ca", { at: [armX, 0, 0], size: [1.2, 0.14, 0.55] })
        .ball(0.1, "#3c4658", { at: [tipX, 0, -0.02], size: [1.1, 0.3, 0.8] })
        .mesh(toy);
      wing.position.set(rootX, 0.07, 0);
      this.wings.push(wing);
      this.gull.add(wing);
    }
    this.gull.scale.setScalar(1.25);
    this.root.add(this.tube, this.gull);
    for (const { x, z, turn, tie } of FLOCK) {
      const group = new THREE.Group();
      const duck = toyDuck(toy, tie);
      group.add(duck);
      group.position.set(x, 0, z);
      group.rotation.y = turn;
      this.ducks.push({ mesh: group, y: 0, vy: 0, roll: 0, spin: 0 });
      this.root.add(group);
    }
    this.reset();
  }

  reset() {
    this.isWorn = false;
    this.isSlipping = false;
    this.fling = null;
    this.isGone = false;
    this.dunked = 0;
    this.isHigh = false;
    this.hitAt = -1;
    this.tube.visible = false;
    this.gull.visible = false;
    for (const duck of this.ducks) Object.assign(duck, { y: 0, vy: 0, roll: 0, spin: 0 });
  }

  /** 물이 출렁인다. 세면 오리들이 날아간다 */
  rock(power: number) {
    for (const [i, duck] of this.ducks.entries()) {
      const uneven = 1 + ((i * 7) % 5) * 0.12,
        thrown = power * uneven;
      duck.vy = Math.max(duck.vy, thrown);
      duck.spin = power > 3 ? (i % 2 ? 1 : -1) * 11 : 0;
    }
  }

  /** 튜브에 끼었다 */
  wear() {
    this.isWorn = true;
  }

  /** 쏘아 올려지며 낀 튜브가 벗겨져 날아간다 */
  shed() {
    if (!this.isWorn) return;
    this.isWorn = false;
    this.isSlipping = true;
  }

  /** 갈매기가 부딪혔다 */
  bonk() {
    this.hitAt = 0;
    this.from.copy(this.gull.position);
  }

  /** body: 몸의 가운데와 기운 정도 */
  update(diver: Diver, body: THREE.Object3D, dt: number, time: number) {
    this.moveTube(diver, body, dt, time);
    this.moveGull(diver, body.position, dt, time);
    for (const [i, duck] of this.ducks.entries()) {
      duck.vy -= 12 * dt;
      duck.y += duck.vy * dt;
      if (duck.spin !== 0) duck.roll += duck.spin * dt;
      if (duck.y <= 0) {
        duck.y = 0;
        duck.vy = duck.vy < -2 ? -duck.vy * 0.3 : 0;
        duck.spin = 0;
        // 오뚝이처럼 바로 선다
        const rolls = duck.roll / (Math.PI * 2),
          upright = Math.round(rolls) * Math.PI * 2;
        duck.roll += (upright - duck.roll) * ease(7, dt);
      }
      const lag = i * 1.7,
        bob = swing(time, 2, lag) * 0.035;
      duck.mesh.position.y = 0.1 + duck.y + bob;
      duck.mesh.rotation.z = duck.roll + swing(time, 1.6, i) * 0.08;
    }
  }

  /** 끝: 튜브를 그 자리에 눕혀 둔다 */
  float(at: THREE.Vector3, tip: number) {
    this.tube.visible = true;
    this.tube.scale.setScalar(1.1);
    this.tube.position.copy(at);
    this.tube.rotation.set(tip, 0, 0);
  }

  /* ─── 내부 ─────────────────────────── */

  // 튜브는 몸·고래와 한 번도 겹치지 않는다: 꿰이면 물줄기를 타고 머리 위로, 끼면 허리에, 잘못 떨어지면 눌려 잠겼다가 옆에서 솟구친다
  private moveTube(diver: Diver, body: THREE.Object3D, dt: number, time: number) {
    const { tube } = this,
      { phase, since, jump } = diver;
    if (phase === "done") return;
    if (this.fling) return this.fly(this.fling, dt);
    if (this.isSlipping) return this.slip(diver, body, dt);
    if (this.isWorn) {
      // 몸의 기울기를 그대로 따른다
      const on = phase === "under" ? ramp(since, 0, 0.1) : 1,
        facing = Math.cos(diver.angle),
        entered = (AFLOAT - body.position.y) * Math.sign(facing),
        along = THREE.MathUtils.lerp(entered, WAIST, on),
        tight = phase === "under" ? ramp(since, 0.11, 0.12) : 1,
        loose = 1.45 - tight * 0.2;
      tube.visible = true;
      tube.scale.setScalar(loose);
      tube.quaternion.copy(body.quaternion);
      tube.position.set(0, along, 0).applyQuaternion(body.quaternion).add(body.position);
      return;
    }
    const isOver = phase === "sit" || phase === "ready";
    if (isOver && tube.visible && this.dunked === 0) {
      // 물줄기 꼭대기에서 다음 일의 반대쪽으로 떨어진다
      const aside = -jump.side * 5;
      this.throwOff(aside, 3, 14);
      return;
    }
    if (isOver) this.isGone = false;
    tube.visible = jump.twist === "tube" && !isOver && !this.isGone;
    if (!tube.visible) {
      this.dunked = 0;
      return;
    }
    if (phase === "flop" || phase === "ball") {
      // 잠긴 채 발 쪽으로 빠져나가 솟구친다
      const side = Math.sin(diver.angle) > 0 ? -1 : 1,
        out = ramp(since, 0, DUNK.at) * DUNK.aside,
        x = side * out,
        y = AFLOAT - DUNK.deep,
        long = phase === "flop" ? LEAP.flop : LEAP.ball;
      this.dunked = 1;
      tube.scale.setScalar(1);
      tube.position.set(x, y, 0.3);
      if (since < DUNK.at) return;
      this.isGone = true;
      const over = (-side * LEAP.over * 4) / long,
        up = (LEAP.high * 4) / long,
        back = (-over * 2) / long,
        pull = (up * 2) / long;
      this.throwOff(over, up, pull, back);
      return;
    }
    const isAir = phase === "air",
      // 고래가 물러난 자리로 흘러 들어온다
      come = isAir ? ramp(since, 0.4, 0.6) : 1,
      wanted = isAir && diver.left < 0.1 && isWrong(diver) ? 1 : 0;
    const dunked = this.dunked + (wanted ? dt : -dt) * 14;
    this.dunked = clamp(dunked, 0, 1);
    const ride = phase === "under" ? ramp(since, RIDE.at, RIDE.long) : 0,
      // 고무 튜브라 몸이 지나는 동안 늘어난다
      near = isAir ? 1 - ramp(diver.left, 0.08, 0.13) : 1 - ride,
      offset = (1 - come) * 3.2,
      y = AFLOAT + swing(time, 3) * 0.03 - this.dunked * DUNK.deep + ride * RIDE.high,
      pitch = swing(time, 2.2) * 0.05,
      yaw = time * 0.6 + ride * 3,
      roll = swing(time, 2.7) * 0.05,
      stretched = 1 + near * 0.5;
    tube.scale.setScalar(stretched);
    // 기운 몸이 물을 지나는 자리로 구멍을 맞춘다
    const up = this.up.set(0, 1, 0).applyQuaternion(body.quaternion),
      steep = Math.abs(up.y) < 0.5 ? 0 : (y - body.position.y) / up.y,
      along = clamp(steep, -1.1, 1.1) * near * 0.85,
      x = offset + up.x * along,
      z = up.z * along;
    tube.position.set(x, y, z);
    tube.rotation.set(pitch, yaw, roll);
  }

  // 낀 튜브가 벗겨진다: 확 늘어나 제자리에 남고, 발이 다 빠져나간 뒤 날아간다
  private slip(diver: Diver, body: THREE.Object3D, dt: number) {
    const { tube } = this,
      popped = 1.25 + ramp(diver.since, 0, 0.05) * 0.35;
    tube.visible = true;
    tube.scale.setScalar(popped);
    tube.rotation.set(0, 0, 0);
    const low = tube.position.y - dt * 5;
    tube.position.y = Math.max(SLIPPED, low);
    if (body.position.y - tube.position.y < 1.4) return;
    this.isSlipping = false;
    const aside = -diver.jump.side * 5;
    this.throwOff(aside, 2, 14);
  }

  private throwOff(aside: number, up: number, down: number, back = 0) {
    const at = this.tube.position.clone(),
      by = new THREE.Vector3(aside, up, 0.4),
      pull = new THREE.Vector3(back, -down, 0);
    this.fling = { at, by, age: 0, pull };
  }

  private fly(fling: Fling, dt: number) {
    const { tube } = this,
      { at, by, pull } = fling;
    fling.age += dt;
    by.addScaledVector(pull, dt);
    at.addScaledVector(by, dt);
    const settled = tube.scale.x + (1 - tube.scale.x) * ease(8, dt),
      turn = -Math.sign(at.x) * fling.age * 5;
    tube.scale.setScalar(settled);
    tube.position.copy(at);
    tube.rotation.set(0, 0, turn);
    if (at.y > -0.95 || by.y > 0) return;
    this.fling = null;
    this.dunked = 0;
    tube.visible = false;
  }

  private moveGull(diver: Diver, body: THREE.Vector3, dt: number, time: number) {
    const { gull } = this,
      { jump, phase, untilGull, since } = diver,
      flap = swing(time, 17);
    for (const [i, wing] of this.wings.entries())
      wing.rotation.z = (i === 0 ? -1 : 1) * (0.25 + flap * 0.55);
    if (this.hitAt >= 0) {
      // 핑그르르 돌며 튕겨 나간다
      this.hitAt += dt;
      const t = this.hitAt;
      gull.visible = t < 1;
      const x = this.from.x + jump.side * t * 3.2,
        y = this.from.y + t * 2 - t * t * 5,
        tumble = t * 9,
        roll = t * 11;
      gull.position.set(x, y, this.from.z);
      gull.rotation.set(tumble, 0, roll);
      if (t >= 1) this.hitAt = -1;
      return;
    }
    const isSitting = phase === "sit" && jump.twist === "gull";
    gull.visible = isSitting || untilGull !== null;
    if (isSitting) {
      // 쏘기 전부터 옆에서 기다린다
      this.isHigh = this.isWorn;
      // 몸이 튜브를 끼고 있으면 튜브 위에서 기다린다
      const come = ramp(since, 0, 0.3),
        stay = this.isHigh ? 1.3 : 1.1,
        high = this.isHigh ? 2.6 : 1.75,
        x = jump.side * (stay + (1 - come) * 1.5),
        y = high + swing(time, 6) * 0.08,
        facing = -jump.side * 1.1;
      gull.position.set(x, y, 0.2);
      gull.rotation.set(0, facing, 0);
      return;
    }
    if (untilGull === null) return;
    const near = 1 - ramp(untilGull, 0, 0.14),
      spare = this.isHigh ? 1 - ramp(since, 0.1, 0.4) : 0,
      x = jump.side * THREE.MathUtils.lerp(1.33, 1.02, near),
      hover = 0.25 + swing(time, 5) * 0.15 + spare * 0.5,
      y = body.y + THREE.MathUtils.lerp(hover, 0.25, near),
      pitch = near * 0.4,
      facing = -jump.side * (1.1 + near * 0.3);
    // 몸 뒤쪽에서 다가온다: 지금 몇 도인지 보이는 몸을 가리지 않는다
    gull.position.set(x, y, -0.68);
    gull.rotation.set(pitch, facing, 0);
  }
}

/* ─── 내부 ─────────────────────────── */

// 이대로면 튜브 구멍으로 들어가지 못하나: 누웠거나 아직 말고 있다
function isWrong(diver: Diver): boolean {
  if (diver.isSet) return false;
  return diver.isHeld || offUpright(diver.angle) > diver.wide;
}

function toyDuck(toy: THREE.Material, tie: string): THREE.Mesh {
  return new Solid(CUT)
    .ball(0.24, "#ffd23f", { at: [0, 0.06, 0], size: [1, 0.78, 1.2] })
    .ball(0.1, "#ffd23f", { at: [0, 0.15, -0.27], size: [0.9, 0.8, 1] })
    .ball(0.17, "#ffd23f", { at: [0, 0.34, 0.1] })
    .ball(0.06, "#ff8a2b", { at: [0, 0.31, 0.27], size: [1.25, 0.55, 1.1] })
    .ball(0.024, "#26324d", { at: [0.075, 0.38, 0.235] })
    .ball(0.024, "#26324d", { at: [-0.075, 0.38, 0.235] })
    .box([0.055, 0.05, 0.03], tie, { at: [0, 0.2, 0.265] }, 0.012)
    .box([0.075, 0.15, 0.03], tie, { at: [0, 0.1, 0.3], turn: [-0.15, 0, 0] }, 0.012)
    .mesh(toy);
}
