import { shuffled } from "@/lib/game-kit/random";
import type { Rng } from "@/lib/game-kit/random";

import type { SockKind } from "./kinds";
import { ALL_KINDS, GOAL, TWINS, pickIndex } from "./kinds";
import type { Beat } from "./tug";
import { makeBeat } from "./tug";

// 판의 판정. 내가 든 한 짝과 같은 무늬의 발끝이 거실 어딘가에서 삐져나와 있고, 그것을 잡아 당겨 뽑으면 찾는다 — 뽑는 일이 줄다리기다(tug).
// 다른 무늬의 발끝(가짜)은 그냥 뽑히지만 엉뚱한 것이 나오고, 발끝들이 쏙 들어갔다가 다른 곳에서 다시 나온다(지워 가며 찍을 수 없다).
// 가짜를 두 번 뽑으면 고양이가 서랍에서 한 켤레를 도로 꺼낸다. 줄다리기에서 놓치면 휘청이느라 손이 묶인다.
// 일곱째와 열째는 고양이가 진짜 짝을 물고 버티고, 마지막 한 짝은 내 발에 신겨 안 벗겨진다

/** 숨을 곳: 건조대의 수건 뒤 · 소파 쿠션 사이 · 빨래 바구니 · 러그 밑 · 서랍장 뒤 · 화분 뒤 · 고양이 밑 */
export const NOOKS = ["towel", "sofa", "basket", "rug", "chest", "plant", "cat"] as const;
/** 숨을 곳 하나 */
export type Nook = (typeof NOOKS)[number];
/** 누를 수 있는 곳: 숨을 곳과 내 발 */
export type Place = Nook | "foot";

/** 삐져나온 발끝 하나 */
export interface Toe {
  nook: Nook;
  kind: SockKind;
}

/** 지금 찾는 한 짝 */
export interface Hunt {
  /** 내가 든 한 짝의 무늬 */
  kind: SockKind;
  /** 짝이 있는 곳 */
  home: Place;
  /** 고양이가 그 짝을 물고 버티나(그러면 home 은 "cat") */
  isBitten: boolean;
  /** 진짜 짝이 버티는 박자 */
  beat: Beat;
  /** 보이는 발끝들. 진짜도 여기 있다(고양이가 물었거나 내 발에 신겼으면 가짜뿐이다) */
  toes: Toe[];
}

/** 판에서 일어난 일 */
export type RoundEvent =
  | { type: "hunt"; hunt: Hunt }
  | { type: "found"; place: Place; kind: SockKind; slot: number }
  | { type: "junk"; nook: Nook; kind: SockKind; strikes: number }
  | { type: "swipe"; kind: SockKind; slot: number }
  | { type: "slip" }
  | { type: "nothing"; place: Place }
  | { type: "blocked" }
  | { type: "clear" };

/** 찾은 뒤 다음 짝을 들기까지 · 가짜를 들고 갸웃하는 시간 · 고양이가 꺼내 가는 것을 보는 시간 · 놓쳐 휘청였다 바로 서는 시간(ms) */
export const FOUND_MS = 450,
  JUNK_MS = 1000,
  SWIPE_MS = 1300,
  SLIP_MS = 900;
/** 가짜를 이만큼 뒤지면 고양이가 한 켤레를 꺼낸다 */
export const CAT_LIMIT = 2;
/** 첫 한 짝이 숨는 곳 */
export const FIRST_HOME: Nook = "basket";
/** 고양이가 한 판에 꺼내 가는 켤레는 여기까지 — 그 뒤로는 헛짚어도 세지 않는다(아주 굼뜬 손도 판을 끝낸다) */
export const SWIPE_LIMIT = 2;

/** 판의 모양: 가짜 발끝의 수와 굴곡 */
interface Shape {
  decoys: number;
  isBitten?: boolean;
  isOnFoot?: boolean;
}

/** 넣은 켤레의 수마다의 모양 — 첫 둘은 틀릴 수 없고, 가짜는 많아야 셋이다(승부는 눈이 아니라 손에 있다). 고양이가 두 번 물고, 끝은 내 발이다 */
const SHAPES: readonly Shape[] = [
  { decoys: 0 },
  { decoys: 0 },
  { decoys: 1 },
  { decoys: 1 },
  { decoys: 2 },
  { decoys: 2 },
  { decoys: 2, isBitten: true },
  { decoys: 2 },
  { decoys: 3 },
  { decoys: 2, isBitten: true },
  { decoys: 3 },
  { decoys: 2, isOnFoot: true },
];
/** 닮은 무늬가 드는 차례(넣은 켤레의 수) */
const TWIN_TURNS = [7, 10] as const;

/** 한 판 */
export class Round {
  /** 서랍에 든 켤레(칸 차례대로) */
  readonly drawer: SockKind[] = [];
  /** 지금 찾는 한 짝. 몸짓이 끝나기를 기다리는 동안은 null */
  hunt: Hunt | null;
  /** 고양이가 센 것(가짜를 뒤진 수) */
  strikes = 0;
  /** 끝 화면에 적을 것: 가짜를 뽑은 수 · 고양이가 꺼내 간 켤레 · 놓침 */
  missCount = 0;
  slipCount = 0;
  swipeCount = 0;
  isCleared = false;
  private readonly queue: SockKind[];
  /** 손이 풀리는 때(ms)와 그때 찾기 시작할 짝 */
  private freeAt = 0;
  private next: { kind: SockKind; avoid: Place } | null = null;

  constructor(private readonly rng: Rng) {
    this.queue = lineUp(rng);
    const first = this.queue.shift() ?? "solid";
    this.hunt = makeHunt(0, first, rng, null);
  }

