import type { Rng } from "@/lib/game-kit/random";
import { shuffled } from "@/lib/game-kit/random";

// 진열대 사이의 지그재그 통로를 판마다 새로 짠다. 바닥의 두 축만 안다: 0 = ↗, 1 = ↖ (단위 m).
// 통로는 늘 ↗ 나 ↖ 로만 나아가므로 지나온 길과 겹치지 않는다

/** 가는 쪽: 0 = ↗, 1 = ↖ */
export type Dir = 0 | 1;
/** 바닥의 자리: [↗ 로 간 거리, ↖ 로 간 거리] */
export type Spot = readonly [number, number];

/** 간식 하나: 통로를 따라 along, 가운데에서 옆으로 off */
export interface Snack {
  id: number;
  lane: Lane;
  along: number;
  off: number;
  kind: number;
  isTaken: boolean;
}

/** 통로 한쪽을 오가는 것 */
export interface Blocker {
  kind: "cleaner" | "penguin";
  along: number;
  off: number;
  /** 앞뒤로 오가는 폭(m) */
  sway: number;
  isGone: boolean;
}

/** 꺾기를 눌러도 되는 곳: 모서리 가운데에서 벗어난 거리(음수 = 일찍, 안쪽 모서리에 붙음) */
export interface Gate {
  from: number;
  to: number;
}

/** 통로 하나 */
export interface Lane {
  id: number;
  dir: Dir;
  start: Spot;
  length: number;
  /** 폭의 절반 */
  half: number;
  /** 앞 통로 폭의 절반(이만큼 뒤로도 비어 있다) */
  back: number;
  /** 끝 모서리의 바닥이 젖었다 */
  isWet: boolean;
  /** 1+1 지름길 */
  isTwin: boolean;
  /** 배우는 통로: 누를 때까지 기다려 준다 */
  isLesson: boolean;
  zone: number;
  /** 끝에서 꺾어 가는 통로 · 곧장 이어지는 통로 */
  turn: Lane | null;
  straight: Lane | null;
  blocker: Blocker | null;
  snacks: Snack[];
  /** 문 닫기 직전의 통로: 간식이 이쪽 줄에만 있어 그 줄로 미끄러져 들어가야 담긴다(0 = 아무 줄이나) */
  line: Side;
}

/** 통로의 어느 줄: -1 = 일찍 꺾는 안쪽, 1 = 늦게 꺾는 바깥쪽 */
export type Side = -1 | 0 | 1;

/** 간식의 가짓수 */
export const KINDS = 8;
/** 카트가 차지하는 반지름 */
export const CART = 0.42;
/** 카트의 앞 끝·뒤 끝·폭의 절반(원점은 사람이 서는 자리) */
export const BODY = { front: 0.8, rear: 0.44, side: CART } as const;
/** 누른 뒤 가던 쪽으로 더 미끄러지는 거리: 마른 바닥 · 젖은 바닥 */
export const SLIDE = { dry: 0.7, wet: 1.25 } as const;
/** 오가는 것의 반지름 */
export const BLOCKER = 0.32;

/** 구역마다 통로 폭의 절반 */
const HALVES = [1.22, 1.12, 1.05, 0.98] as const;
const TWIN_HALF = 0.92;
type Corner = "plain" | "wet" | "blocker" | "fork";
/** 구역마다 섞어서 뽑는 모서리. 갈림길은 늘 세 번째라 판마다 수가 같다 */
const BAGS: readonly (readonly Corner[])[] = [
  ["plain", "plain", "plain"],
  ["plain", "wet", "blocker", "plain"],
  ["wet", "blocker", "wet", "plain", "blocker"],
  ["blocker", "wet", "blocker", "wet"],
];
const LESSONS = 3;
/** 이만큼마다 한 통로는 비어 있다 */
const EMPTY_EVERY = 3;

/** 끝없이 이어지는 통로 */
export class Course {
  /** 만든 통로 모두(지나온 것은 trim 이 버린다) */
  lanes: Lane[] = [];
  readonly first: Lane;
  private tail: Lane;
  private bag: Corner[] = [];
  private bagZone = -1;
  private stocked = 0;
  /** 뽑은 길이의 짝: 긴 통로 다음에는 그만큼 짧은 통로가 온다 — 판마다 총 거리가 같다 */
  private readonly pairs = new Map<number, number>();
  private sides: Side[] = [];
  private isClosing = false;
  private nextLane = 0;
  private nextSnack = 0;

  constructor(private readonly rng: Rng) {
    const [half] = HALVES;
    this.first = this.lay(0, [0, 0], 3.6, half, half, 0);
    this.first.isLesson = true;
    this.tail = this.first;
  }

