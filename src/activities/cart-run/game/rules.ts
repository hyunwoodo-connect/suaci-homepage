import type { Rng } from "@/lib/game-kit/random";

import { SNACKS } from "../goal";
import type { Dir, Gate, Lane, Snack, Spot } from "./course";
import {
  BLOCKER,
  BODY,
  CART,
  Course,
  gateOf,
  other,
  placeOn,
  SLIDE,
  slideOf,
  spotOn,
} from "./course";

// 카트의 규칙: 카트는 멈추지 않고, 톡 누르면 가는 쪽이 직각으로 바뀐다. 가던 쪽으로는 정해진 거리만큼 더 미끄러진다.
// 그림을 모른다

/** 꺾은 솜씨 */
export type Verdict = "perfect" | "good";

/** 왜 박았나: 일찍 눌렀다 · 늦게 눌렀다(안 눌렀다) */
export type Fault = "early" | "late";

/** 한 걸음에 일어난 일 */
export type Happening =
  | { type: "turn"; verdict: Verdict | null; chain: number; isWet: boolean }
  | { type: "pick"; snack: Snack }
  | { type: "scrape" }
  | {
      type: "crash";
      at: Spot;
      way: Spot;
      spilled: number;
      isBlocker: boolean;
      /** 빗나간 손짓과 그 모서리로 끝나는 통로 */
      miss: Miss | null;
    }
  | { type: "wait" }
  | { type: "early" }
  | { type: "zone"; zone: number }
  | { type: "clear" };

/** 빗나간 손짓 */
export interface Miss {
  fault: Fault;
  lane: Lane;
}

/** 구역이 바뀌는 간식의 수 */
export const ZONES = [0, 6, 14, 22] as const;
/** 구역마다의 빠르기(m/초) */
const SPEEDS = [3.5, 4.1, 4.6, 5] as const;
/** 문 닫기 직전: 간식이 이만큼이면 조금 더 빨라진다 */
const CLOSING = 25,
  HURRY = 1.07;
/** 딱 붙어 꺾은 뒤의 덤 빠르기 · 그 길이(초) · 딱 붙었다고 치는 폭 */
const BOOST = 1.22,
  BOOST_TIME = 1.1,
  PERFECT = 0.3;
/** 이만큼(m)은 모서리에 긁혀도 봐준다 */
const GRACE = 0.09;
/** 박은 뒤 다시 달리기까지(초) · 그 안에서 길 가운데로 폴짝 옮겨 가는 때 */
export const CRASH_TIME = 1.05,
  HOP_FROM = 0.5;
/** 박으면 흘리는 간식 */
const SPILL = 2;
/** 카트의 코가 가운데에서 앞으로 나온 거리 */
const NOSE = 0.62;
/** 간식이 카트로 뛰어드는 거리: 옆 · 앞뒤 */
const REACH = { side: 1.05, along: 1.02 } as const;
/** 문 닫기 직전의 통로에서는 간식이 있는 줄로 들어가야 닿는다(줄 폭에 대한 몫) */
const LINE_REACH = 0.8;
/** 꺾은 쪽으로 속도가 붙는 시간(미끄러지는 시간에 대한 몫) */
const RAMP = 1.3;
/** 요즘 솜씨(knack)가 앞의 것을 기억하는 몫 */
const KEEP = 0.95;
/** 안쪽 모서리에서 비워 두는 틈(m)과 그 앞에서 코를 붙드는 세기(한 걸음에 남은 거리의 몫) */
const CLEAR = 0.2;
const HOLD = 0.12;
/** 1+1 입구로 모아 주는 세기(한 걸음의 몫) */
const FUNNEL = 0.09;
/** 덜 돌아간 카트의 코가 앞으로 나온 길이 */
const SWUNG = BODY.front + 0.13;
const STEP = 1 / 120;
const AHEAD = 5;

/** 카트 한 대가 도는 한 판 */
export class Run {
  readonly course: Course;
  lane: Lane;
  readonly at: [number, number];
  readonly velocity: [number, number] = [0, 0];
  heading: Dir = 0;
  count = 0;
  peak = 0;
  crashes = 0;
  bestChain = 0;
  isClear = false;
  /** 배우는 모서리에서 누르기를 기다린다 */
  isWaiting = true;
  /** 박은 뒤 지난 시간. 달리는 중이면 -1 */
  crashed = -1;
  boost = 0;
  private miss: Miss | null = null;
  /** 크게 빛나는 마지막 간식 */
  star: Snack | null = null;
  time = 0;
  private chain = 0;
  /** 요즘 꺾기에 성공한 비율(0~1) */
  private knack = 1;
  /** 미끄러짐이 잦아드는 시간 */
  private slideTime = 0.15;
  private left = 0;
  private hopFrom: Spot = [0, 0];
  private hopTo: Spot = [0, 0];

