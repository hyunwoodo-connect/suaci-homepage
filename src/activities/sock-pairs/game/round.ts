import type { Turn } from "./deal";
import type { Rng, SockKind } from "./kinds";
import { draw, schedule, turnsFor } from "./deal";
import { GOAL, LOAD_SHAPES, PLAIN_KINDS, TWIN_KINDS, pickIndex, shuffled } from "./kinds";

// 한 판의 판정(그림 없이). 무엇이 맞고 틀리고 언제 깨는가는 모두 여기 있다.
//   맞음: 뒤집은 둘의 무늬가 같다 → 서랍으로.
//   틀림은 둘로 가른다. 처음 보는 양말끼리 안 맞은 것은 틀린 게 아니라 찾는 중이라 벌이 없다.
//   아까 본 양말을 두고 틀린 것(짝의 자리를 이미 봤다, 또는 이미 본 양말을 또 뒤집었다)만 '놓친 것'이다.
//   고양이가 온 뒤(둘째 빨래부터)로는 놓친 것이 셋 이어지면 고양이가 서랍에서 한 켤레를 도로 꺼내 흩는다.
//   보지 않고 누르는 손은 놓치는 일이 훨씬 많아 서랍이 차지 않는다 — 마구 눌러서는 깨지지 않는다.

/** 양말을 놓을 자리의 수. 번호가 작을수록 엄지에 가깝다(그리는 쪽이 아래부터 채운다) */
export const CELLS = 24;
/** 고양이가 서랍을 뒤지기까지 이어서 놓칠 수 있는 횟수 */
export const CAT_LIMIT = 3;
/** 찾는 중에 안 맞은 둘이 도로 덮이기까지(ms). 그 전에 다음 양말을 누르면 바로 덮인다 */
export const PEEK_MS = 700;
/** 안 맞은 둘을 적어도 이만큼은 보여 준다(ms) — 그 전의 손은 받지 않는다 */
export const MIN_VIEW_MS = 160;
/** 놓쳤을 때 손이 묶이는 시간(ms) */
export const SCOLD_MS = 900;
/** 고양이가 서랍을 뒤지는 동안 손이 묶이는 시간(ms) */
export const SWIPE_MS = 1500;

/** 판 위의 양말 하나. kind 가 null 이면 아직 한 번도 뒤집지 않았다(무늬가 정해지지 않았다) */
export interface Card {
  id: number;
  cell: number;
  kind: SockKind | null;
  isUp: boolean;
}

/** 판정이 그리는 쪽에 알리는 일 */
export type RoundEvent =
  | { type: "flip"; id: number; kind: SockKind }
  | { type: "match"; a: Card; b: Card; kind: SockKind; count: number }
  /** isMissed: 아까 본 것을 두고 틀렸다(찾는 중이면 false). strikes: 고양이가 센 수 */
  | { type: "miss"; a: number; b: number; isMissed: boolean; strikes: number }
  | { type: "close"; a: number; b: number }
  | { type: "blocked" }
  | { type: "load"; index: number; ids: number[] }
  | { type: "cat" }
  | { type: "swipe"; kind: SockKind; ids: number[]; count: number }
  | { type: "clear" };

interface Hold {
  a: number;
  b: number;
  since: number;
  until: number;
  isSkippable: boolean;
}

/** 한 판 */
export class Round {
  /** 판 위에 남은 양말(id → 양말) */
  readonly cards = new Map<number, Card>();
  /** 서랍에 들어간 무늬(넣은 순서) */
  readonly drawer: SockKind[] = [];
  /** 통마다의 무늬와 판의 순서 */
  private readonly loads: { kinds: SockKind[]; turns: Turn[] }[];
  /** 아직 뒤집지 않은 양말들이 차례로 받을 무늬 */
  private readonly pool: SockKind[] = [];
  private nextLoad = 0;
  private nextId = 0;
  private open: number | null = null;
  private hold: Hold | null = null;
  private strikes = 0;
  private catHere = false;
  private cleared = false;

  constructor(private readonly rng: Rng) {
    const plain = shuffled(PLAIN_KINDS, rng),
      first = LOAD_SHAPES[0].pairs,
      kindSets: SockKind[][] = [plain.slice(0, first), plain.slice(first), [...TWIN_KINDS]];
    this.loads = LOAD_SHAPES.map((shape, index) => {
      const isOpening = index === 0,
        turns = turnsFor(shape.pairs, shape.doubles, rng, isOpening);
      return { kinds: kindSets[index], turns };
    });
    this.pour();
  }

  /** 서랍에 넣은 켤레의 수 */
  get count(): number {
    return this.drawer.length;
  }

  /** 고양이가 와 있나(둘째 빨래부터) */
  get isCatHere(): boolean {
    return this.catHere;
  }

  /** 고양이가 센, 이어서 놓친 수 */
  get catStrikes(): number {
    return this.strikes;
  }

  /** 다 갰나 */
  get isCleared(): boolean {
    return this.cleared;
  }

  /** 지금 열려 짝을 기다리는 양말(없으면 null) */
  get openId(): number | null {
    return this.open;
  }

  /** 손이 묶여 있나(놓친 뒤·고양이가 뒤지는 동안) */
  isBlocked(now: number): boolean {
    const hold = this.hold;
    return hold !== null && !hold.isSkippable && now < hold.until;
  }

  /** 시간이 지나 저절로 일어나는 일: 안 맞은 둘이 도로 덮인다 */
  settle(now: number): RoundEvent[] {
    const hold = this.hold;
    if (!hold || now < hold.until) return [];
    return this.closeHold(hold);
  }