  /** from 앞으로 적어도 ahead 개의 통로가 있게 한다. ease: 거듭 박은 손을 봐주는 정도(0~1) — 그만큼 넓다 */
  extend(from: Lane, ahead: number, zone: number, ease: number) {
    let count = 0;
    for (let lane: Lane | null = from; lane; lane = lane.turn ?? lane.straight) count += 1;
    while (count <= ahead) {
      const grown = this.grow(zone, ease);
      count += grown;
    }
  }

  /** 문 닫기 직전: after 보다 뒤의 통로는 간식이 한쪽 줄에만 있다 */
  tighten(after: number) {
    this.isClosing = true;
    for (const lane of this.lanes) if (lane.id > after) this.narrow(lane);
  }

  /** 마지막 간식 하나를 from 에서 통로 둘 너머에 크게 놓고, 그 앞은 비운다 */
  finish(from: Lane): Snack {
    let goal = from;
    for (let i = 0; i < 2; i += 1) goal = ahead(goal) ?? goal;
    for (const lane of this.lanes) if (lane.id <= goal.id) lane.snacks = [];
    const { blocker } = goal,
      reach = (goal.half - CART) * 0.62,
      off = blocker ? -Math.sign(blocker.off) * reach : 0,
      along = goal.length * 0.5;
    goal.line = 0;
    this.put(goal, along, off);
    return goal.snacks[0];
  }

  /** 이미 지나온 통로를 버린다. 버린 것이 있으면 true */
  trim(current: Lane, behind: number): boolean {
    const oldest = current.id - behind,
      kept = this.lanes.filter((lane) => lane.id >= oldest);
    if (kept.length === this.lanes.length) return false;
    this.lanes = kept;
    return true;
  }

  /* ─── 내부 ─────────────────────────── */

  // 다음 모서리를 하나 뽑아 붙인다. 늘어난 (큰길) 통로 수를 돌려준다
  private grow(zone: number, ease: number): number {
    const { tail } = this,
      isLesson = tail.id + 1 < LESSONS,
      corner = isLesson ? "plain" : this.draw(zone),
      half = HALVES[zone] + ease * 0.38;
    if (corner === "fork") return this.fork(zone, half, ease);
    const isBlocked = corner === "blocker",
      least = isBlocked ? 4.9 : 3.4,
      length = this.deal(least, 5.9),
      dir = other(tail.dir),
      start = endOf(tail),
      lane = this.lay(dir, start, length, half, tail.half, zone);
    lane.isLesson = isLesson;
    tail.turn = lane;
    if (corner === "wet") tail.isWet = true;
    if (isBlocked) lane.blocker = this.block(lane);
    this.stock(lane, ease);
    this.tail = lane;
    return 1;
  }

  // 갈림길: 네모의 두 변. 큰길은 꺾고-꺾고-꺾어서, 1+1 통로는 곧장 가다 한 번만 꺾어서 같은 자리에 닿는다
  private fork(zone: number, half: number, ease: number): number {
    const { tail } = this,
      ahead = tail.dir,
      side = other(ahead),
      corner = endOf(tail),
      up = this.deal(3.7, 4.6),
      over = this.deal(3.7, 4.6);
    const main = this.lay(side, corner, up, half, tail.half, zone);
    const mainEnd = endOf(main),
      join = this.lay(ahead, mainEnd, over, half, half, zone);
    const twin = this.lay(ahead, corner, over, TWIN_HALF, half, zone);
    const twinEnd = endOf(twin),
      rise = this.lay(side, twinEnd, up, TWIN_HALF, TWIN_HALF, zone);
    const last = endOf(join),
      length = this.deal(4, 5.4),
      out = this.lay(side, last, length, half, half, zone);
    tail.turn = main;
    tail.straight = twin;
    main.turn = join;
    join.turn = out;
    twin.turn = rise;
    rise.straight = out;
    twin.isTwin = true;
    rise.isTwin = true;
    this.stock(join, ease);
    this.stockTwin(twin);
    this.stock(rise, ease);
    this.stock(out, ease);
    this.tail = out;
    return 3;
  }

  private draw(zone: number): Corner {
    if (this.bag.length === 0 || this.bagZone !== zone) {
      const bag = shuffled(BAGS[zone], this.rng);
      if (zone > 0) bag.splice(-2, 0, "fork");
      this.bag = bag;
      this.bagZone = zone;
    }
    return this.bag.pop() ?? "plain";
  }

  private block(lane: Lane): Blocker {
    const side = this.rng() < 0.5 ? -1 : 1,
      isCleaner = this.rng() < 0.5,
      off = side * (lane.half - 0.38);
    const kind = isCleaner ? "cleaner" : "penguin";
    return { kind, along: lane.length * 0.47, off, sway: 0.5, isGone: false };
  }

