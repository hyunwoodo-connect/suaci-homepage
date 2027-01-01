import type { Rng } from "@/lib/game-kit/random";

import type { Field } from "./field";
import type { Spot } from "./town";
import { EDGE } from "./town";

// 강아지: 새 눈을 좋아한다. 눈덩이가 가려는 쪽의 흰 눈으로 먼저 달려가 파헤치며 뒹군다 — 그 자리의 눈은 못 쓴다

/** 하는 짓: 앉아 있기 · 달려가기 · 파헤치기 */
export type DogMood = "sit" | "run" | "dig";

/** 파헤치는 시간(초) */
const DIG = 1.5;
const RUN = 5.2,
  /** 달린 발자국 · 다 파헤친 자리의 반지름(m) */
  PAW = 0.28,
  HOLE = 0.95;
/** 이만큼 파헤치면 지쳐서 눕는다 */
const HOLES = 7;

/** 강아지 */
export class Dog implements Spot {
  x: number;
  z: number;
  /** 보는 쪽 */
  wayX = 0;
  wayZ = -1;
  mood: DogMood = "sit";
  /** 지금 짓을 시작하고 지난 시간(초) */
  since = 0;
  speed = 0;
  private wait = 0.8;
  private holes = 0;
  private goal: Spot;

  constructor(
    private readonly rng: Rng,
    home: Spot,
  ) {
    this.x = home.x;
    this.z = home.z;
    this.goal = home;
  }

  /** 한 걸음. 파헤치기 시작한 순간에 true. near: 눈덩이가 곧 지날 자리 */
  step(dt: number, near: Spot, isAwake: boolean, field: Field): boolean {
    this.since += dt;
    if (this.mood === "sit") {
      this.speed = 0;
      this.wait -= dt;
      if (isAwake && this.wait <= 0 && !this.isTired) this.chase(near, field);
      return false;
    }
    if (this.mood === "run") {
      const far = this.look(this.goal);
      this.speed = RUN;
      this.x += this.wayX * RUN * dt;
      this.z += this.wayZ * RUN * dt;
      field.clear(this.x, this.z, PAW);
      if (far > 0.3 && this.since < 4) return false;
      this.turnTo("dig");
      this.holes += 1;
      return true;
    }
    this.speed = 0;
    const share = this.since / DIG,
      dug = Math.min(1, share),
      reach = PAW + (HOLE - PAW) * dug;
    field.clear(this.x, this.z, reach);
    const nap = 1.4 + this.rng() * 1.4;
    if (this.since >= DIG) this.rest(nap);
    return false;
  }

  /** 실컷 놀아서 더는 파헤치지 않는다 */
  get isTired(): boolean {
    return this.holes >= HOLES;
  }

  /** 눈덩이가 밀면 비켜선다 */
  nudge(nx: number, nz: number, deep: number) {
    this.x += nx * deep;
    this.z += nz * deep;
  }

  /* ─── 내부 ─────────────────────────── */

  private turnTo(mood: DogMood) {
    this.mood = mood;
    this.since = 0;
  }

  private rest(wait: number) {
    this.turnTo("sit");
    this.wait = wait;
  }

  // 눈덩이 둘레에서 아직 흰 눈을 찾아 달려간다. 없으면 조금 더 앉아 있는다
  private chase(near: Spot, field: Field) {
    for (let tries = 0; tries < 10; tries += 1) {
      const angle = this.rng() * Math.PI * 2,
        far = 1.8 + this.rng() * 2.4,
        x = near.x + Math.cos(angle) * far,
        z = near.z + Math.sin(angle) * far,
        isOut = Math.abs(x) > EDGE.x - 0.9 || Math.abs(z) > EDGE.z - 0.9;
      if (isOut || field.at(x, z) < 0.6) continue;
      this.goal = { x, z };
      this.turnTo("run");
      return;
    }
    this.wait = 0.6;
  }

  private look(goal: Spot): number {
    const dx = goal.x - this.x,
      dz = goal.z - this.z,
      far = Math.hypot(dx, dz) || 1;
    this.wayX = dx / far;
    this.wayZ = dz / far;
    return far;
  }
}