  /** 양말 하나를 누른다 */
  tap(id: number, now: number): RoundEvent[] {
    if (this.cleared) return [];
    const events = this.settle(now),
      hold = this.hold;
    if (hold) {
      const isEarly = now - hold.since < MIN_VIEW_MS;
      if (!hold.isSkippable) return [...events, { type: "blocked" }];
      if (isEarly) return events;
      const closed = this.closeHold(hold);
      events.push(...closed);
    }
    const card = this.cards.get(id);
    if (!card || card.isUp) return events;

    const first = this.open === null ? null : (this.cards.get(this.open) ?? null),
      wasSeen = card.kind !== null,
      avoid = first ? first.kind : null,
      kind = card.kind ?? draw(this.pool, avoid);
    card.kind = kind;
    card.isUp = true;
    events.push({ type: "flip", id, kind });
    if (!first) {
      this.open = id;
      return events;
    }
    this.open = null;
    const judged =
      first.kind === kind ? this.match(first, card, kind) : this.miss(first, card, wasSeen, now);
    return [...events, ...judged];
  }

  /* ─── 내부 ─────────────────────────── */

  private match(a: Card, b: Card, kind: SockKind): RoundEvent[] {
    this.cards.delete(a.id);
    this.cards.delete(b.id);
    this.drawer.push(kind);
    this.strikes = 0;
    const events: RoundEvent[] = [{ type: "match", a, b, kind, count: this.count }];
    if (this.count === GOAL) {
      this.cleared = true;
      events.push({ type: "clear" });
      return events;
    }
    const poured = this.pourIfDue();
    return [...events, ...poured];
  }

  private miss(a: Card, b: Card, wasSeen: boolean, now: number): RoundEvent[] {
    // 놓친 것: a 의 짝이 어디 있는지 이미 봤거나, 이미 본 양말(b)을 또 뒤집었다
    const isMateSeen = this.hasSeenMate(a, b),
      isMissed = this.catHere && (isMateSeen || wasSeen);
    if (!isMissed) {
      this.hold = { a: a.id, b: b.id, since: now, until: now + PEEK_MS, isSkippable: true };
      return [{ type: "miss", a: a.id, b: b.id, isMissed, strikes: this.strikes }];
    }
    this.strikes += 1;
    const strikes = this.strikes,
      events: RoundEvent[] = [{ type: "miss", a: a.id, b: b.id, isMissed, strikes }];
    const isSwiping = strikes >= CAT_LIMIT,
      wait = isSwiping ? SWIPE_MS : SCOLD_MS;
    this.hold = { a: a.id, b: b.id, since: now, until: now + wait, isSkippable: false };
    if (isSwiping) {
      this.strikes = 0;
      const swiped = this.swipe();
      events.push(...swiped);
    }
    return events;
  }

  private hasSeenMate(a: Card, b: Card): boolean {
    for (const card of this.cards.values()) {
      const isOther = card.id !== a.id && card.id !== b.id;
      if (isOther && card.kind === a.kind) return true;
    }
    return false;
  }

  // 고양이가 서랍에서 가장 나중에 넣은 켤레를 꺼내 판에 도로 흩는다(다시 안 본 양말이 된다)
  private swipe(): RoundEvent[] {
    const kind = this.drawer.pop();
    if (kind === undefined) return [];
    for (let k = 0; k < 2; k += 1) {
      const places = this.pool.length + 1,
        at = pickIndex(places, this.rng);
      this.pool.splice(at, 0, kind);
    }
    const ids = this.place(2);
    return [{ type: "swipe", kind, ids, count: this.count }];
  }

  private closeHold(hold: Hold): RoundEvent[] {
    this.hold = null;
    for (const id of [hold.a, hold.b]) {
      const card = this.cards.get(id);
      if (card) card.isUp = false;
    }
    return [{ type: "close", a: hold.a, b: hold.b }];
  }

  // 앞 통이 한 켤레 남으면 다음 통을 붓는다 — 판이 비는 때가 없다
  private pourIfDue(): RoundEvent[] {
    if (this.nextLoad >= this.loads.length) return [];
    let before = 0;
    for (let k = 0; k < this.nextLoad; k += 1) before += LOAD_SHAPES[k].pairs;
    if (this.count < before - 1) return [];
    const index = this.nextLoad,
      ids = this.pour(),
      events: RoundEvent[] = [{ type: "load", index, ids }];
    if (index === 1) {
      this.catHere = true;
      events.push({ type: "cat" });
    }
    return events;
  }

  private pour(): number[] {
    const load = this.loads[this.nextLoad],
      socks = schedule(load.kinds, load.turns, this.rng);
    this.nextLoad += 1;
    this.pool.push(...socks);
    return this.place(socks.length);
  }

  // 빈자리 중 엄지에 가까운 쪽부터 채우되, 자리가 매번 같지 않게 조금 넉넉히 잡아 섞는다
  private place(count: number): number[] {
    const taken = new Set<number>();
    for (const card of this.cards.values()) taken.add(card.cell);
    const free: number[] = [];
    for (let cell = 0; cell < CELLS; cell += 1) if (!taken.has(cell)) free.push(cell);
    const reach = count + 2,
      near = free.slice(0, reach),
      cells = shuffled(near, this.rng).slice(0, count),
      ids: number[] = [];
    for (const cell of cells) {
      const id = this.nextId;
      this.nextId += 1;
      this.cards.set(id, { id, cell, kind: null, isUp: false });
      ids.push(id);
    }
    return ids;
  }
}
