import { RUSH_BONUS, roundScore } from "./grade";
import type { Order, Step } from "./orders";
import { TWIST_AFTER, twisted } from "./orders";
import type { ProductId } from "./products";

// 한 판의 흐름: 첫 손길부터 마감 시간이 흐른다. 주문의 바를 것을 따라가다가 네 가지를 바르면 사정이 한 번 바뀐다.
// 마감이 되면 손님은 지금 얼굴 그대로 사진을 찍고 나간다. 다 바르고 일찍 찍으면 남긴 시간이 덤 점수가 된다

/** 손님이 기다려 주는 시간(초): 서툰 손도 일곱 가지를 한 번씩 만져 볼 만큼 */
export const DEADLINE_SECONDS = 100;
/** 시간을 이만큼(몫) 넘게 남기고 찍으면 덤 점수를 다 받는다 — 잘하는 손끼리도 빠르기로 갈리게 넉넉히 잡는다 */
const FULL_BONUS_LEFT = 0.6;
/** 하나만 남으면 손님이 재촉한다: 마감이 이만큼(초) 뒤로 당겨진다. 빨리 온 손이 벌로 느끼지 않게, 하나를 두 번 고쳐 바를 만큼은 준다 */
export const LAST_CALL_SECONDS = 40;
/** 바르다 만 것(한쪽만 발랐다)은 칠한 만큼 점수를 주되 이 점수를 넘지 못한다 */
const PARTIAL_TOP = 60;
/** 이만큼(가지 수)은 발랐고 가지마다의 점수 평균이 이만큼은 돼야 사진을 찍는다 —
 * 가만히 두거나, 마구 누르거나, 네모로 덮어 놓고 마감만 기다린 손은 판을 깨지 못한다 */
const SHOOT_ITEMS = 3,
  SHOOT_MEAN = 20;

/** 한 판 */
export class Round {
  steps: readonly Step[];
  /** 사정이 바뀌었나 */
  private hasTwisted = false;
  /** 첫 손길의 때(ms). 아직이면 null */
  private startedAt: number | null = null;
  /** 손님이 재촉한 때(ms). 아직이면 null */
  private calledAt: number | null = null;
  /** 사진을 찍은 때(ms). 아직이면 null */
  private shotAt: number | null = null;

  constructor(readonly order: Order) {
    this.steps = order.steps;
  }

  /** 첫 손길: 마감 시간이 흐르기 시작한다 */
  start(now: number) {
    this.startedAt ??= now;
  }

  /** 사진을 찍었다: 시간이 멈춘다(그 뒤로 더 꾸며도 덤 점수는 그대로다) */
  shoot(now: number) {
    this.shotAt ??= now;
  }

  /** 바를 것 가운데 바른 것 */
  done(applied: readonly ProductId[]): ProductId[] {
    return this.steps.map((step) => step.product).filter((id) => applied.includes(id));
  }

  /** 다 발랐나 */
  isComplete(applied: readonly ProductId[]): boolean {
    return this.done(applied).length === this.steps.length;
  }

  /** 바른 것이 달라질 때마다 부른다. 이번에 사정이 바뀌었으면 true */
  update(applied: readonly ProductId[]): boolean {
    const done = this.done(applied);
    if (this.hasTwisted || done.length < TWIST_AFTER || this.isComplete(applied)) return false;
    this.steps = twisted(this.steps, done, this.order.twist);
    this.hasTwisted = true;
    return true;
  }

  /** 하나만 남았으면 손님이 재촉한다(판에 한 번). 이번에 재촉했으면 true */
  callLast(applied: readonly ProductId[], now: number): boolean {
    const open = this.steps.length - this.done(applied).length;
    if (this.shotAt !== null || this.calledAt !== null || open !== 1) return false;
    this.calledAt = now;
    return true;
  }

  /** 마감까지 남은 시간의 몫(1 → 0). 재촉한 뒤에는 당겨진 마감까지다. 손을 대기 전이면 null */
  timeLeft(now: number): number | null {
    const left = this.unhurriedLeft(now);
    if (left === null || this.calledAt === null) return left;
    const until = this.shotAt ?? now,
      waited = (until - this.calledAt) / 1000,
      last = (LAST_CALL_SECONDS - waited) / DEADLINE_SECONDS,
      nearer = Math.min(left, last);
    return Math.max(0, nearer);
  }

  /** 하지 말라는데 바른 것 */
  avoided(applied: readonly ProductId[]): ProductId[] {
    return this.order.avoid.filter((id) => applied.includes(id));
  }

  /** 시간을 남긴 몫(0~1): 넉넉히 남기고 찍었으면 다 받고, 다 못 바르고 찍혔으면 못 받는다 */
  timeShare(applied: readonly ProductId[], now: number): number {
    if (!this.isComplete(applied)) return 0;
    const left = this.unhurriedLeft(now) ?? 0,
      share = left / FULL_BONUS_LEFT;
    return Math.min(1, share);
  }

  /** 시간을 남겨 얹는 점수(끝 카드에 찍는다) */
  timeBonus(applied: readonly ProductId[], now: number): number {
    const points = this.timeShare(applied, now) * RUSH_BONUS;
    return Math.round(points);
  }

  /** 가지마다의 점수(끝 카드). 바르다 만 것도 칠한 만큼은 받는다. scoreOf 는 제품 하나를 얼마나 잘 발랐나(안 바른 것은 0) */
  marks(applied: readonly ProductId[], scoreOf: (id: ProductId) => number): number[] {
    return this.steps.map(({ product }) => {
      const points = scoreOf(product);
      return applied.includes(product) ? points : Math.min(PARTIAL_TOP, points);
    });
  }

  /** 다 바른 것만 센 점수 — 사진을 찍을 만한지는 이것으로 본다(군데군데 찍어 둔 손이 판을 깨지 못하게) */
  finished(applied: readonly ProductId[], scoreOf: (id: ProductId) => number): number[] {
    return this.steps.map(({ product }) => (applied.includes(product) ? scoreOf(product) : 0));
  }

  /** 이 얼굴로 사진을 찍을 만한가: 몇 가지는 발랐고, 서툴러도 제자리에 바른 만큼의 점수는 돼야 한다 */
  canShoot(marks: readonly number[]): boolean {
    const painted = marks.filter((score) => score > 0),
      sum = marks.reduce((total, score) => total + score, 0),
      mean = sum / Math.max(1, marks.length);
    return painted.length >= SHOOT_ITEMS && mean >= SHOOT_MEAN;
  }

  /** 이번 판의 점수(0~100). offTone 은 주문한 색이 아닌 색으로 바른 가지 수 — 하지 말라는 것을 바른 것처럼 주문을 어긴 것으로 센다 */
  score(
    applied: readonly ProductId[],
    scoreOf: (id: ProductId) => number,
    now: number,
    offTone = 0,
  ): number {
    const marks = this.marks(applied, scoreOf),
      share = this.timeShare(applied, now),
      broken = this.avoided(applied).length + offTone;
    return roundScore(marks, share, broken);
  }

  // 재촉과 상관없이 처음 마감까지 남은 몫: 덤 점수는 이것으로 준다(재촉받았다고 덤이 깎이지 않는다)
  private unhurriedLeft(now: number): number | null {
    if (this.startedAt === null) return null;
    const until = this.shotAt ?? now,
      spent = (until - this.startedAt) / 1000,
      left = 1 - spent / DEADLINE_SECONDS;
    return Math.max(0, left);
  }
}