  /** 서랍에 넣은 켤레의 수 */
  get count(): number {
    return this.drawer.length;
  }

  /** 몸짓 중이라 손이 묶였나 */
  isBlocked(now: number): boolean {
    return !this.isCleared && (this.hunt === null || now < this.freeAt);
  }

  /** 그곳을 눌렀다 */
  tap(place: Place, now: number): RoundEvent[] {
    if (this.isCleared) return [];
    const { hunt } = this;
    if (!hunt || now < this.freeAt) return [{ type: "blocked" }];
    if (place === hunt.home) return this.find(hunt, now);
    const toe = hunt.toes.find((each) => each.nook === place);
    if (!toe) return [{ type: "nothing", place }];
    return this.fumble(hunt, toe, now);
  }

  /** 줄다리기에서 놓쳤다: 휘청이는 동안 손이 묶인다(찾던 짝은 그대로다) */
  slip(now: number): RoundEvent[] {
    if (this.isCleared || !this.hunt || now < this.freeAt) return [];
    this.slipCount += 1;
    this.freeAt = now + SLIP_MS;
    return [{ type: "slip" }];
  }

  /** 시간이 흘러 생긴 일: 몸짓이 끝나면 다음 짝을 든다 */
  settle(now: number): RoundEvent[] {
    const { next } = this;
    if (this.hunt || !next || now < this.freeAt) return [];
    this.next = null;
    const hunt = makeHunt(this.count, next.kind, this.rng, next.avoid);
    this.hunt = hunt;
    return [{ type: "hunt", hunt }];
  }

  private find(hunt: Hunt, now: number): RoundEvent[] {
    const slot = this.drawer.length;
    this.drawer.push(hunt.kind);
    this.hunt = null;
    this.freeAt = now + FOUND_MS;
    const events: RoundEvent[] = [{ type: "found", place: hunt.home, kind: hunt.kind, slot }];
    const kind = this.queue.shift();
    if (this.drawer.length >= GOAL || kind === undefined) {
      this.isCleared = true;
      events.push({ type: "clear" });
    } else this.next = { kind, avoid: hunt.home };
    return events;
  }

  private fumble(hunt: Hunt, toe: Toe, now: number): RoundEvent[] {
    if (this.swipeCount < SWIPE_LIMIT) this.strikes += 1;
    this.missCount += 1;
    this.hunt = null;
    this.next = { kind: hunt.kind, avoid: hunt.home };
    this.freeAt = now + JUNK_MS;
    const events: RoundEvent[] = [
      { type: "junk", nook: toe.nook, kind: toe.kind, strikes: this.strikes },
    ];
    if (this.strikes < CAT_LIMIT) return events;
    this.strikes = 0;
    const taken = this.drawer.pop();
    if (taken === undefined) return events;
    // 꺼내 간 켤레는 맨 뒤에 다시 찾는다
    this.queue.push(taken);
    this.swipeCount += 1;
    this.freeAt += SWIPE_MS;
    events.push({ type: "swipe", kind: taken, slot: this.drawer.length });
    return events;
  }
}

/* ─── 내부 ─────────────────────────── */

// 찾을 무늬의 차례: 또렷한 무늬 열에, 닮은 쌍이 있는 무늬 둘을 뒤쪽에 끼운다
function lineUp(rng: Rng): SockKind[] {
  const plain = ALL_KINDS.filter((kind) => TWINS[kind] === undefined),
    plainCount = GOAL - TWIN_TURNS.length,
    queue = shuffled(plain, rng).slice(0, plainCount),
    slashes: SockKind[] = ["slash", "tips"],
    flecks: SockKind[] = ["specks", "rings"],
    twins = [slashes[pickIndex(2, rng)], flecks[pickIndex(2, rng)]];
  TWIN_TURNS.forEach((turn, order) => queue.splice(turn, 0, twins[order]));
  return queue;
}

// 그 무늬의 짝을 어디에 숨기고 가짜 발끝을 어디에 낼지 정한다. avoid: 방금 뒤진 곳(같은 곳에 또 숨기지 않는다)
function makeHunt(count: number, kind: SockKind, rng: Rng, avoid: Place | null): Hunt {
  const last = SHAPES.length - 1,
    shape = SHAPES[Math.min(count, last)],
    isBitten = shape.isBitten === true,
    // 처음 둘은 고양이가 자고 있고, 물고 버틸 때는 고양이 밑이 없다
    isCatOut = count < 2 || isBitten,
    open = NOOKS.filter((nook) => nook !== "cat" || !isCatOut),
    fresh = open.filter((nook) => nook !== avoid);
  let home: Place = fresh[pickIndex(fresh.length, rng)];
  // 첫 발끝은 통째로 보이는 자리(바구니 위)에 나온다 — 시작 시연의 손이 그 위를 가리킨다
  if (count === 0) home = FIRST_HOME;
  if (isBitten) home = "cat";
  if (shape.isOnFoot) home = "foot";
  const others = open.filter((nook) => nook !== home),
    spots = shuffled(others, rng).slice(0, shape.decoys),
    twin = TWINS[kind],
    strangers = ALL_KINDS.filter((each) => each !== kind && each !== twin),
    fakes = shuffled(strangers, rng);
  if (twin && shape.decoys >= 2) fakes.unshift(twin);
  const toes: Toe[] = spots.map((nook, order) => ({ nook, kind: fakes[order] }));
  if (home !== "foot" && !isBitten) toes.push({ nook: home, kind });
  const beat = makeBeat(count, rng);
  return { kind, home, isBitten, beat, toes: shuffled(toes, rng) };
}