  constructor(rng: Rng) {
    this.course = new Course(rng);
    this.lane = this.course.first;
    this.course.extend(this.lane, AHEAD, 0, 0);
    const along = this.lane.length - slideOf(this.lane),
      spot = spotOn(this.lane, along, 0);
    this.at = [spot[0], spot[1]];
  }

  get zone(): number {
    let zone = 0;
    for (const [i, from] of ZONES.entries()) if (this.peak >= from) zone = i;
    return zone;
  }

  /** 봐주는 정도(0~1): 거듭 박으면 오르고, 무사히 꺾을 때마다 내린다. 서툰 손도 끝까지 가게 한다 */
  ease = 0;

  /** 문 닫기 직전인가 */
  get isClosing(): boolean {
    return this.peak >= CLOSING;
  }

  get speed(): number {
    const pace = this.boost > 0 ? BOOST : 1,
      hurry = this.isClosing ? HURRY : 1;
    return SPEEDS[this.zone] * pace * hurry * (1 - this.ease * 0.2);
  }

  /** 지금 누르면 모서리 가운데에서 얼마나 벗어나나(음수 = 이르다) */
  get aim(): number {
    const { along } = placeOn(this.lane, this.at);
    return along + slideOf(this.lane) - this.lane.length;
  }

  /** 톡: 가는 쪽을 바꾼다 */
  tap(): Happening[] {
    if (this.crashed >= 0 || this.isClear) return [];
    return this.flip();
  }

  /** 시간이 흐른다 */
  advance(dt: number): Happening[] {
    const events: Happening[] = [];
    this.left += dt;
    while (this.left >= STEP) {
      this.left -= STEP;
      this.time += STEP;
      this.step(events);
    }
    return events;
  }

  /* ─── 내부 ─────────────────────────── */

  private flip(): Happening[] {
    const { lane, aim, velocity } = this,
      { turn } = lane,
      ahead = lane.dir;
    // 통로를 가로지르던 중에 한 번 더 눌렀다: 다시 통로를 따라간다
    if (this.heading !== ahead) {
      this.slide(SLIDE.dry);
      this.heading = ahead;
      this.chain = 0;
      this.miss = null;
      return [{ type: "turn", verdict: null, chain: 0, isWet: false }];
    }
    const gate = gateOf(lane);
    // 배우는 모서리: 너무 이른 손은 봐준다
    if (lane.isLesson && gate && aim < gate.from - GRACE) return [{ type: "early" }];
    const isWet = lane.isWet && aim > -lane.half - 0.4,
      distance = isWet ? SLIDE.wet : SLIDE.dry,
      landing = lane.isWet && !isWet ? -Infinity : aim,
      best = bestOf(lane),
      verdict = gate && best ? judge(landing, gate, best) : null,
      isThrough = turn !== null && Math.abs(landing) <= turn.half - CART + GRACE,
      events: Happening[] = [];
    // 기다리던 카트는 서 있었다 — 달리던 것처럼 미끄러지게 한 번 민다
    if (this.isWaiting) velocity[ahead] = this.speed;
    this.isWaiting = false;
    this.miss = null;
    if (gate && !verdict) this.miss = { fault: landing < gate.from ? "early" : "late", lane };
    if (turn && gate && isThrough) {
      // 모서리에 살짝 긁힌 손은 통로 안으로 넣어 준다
      const room = turn.half - CART,
        { from, to } = verdict ? gate : { from: -room, to: room },
        least = Math.max(from, landing),
        kept = Math.min(to, least),
        nudged = kept - landing,
        total = distance + nudged;
      this.slide(total);
      if (nudged !== 0) events.push({ type: "scrape" });
      this.enter(turn);
    } else this.slide(distance);
    this.heading = other(ahead);
    if (verdict === "perfect") {
      this.chain += 1;
      this.boost = BOOST_TIME;
    } else this.chain = 0;
    this.bestChain = Math.max(this.bestChain, this.chain);
    if (verdict) {
      const eased = this.ease - 0.04;
      this.ease = Math.max(0, eased);
      this.knack = this.knack * KEEP + 1 - KEEP;
    }
    events.push({ type: "turn", verdict, chain: this.chain, isWet });
    return events;
  }

  // 가던 쪽으로 distance 만큼 더 미끄러지다 멈춘다
  private slide(distance: number) {
    const pushed = Math.max(1, this.velocity[this.heading]);
    this.velocity[this.heading] = pushed;
    this.slideTime = distance / pushed;
  }

