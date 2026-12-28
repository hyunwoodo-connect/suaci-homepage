import { RUSH_BONUS, roundScore } from "./grade";
import type { Order, Step } from "./orders";
import { RUSH_SECONDS, TWIST_AFTER, twisted } from "./orders";
import type { ProductId } from "./products";

// 한 판의 흐름: 주문의 바를 것을 따라가다가, 네 가지를 바르면 사정이 한 번 바뀌고 그때부터 막판이다

/** 한 판 */
export class Round {
  steps: readonly Step[];
  /** 사정이 바뀐 때(ms). 아직이면 null */
  private twistedAt: number | null = null;
  /** 다 바른 때(ms). 아직이면 null */
  private doneAt: number | null = null;

  constructor(readonly order: Order) {
    this.steps = order.steps;
  }

  /** 사정이 바뀌었나 */
  get isTwisted(): boolean {
    return this.twistedAt !== null;
  }

  /** 바를 것 가운데 다 바른 것 */
  done(applied: readonly ProductId[]): ProductId[] {
    return this.steps.map((step) => step.product).filter((id) => applied.includes(id));
  }

  /** 다 발랐나 */
  isComplete(applied: readonly ProductId[]): boolean {
    return this.done(applied).length === this.steps.length;
  }

  /** 바른 것이 달라질 때마다 부른다. 이번에 사정이 바뀌었으면 true */
  update(applied: readonly ProductId[], now: number): boolean {
    const done = this.done(applied);
    let hasTwisted = false;
    if (this.twistedAt === null && done.length >= TWIST_AFTER && !this.isComplete(applied)) {
      this.steps = twisted(this.steps, done, this.order.twist);
      this.twistedAt = now;
      hasTwisted = true;
    }
    const isComplete = this.isComplete(applied);
    if (isComplete && this.doneAt === null) this.doneAt = now;
    if (!isComplete) this.doneAt = null;
    return hasTwisted;
  }

  /** 막판에 남은 시간의 몫(1 → 0). 사정이 바뀌기 전이면 null */
  rushLeft(now: number): number | null {
    if (this.twistedAt === null) return null;
    const until = this.doneAt ?? now,
      spent = (until - this.twistedAt) / 1000,
      left = 1 - spent / RUSH_SECONDS;
    return Math.max(0, left);
  }

  /** 하지 말라는데 바른 것 */
  avoided(applied: readonly ProductId[]): ProductId[] {
    return this.order.avoid.filter((id) => applied.includes(id));
  }

  /** 막판을 제시간에 끝낸 몫(0~1): 반 넘게 남기고 끝냈으면 다 받고, 시간을 넘겼으면 못 받는다 */
  rushShare(now: number): number {
    const left = this.rushLeft(now),
      doubled = (left ?? 0) * 2;
    return Math.min(1, doubled);
  }

  /** 막판을 제시간에 끝내 얹는 점수(끝 카드에 찍는다) */
  rushBonus(now: number): number {
    const points = this.rushShare(now) * RUSH_BONUS;
    return Math.round(points);
  }

  /** 이번 판의 점수(0~100). scoreOf 는 제품 하나를 얼마나 잘 발랐나 */
  score(applied: readonly ProductId[], scoreOf: (id: ProductId) => number, now: number): number {
    const steps = this.steps.map((step) => scoreOf(step.product)),
      rush = this.rushShare(now),
      avoided = this.avoided(applied).length;
    return roundScore(steps, rush, avoided);
  }
}
