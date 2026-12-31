import type { Rng } from "@/lib/game-kit/random";

import type { Block } from "./town";

// 제설차: 길을 따라 이쪽 끝에서 저쪽 끝으로 달린다. 오기 전에 길 가가 깜빡이고 경적이 울린다

/** 알리는 시간(초) · 빠르기(m/s) · 나타나고 사라지는 자리(m) */
export const HONK = 1.7;
const SPEED = 7.5,
  FAR = 14;

/** 제설차 */
export class Plow {
  x = -FAR;
  /** 가는 쪽: 1 = 오른쪽 */
  way: 1 | -1 = 1;
  state: "away" | "honk" | "run" = "away";
  since = 0;
  /** 부딪히는 모양 */
  readonly shape: Block;
  private wait = 2;

  constructor(
    private readonly rng: Rng,
    readonly z: number,
  ) {
    this.shape = {
      kind: "car",
      x: -FAR,
      z,
      halfX: 1.05,
      halfZ: 0.55,
      r: 0.45,
      hasSnow: false,
    };
  }

  get isRunning(): boolean {
    return this.state === "run";
  }

  /** 한 걸음. 경적을 울리는 순간에 true */
  step(dt: number, isDriving: boolean): boolean {
    this.since += dt;
    if (this.state === "away") {
      if (!isDriving || this.since < this.wait) return false;
      this.state = "honk";
      this.since = 0;
      this.way = this.rng() < 0.5 ? -1 : 1;
      const from = -this.way * FAR;
      this.moveTo(from);
      return true;
    }
    if (this.state === "honk") {
      if (this.since < HONK) return false;
      this.state = "run";
      this.since = 0;
      return false;
    }
    const next = this.x + this.way * SPEED * dt;
    this.moveTo(next);
    if (Math.abs(next) <= FAR) return false;
    this.state = "away";
    this.since = 0;
    this.wait = 3 + this.rng() * 3;
    return false;
  }

  /* ─── 내부 ─────────────────────────── */

  private moveTo(x: number) {
    this.x = x;
    this.shape.x = x;
  }
}
