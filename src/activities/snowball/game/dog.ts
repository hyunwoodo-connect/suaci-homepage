import type { Rng } from "@/lib/game-kit/random";

import { distance } from "./math";
import type { Ball } from "./round";
import type { Spot } from "./town";
import { EDGE } from "./town";

// 강아지: 어슬렁거리다 눈덩이로 다가와, 몸을 웅크려 겨눈 뒤 곧장 달려든다. 겨눈 뒤에는 방향을 바꾸지 않아 비킬 수 있다

/** 하는 짓: 어슬렁 · 다가오기 · 겨누기 · 달려들기 · 털기 */
export type DogMood = "roam" | "trot" | "aim" | "dash" | "shake";

/** 겨누는 시간(초) · 달려드는 빠르기(m/s)와 거리(m) */
export const AIM = 0.85;
const DASH = 7,
  LONG = 6.5,
  NEAR = 3.6;

/** 강아지 */
export class Dog implements Spot {
  x: number;
  z: number;
  /** 보는 쪽 */
  wayX = 0;
  wayZ = 1;
  mood: DogMood = "roam";
  /** 지금 짓을 시작하고 지난 시간(초) */
  since = 0;
  speed = 0;
  private wait = 1.5;
  private goal: Spot;

  constructor(private readonly rng: Rng) {
    const side = rng() < 0.5 ? -1 : 1;
    this.x = side * 7.4;
    this.z = -3.6;
    this.goal = { x: this.x, z: this.z };
  }

  get isDashing(): boolean {
    return this.mood === "dash";
  }

  /** 한 걸음. 겨누기 시작한 순간에 true. keepOff: 막힌 데서 밀어내고 막혔는지 알린다 */
  step(dt: number, ball: Ball, isAwake: boolean, keepOff: (spot: Spot) => boolean): boolean {
    this.since += dt;
    let isAiming = false;
    if (this.mood === "roam") {
      this.wait -= dt;
      if (isAwake && this.wait <= 0) this.turnTo("trot");
      else this.roam(dt);
    } else if (this.mood === "trot") {
      const far = this.look(ball.x, ball.z);
      if (!isAwake || this.since > 6) this.rest();
      else if (far < NEAR + ball.r) {
        this.turnTo("aim");
        isAiming = true;
      } else this.go(dt, 3.6);
    } else if (this.mood === "aim") {
      this.speed = 0;
      // 마지막 0.3초는 겨눈 쪽을 지킨다: 구르는 앞을 조금 내다본다
      const ahead = AIM - this.since + 0.25,
        x = ball.x + ball.vx * ahead * 0.6,
        z = ball.z + ball.vz * ahead * 0.6;
      if (this.since < AIM - 0.3) this.look(x, z);
      if (this.since >= AIM) this.turnTo("dash");
    } else if (this.mood === "dash") {
      this.go(dt, DASH);
      if (this.since * DASH > LONG) this.turnTo("shake");
    } else {
      this.speed = 0;
      if (this.since > 0.9) this.rest();
    }
    const wasDashing = this.isDashing,
      isStuck = keepOff(this);
    if (isStuck && wasDashing) this.turnTo("shake");
    return isAiming;
  }

  /** 눈덩이에 박고 튕겨 난다 */
  bounceOff(nx: number, nz: number) {
    this.nudge(nx, nz, 0.35);
    this.turnTo("shake");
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

  private rest() {
    this.turnTo("roam");
    this.wait = 2.6 + this.rng() * 2.4;
    this.pick();
  }

  private pick() {
    this.goal = {
      x: (this.rng() * 2 - 1) * (EDGE.x - 1.5),
      z: (this.rng() * 2 - 1) * (EDGE.z - 1.5),
    };
  }

  private roam(dt: number) {
    const far = distance(this.goal, this);
    if (far < 0.4 || this.since > 5) {
      this.since = 0;
      this.pick();
    }
    this.look(this.goal.x, this.goal.z);
    this.go(dt, 1.3);
  }

  private look(x: number, z: number): number {
    const dx = x - this.x,
      dz = z - this.z,
      far = Math.hypot(dx, dz) || 1;
    this.wayX = dx / far;
    this.wayZ = dz / far;
    return far;
  }

  private go(dt: number, speed: number) {
    this.speed = speed;
    this.x += this.wayX * speed * dt;
    this.z += this.wayZ * speed * dt;
  }
}