  private step(events: Happening[]) {
    if (this.crashed >= 0) {
      this.recover();
      return;
    }
    if (this.isWaiting) return;
    const boosted = this.boost - STEP;
    this.boost = Math.max(0, boosted);
    this.move();
    this.follow();
    if (this.isClear) {
      this.steer();
      return;
    }
    this.collect(events);
    this.touch(events);
    if (this.lane.isLesson && this.heading === this.lane.dir && this.aim >= 0) {
      this.isWaiting = true;
      this.velocity.fill(0);
      events.push({ type: "wait" });
    }
  }

  private move() {
    const ahead = this.heading,
      side = other(ahead),
      // 젖은 바닥에서는 새 쪽으로도 더디게 나아간다 — 모서리를 바깥으로 크게 돈다
      ramp = this.slideTime * RAMP,
      gain = STEP / Math.max(0.13, ramp),
      drop = -STEP / this.slideTime,
      fade = Math.exp(drop),
      was = this.velocity[side];
    this.velocity[ahead] += (this.speed - this.velocity[ahead]) * gain;
    this.velocity[side] = was * fade;
    this.funnel();
    const going = this.velocity[ahead] * STEP,
      most = this.clearance();
    this.at[ahead] += Math.min(going, most);
    // 잦아드는 동안 간 거리를 딱 맞게 더한다 — 미끄러지는 거리가 걸음의 크기에 흔들리지 않게
    this.at[side] += was * this.slideTime * (1 - fade);
  }

  // 꺾지 않고 1+1 입구로 곧장 들어가는 카트는 입구 폭 안으로 비스듬히 모아 준다 — 앞에서 고른 줄 때문에 박지 않게
  private funnel() {
    const { straight, dir } = this.lane;
    if (!straight?.isTwin || this.heading !== dir) return;
    const { along, off } = placeOn(this.lane, this.at),
      room = straight.half - CART - 0.05,
      isPast = this.aim > this.lane.half - CART + GRACE;
    if (!isPast || along < 0) return;
    const above = Math.max(-room, off),
      inside = Math.min(room, above),
      side = other(dir);
    this.at[side] += (inside - off) * FUNNEL;
  }

  // 옆으로 미끄러지는 몸이 통로 안에 들어올 때까지 코가 안쪽 모서리의 진열대를 넘지 않는다: 이번 걸음에 갈 수 있는 거리
  private clearance(): number {
    const { lane } = this;
    if (this.heading !== lane.dir) return Infinity;
    const { along, off } = placeOn(lane, this.at),
      isInside = off > CART - lane.half - CLEAR;
    if (isInside || along > lane.back) return Infinity;
    const left = lane.back + CLEAR - SWUNG - along;
    return Math.max(0, left) * HOLD;
  }

  // 곧장 이어지는 통로에 들어섰나(꺾는 통로는 누른 순간 들어선다)
  private follow() {
    const { straight } = this.lane;
    if (!straight || this.heading !== straight.dir) return;
    const { along } = placeOn(straight, this.at);
    if (along > straight.back - NOSE) this.enter(straight);
  }

  private enter(lane: Lane) {
    this.lane = lane;
    this.course.extend(lane, AHEAD, this.zone, this.ease);
  }

  private collect(events: Happening[]) {
    const { lane } = this,
      { along, off } = placeOn(lane, this.at);
    const room = lane.half - CART,
      side = lane.line === 0 ? REACH.side : room * LINE_REACH;
    for (const snack of lane.snacks) {
      const dx = snack.along - along,
        dy = snack.off - off,
        ahead = Math.abs(dx),
        aside = Math.abs(dy);
      if (snack.isTaken || ahead > REACH.along || aside > side) continue;
      snack.isTaken = true;
      const before = this.zone;
      this.count += 1;
      const wasClosing = this.isClosing;
      this.peak = Math.max(this.peak, this.count);
      const next = lane.id + 1;
      if (this.isClosing && !wasClosing) this.course.tighten(next);
      events.push({ type: "pick", snack });
      if (this.zone !== before) events.push({ type: "zone", zone: this.zone });
      if (this.count === SNACKS - 1) {
        this.star = this.course.finish(lane);
        return;
      }
      if (this.count < SNACKS) continue;
      this.isClear = true;
      events.push({ type: "clear" });
      return;
    }
  }