  // 간식은 어느 줄로 들어가도 담긴다. 비는 통로의 수는 판마다 같다
  private stock(lane: Lane, ease: number) {
    if (!lane.isTwin) this.stocked += 1;
    const isEmpty = this.stocked % EMPTY_EVERY === 0 && ease < 0.5;
    if (isEmpty && !lane.isTwin && !lane.isLesson) return;
    const { blocker } = lane,
      reach = (lane.half - CART) * (blocker ? 0.62 : 0.3),
      roll = this.rng() * 3,
      pick = Math.floor(roll) - 1,
      side = blocker ? -Math.sign(blocker.off) : pick,
      off = lane.isLesson ? 0 : side * reach,
      last = lane.length - 1.35,
      along = this.between(1.7, last);
    this.put(lane, along, off);
    if (this.isClosing) this.narrow(lane);
  }

  // 간식을 한쪽 줄로 옮긴다. 막는 것이 있는 통로와 지름길은 그대로 둔다
  private narrow(lane: Lane) {
    if (lane.blocker || lane.isTwin || lane.line !== 0) return;
    if (this.sides.length === 0) this.sides = shuffled([-1, 1, 1, -1] as const, this.rng);
    const side = this.sides.pop() ?? 1,
      off = side * (lane.half - CART) * 0.8,
      along = lane.length * 0.55;
    lane.line = side;
    lane.snacks = [];
    this.put(lane, along, off);
  }

  // 1+1: 같은 간식이 둘씩
  private stockTwin(lane: Lane) {
    const roll = this.rng() * KINDS,
      kind = Math.floor(roll),
      middle = lane.length - 1.5,
      near = middle - 0.27,
      far = middle + 0.27;
    this.put(lane, near, 0, kind);
    this.put(lane, far, 0, kind);
  }

  private put(lane: Lane, along: number, off: number, given?: number) {
    const id = this.nextSnack,
      roll = this.rng() * KINDS,
      kind = given ?? Math.floor(roll);
    this.nextSnack += 1;
    lane.snacks.push({ id, lane, along, off, kind, isTaken: false });
  }

  // 고르게 뽑되 둘의 합은 늘 같다
  private deal(least: number, most: number): number {
    const pair = this.pairs.get(least);
    if (pair !== undefined) {
      this.pairs.delete(least);
      return pair;
    }
    const drawn = this.between(least, most),
      rest = least + most - drawn;
    this.pairs.set(least, rest);
    return drawn;
  }

  private between(least: number, most: number): number {
    return least + this.rng() * (most - least);
  }

  private lay(
    dir: Dir,
    start: Spot,
    length: number,
    half: number,
    back: number,
    zone: number,
  ): Lane {
    const id = this.nextLane;
    this.nextLane += 1;
    const lane: Lane = {
      id,
      dir,
      start,
      length,
      half,
      back,
      zone,
      isWet: false,
      isTwin: false,
      isLesson: false,
      turn: null,
      straight: null,
      blocker: null,
      snacks: [],
      line: 0,
    };
    this.lanes.push(lane);
    return lane;
  }
}

/** 다른 쪽 */
export function other(dir: Dir): Dir {
  return dir === 0 ? 1 : 0;
}

/** 통로의 끝(다음 모서리의 가운데) */
export function endOf(lane: Lane): Spot {
  return spotOn(lane, lane.length, 0);
}

/** 통로를 따라 along, 옆으로 off 인 자리 */
export function spotOn(lane: Lane, along: number, off: number): Spot {
  const [u, v] = lane.start;
  return lane.dir === 0 ? [u + along, v + off] : [u + off, v + along];
}

/** 그 자리가 통로에서 어디인가: 따라간 거리와 옆으로 벗어난 거리 */
export function placeOn(lane: Lane, spot: Spot): { along: number; off: number } {
  const across = other(lane.dir),
    along = spot[lane.dir] - lane.start[lane.dir],
    off = spot[across] - lane.start[across];
  return { along, off };
}

/** 이 통로 끝에서 누른 뒤 미끄러지는 거리 */
export function slideOf(lane: Lane): number {
  return lane.isWet ? SLIDE.wet : SLIDE.dry;
}

/** 이 통로 끝에서 꺾어 다음 통로로 무사히 들어가는 폭. 오가는 것이 막은 쪽은 뺀다 */
export function gateOf(lane: Lane): Gate | null {
  const { turn } = lane;
  if (!turn) return null;
  const room = turn.half - CART,
    { blocker } = turn;
  if (!blocker || blocker.isGone) return { from: -room, to: room };
  const clear = CART + BLOCKER + 0.04;
  if (blocker.off < 0) return { from: blocker.off + clear, to: room };
  return { from: -room, to: blocker.off - clear };
}

/** 어느 길로 가든 꼭 지나는 다음 통로(갈림길은 두 길이 만나는 곳) */
function ahead(lane: Lane): Lane | null {
  if (lane.turn && lane.straight) return lane.turn.turn?.turn ?? null;
  let next = lane.turn ?? lane.straight;
  while (next?.isTwin) next = next.turn ?? next.straight;
  return next;
}