  private touch(events: Happening[]) {
    const { lane, at } = this,
      { along, off } = placeOn(lane, at),
      { blocker, turn, straight } = lane;
    if (blocker && !blocker.isGone) {
      const ahead = blockerAt(blocker, this.time) - along,
        aside = blocker.off - off,
        isBeside = Math.abs(aside) < CART + BLOCKER,
        isAt = ahead < BODY.front + BLOCKER && ahead > -BODY.rear - BLOCKER;
      if (isBeside && isAt) {
        blocker.isGone = true;
        this.crash(events, true);
        return;
      }
    }
    const room = lane.half - CART,
      wall = turn ? lane.length + turn.half : Infinity;
    if (this.heading === lane.dir) {
      // 옆 진열대에 긁히며 돌아왔거나, 좁은 통로의 옆구리에 걸렸다
      if (off > room + GRACE) return this.crash(events, false);
      // 아직 미끄러져 들어오는 중이면 걸린 것이 아니다
      const incoming = this.velocity[other(lane.dir)] > 0.4,
        isSnagged = lane.isTwin && along > lane.back - NOSE && off < -room - GRACE && !incoming;
      if (isSnagged) return this.crash(events, false);
      // 누르지 않았다: 끝 진열대에 코를 박는다
      if (!straight && along > wall - NOSE) {
        this.miss = { fault: "late", lane };
        this.crash(events, false);
      }
      return;
    }
    // 통로를 가로지르는 중: 너무 일찍 눌렀으면 옆 진열대, 너무 늦었으면 끝 진열대
    const isPast = along > wall - CART;
    if (isPast && !straight) return this.crash(events, false);
    const aside = isPast && straight ? straight.half - CART : room;
    if (off > aside) this.crash(events, false);
  }

  private crash(events: Happening[], isBlocker: boolean) {
    const { lane, at } = this,
      { along } = placeOn(lane, at),
      // 애쓰는 손은 덜 흘린다. 꺾는 것보다 박는 것이 잦은 손(보지 않는 손)은 더 흘린다
      isBlind = this.knack < 0.55,
      kind = this.ease > 0.6 ? 1 : SPILL,
      most = isBlind ? 6 : kind,
      spilled = Math.min(most, this.count),
      isAtCorner = along > lane.length - 2 && !isBlocker,
      next = lane.turn ?? lane.straight,
      way: Spot = this.heading === 0 ? [1, 0] : [0, 1],
      spot: Spot = [at[0], at[1]];
    events.push({ type: "crash", at: spot, way, spilled, isBlocker, miss: this.miss });
    this.miss = null;
    this.count -= spilled;
    if (spilled > 0) this.star = null;
    this.crashes += 1;
    this.knack *= KEEP;
    const eased = this.ease + 0.34;
    this.ease = Math.min(1, eased);
    this.chain = 0;
    this.boost = 0;
    this.crashed = 0;
    this.velocity.fill(0);
    this.hopFrom = spot;
    if (isAtCorner && next) {
      this.enter(next);
      this.hopTo = spotOn(next, 0, 0);
    } else {
      const forward = Math.max(along, 0);
      this.hopTo = spotOn(lane, forward, 0);
    }
    this.heading = this.lane.dir;
  }

  // 박은 뒤: 잠깐 멍하다가 길 가운데로 폴짝 옮겨 가 다시 달린다
  private recover() {
    this.crashed += STEP;
    const gone = (this.crashed - HOP_FROM) / (CRASH_TIME - HOP_FROM),
      some = Math.max(0, gone),
      share = Math.min(1, some),
      eased = share * share * (3 - 2 * share);
    for (const axis of [0, 1] as const) {
      const from = this.hopFrom[axis];
      this.at[axis] = from + (this.hopTo[axis] - from) * eased;
    }
    if (this.crashed >= CRASH_TIME) this.crashed = -1;
  }

  // 다 담은 뒤에는 카트가 알아서 꺾는다
  private steer() {
    const { lane } = this;
    if (this.heading !== lane.dir || !lane.turn) return;
    const gate = gateOf(lane);
    if (gate && this.aim >= (gate.from + gate.to) / 2) this.flip();
  }
}

/** 오가는 것이 지금 통로의 어디쯤에 있나 */
export function blockerAt(blocker: { along: number; sway: number }, time: number): number {
  const phase = time * 1.6;
  return blocker.along + Math.sin(phase) * blocker.sway;
}

/** 가장 잘 꺾은 것으로 치는 자리: 안쪽 모서리에 바짝. 간식이 한쪽 줄에만 있으면 그 줄이다 */
export function bestOf(lane: Lane): Gate | null {
  const gate = gateOf(lane);
  if (!gate) return null;
  const { from, to } = gate,
    half = (to - from) * 0.45,
    line = lane.turn?.line ?? 0;
  if (line > 0) return { from: to - half, to };
  const near = line < 0 ? half : Math.min(PERFECT, half);
  return { from, to: from + near };
}

/* ─── 내부 ─────────────────────────── */

function judge(aim: number, gate: Gate, best: Gate): Verdict | null {
  if (aim < gate.from - GRACE || aim > gate.to + GRACE) return null;
  const isBest = aim >= best.from - GRACE && aim <= best.to + (best.to === gate.to ? GRACE : 0);
  return isBest ? "perfect" : "good";
}
