import type { Turn } from "./deal";
import type { Rng, SockKind } from "./kinds";
import { draw, schedule, turnsFor } from "./deal";
import {
  GOAL,
  LATE_KINDS,
  LOAD_SHAPES,
  PLAIN_KINDS,
  TWIN_KINDS,
  pickIndex,
  shuffled,
} from "./kinds";

// 한 판의 판정(그림 없이). 무엇이 맞고 틀리고 언제 깨는가는 모두 여기 있다.
//   맞음: 뒤집은 둘의 무늬가 같다 → 서랍으로.
//   틀림은 둘로 가른다. 처음 보는 양말끼리 안 맞은 것은 틀린 게 아니라 찾는 중이라 벌이 없다.
//   아까 본 양말을 두고 틀린 것(짝의 자리를 이미 봤다, 이미 본 양말을 또 뒤집었다, 이미 본 양말을 첫 장으로 다시 열고 틀렸다)만 '놓친 것'이다.
//   고양이가 온 뒤(세 켤레를 넣은 뒤)로는 놓친 것이 셋 쌓이면 고양이가 서랍에서 한 켤레를 도로 꺼내 흩는다.
//   꺼내 가는 것은 한 판에 두 번까지다 — 서툰 손이 넣는 족족 빼앗겨 끝을 못 보는 일이 없게. 그 뒤로는 벼르기만 한다.
//   다만 맞춘 것보다 놓친 것이 많은 손에게는 계속 꺼낸다 — 보고 누르는 손은 아무리 서툴러도 맞춘 것이 더 많고, 훑거나 마구 누르는 손만 여기에 걸린다.
//   맞추면 놓친 것이 하나 지워진다. 다만 방금 혼나고 바로 맞춘 것은 치지 않는다 — 치면 한 장을 쥐고 나머지를 차례로 눌러 보는 손(훑기)이
//   혼나고 맞추기를 번갈아 하며 벌을 털어 낸다(그 손은 맞추기 직전에 늘 혼난다). 들썩여 알려 준 짝을 받아 맞춘 것도 같은 까닭으로 치지 않는다.
//   마지막 빨래의 끝(세 켤레·두 켤레 남았을 때)에는 맞출 때마다 고양이가 덮인 양말 두 장의 자리를 바꾼다 — 눈으로 따라가야 한다.
//   두 켤레(덮인 넉 장)가 남았을 때는 잇달아 두 번 바꾼다 — 한 판의 고비는 여기다.
//   아홉 켤레를 넣으면 고양이가 더미로 뛰어든다 — 덮인 양말 두 쌍이 한꺼번에 자리를 바꾸고, 그동안 손이 잠깐 묶인다. 한 판의 가운데 고비다.
//   그 바람에 헛짚은 것(바뀐 쌍의 수만큼)은 고양이 탓이라 세지 않는다.
//   마지막 한 켤레가 남으면 그중 한 짝이 없어진다(게임의 이름) — 고양이 밑, 침대 밑, 바구니 속 가운데 한 곳에 있다.
//   세 곳을 뒤져 찾아야 한다. 고양이 밑이면 고양이를 톡톡 쳐서 비키게 해야 꺼낸다. 찾은 한 짝이 러그로 돌아와야 마지막 둘을 뒤집는다.
//   보지 않고 누르는 손은 놓치는 일이 훨씬 많아 서랍이 차지 않는다 — 마구 눌러서는 깨지지 않는다.

/** 양말을 놓을 자리의 수. 번호가 작을수록 엄지에 가깝다(그리는 쪽이 아래부터 채운다) */
export const CELLS = 15;
/** 고양이가 서랍을 뒤지기까지 쌓일 수 있는 놓친 수 */
export const CAT_LIMIT = 3;
/** 고양이는 서랍에 이만큼 넣은 뒤에 온다 — 그 전에는 벌이 없다 */
export const CAT_AFTER = 3;
/** 고양이는 덮인 양말이 이만큼 남았을 때(마지막 세 켤레·두 켤레)에만 자리를 바꾼다 — 두 장만 남으면 바꿔도 달라질 것이 없다 */
export const SWAP_CARDS = { min: 4, max: 6 } as const;
/** 덮인 양말이 이만큼(두 켤레) 남았을 때는 잇달아 이만큼 바꾼다 */
export const LAST_SWAPS = { cards: 4, times: 2 } as const;
/** 고양이가 서랍에서 꺼내 가는 것은 한 판에 이만큼까지(맞춘 것보다 놓친 것이 많은 손은 빼고) */
export const SWIPE_MAX = 2;
/** 마지막 한 짝을 깔고 앉은 고양이는 이만큼 쳐야 비킨다 */
export const SIT_NUDGES = 3;
/** 마지막 한 짝이 숨는 곳 */
export type Hideout = "cat" | "bed" | "basket";
/** 숨을 만한 곳 전부 */
export const HIDEOUTS: readonly Hideout[] = ["cat", "bed", "basket"];
/** 이만큼 넣으면 고양이가 더미로 뛰어들어 판을 흔든다(새 빨래가 쏟아지는 때와 겹치지 않는다) */
export const STIR_AT = 9;
/** 고양이가 판을 흔드는 동안 손이 묶이는 시간(ms) */
export const STIR_MS = 1100;
/** 찾는 중에 안 맞은 둘이 도로 덮이기까지(ms). 그 전에 다음 양말을 누르면 바로 덮인다 */
export const PEEK_MS = 700;
/** 안 맞은 둘을 적어도 이만큼은 보여 준다(ms) — 그 전의 손은 받지 않는다 */
export const MIN_VIEW_MS = 160;
/** 놓쳤을 때 손이 묶이는 시간(ms) */
export const SCOLD_MS = 900;
/** 고양이가 서랍을 뒤지는 동안 손이 묶이는 시간(ms) */
export const SWIPE_MS = 1500;

/** 양말을 깔 때 엄지 가까운 빈자리를 이만큼 더 넉넉히 잡아 그 안에서 섞는다 — 처음 여섯 장이 아래 두 줄에만 몰려 판 위쪽이 통째로 비지 않게 */
const PLACE_SPREAD = 6;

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
  /** strikes: 맞춘 뒤 고양이가 센 수 */
  | { type: "match"; a: Card; b: Card; kind: SockKind; count: number; strikes: number }
  /** isMissed: 아까 본 것을 두고 틀렸다(찾는 중이면 false). strikes: 고양이가 센 수. mate: 놓친 짝(a 의 짝을 이미 봤으면 그 양말) */
  | { type: "miss"; a: number; b: number; isMissed: boolean; strikes: number; mate: number | null }
  | { type: "close"; a: number; b: number }
  | { type: "blocked" }
  | { type: "load"; index: number; ids: number[] }
  | { type: "cat" }
  | { type: "swipe"; kind: SockKind; ids: number[]; count: number }
  /** 고양이가 덮인 양말 a 와 b 의 자리를 바꿨다. toA·toB: 바꾼 뒤 a 와 b 의 자리(잇달아 바꾸면 그다음 자리와 다르다) */
  | ({ type: "swap" } & Trade)
  /** 고양이가 더미로 뛰어들어 덮인 양말 여러 쌍의 자리를 한꺼번에 바꿨다 */
  | { type: "stir"; swaps: Trade[] }
  /** 마지막 켤레의 한 짝(id)이 없어졌다. place: 숨은 곳(그리는 쪽만 안다) */
  | { type: "lost"; id: number; place: Hideout }
  /** 깔고 앉은 고양이를 쳤다. left: 더 쳐야 하는 수 */
  | { type: "nudge"; id: number; left: number }
  /** 뒤진 곳에 없다 */
  | { type: "empty"; place: Hideout }
  /** 찾았다 — 한 짝이 제자리로 돌아온다 */
  | { type: "found"; id: number; place: Hideout }
  | { type: "clear" };

/** 자리를 바꾼 두 장과 바꾼 뒤의 자리 */
export interface Trade {
  a: number;
  b: number;
  toA: number;
  toB: number;
}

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
  /** 무늬가 정해진(처음 뒤집힌) 양말의 수 */
  private flips = 0;
  private open: number | null = null;
  /** 지금 열린 첫 장이 아까 본 양말을 다시 연 것인가 */
  private openWasSeen = false;
  private hold: Hold | null = null;
  private strikes = 0;
  /** 고양이가 서랍에서 꺼내 간 횟수 */
  private swipes = 0;
  /** 한 판 내내 놓친 수와 맞춘 수 — 보지 않고 누르는 손을 가린다 */
  private missed = 0;
  private matched = 0;
  /** 바로 앞 판에서 혼났나(놓친 것으로 세었나) */
  private wasScolded = false;
  /** 없어진 한 짝: 숨은 곳과, 고양이 밑이면 더 쳐야 하는 수 */
  private lost: { id: number; place: Hideout; left: number } | null = null;
  private hasStirred = false;
  /** 고양이가 판을 흔든 탓으로 쳐서 세지 않을 놓친 수 */
  private grace = 0;
  private catHere = false;
  private cleared = false;

  constructor(private readonly rng: Rng) {
    const plain = shuffled(PLAIN_KINDS, rng),
      first = LOAD_SHAPES[0].pairs,
      kindSets: SockKind[][] = [
        plain.slice(0, first),
        plain.slice(first),
        [...TWIN_KINDS],
        [...LATE_KINDS],
      ];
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

  /** 고양이가 와 있나(세 켤레를 넣은 뒤부터) */
  get isCatHere(): boolean {
    return this.catHere;
  }

  /** 고양이가 센 놓친 수(맞추면 하나씩 지워진다) */
  get catStrikes(): number {
    return this.strikes;
  }

  /** 다 갰나 */
  get isCleared(): boolean {
    return this.cleared;
  }

  /** 없어져서 찾아야 하는 양말(없으면 null) */
  get lostId(): number | null {
    return this.lost?.id ?? null;
  }

  /** 한 판 내내 놓친 수(끝 장면에 적는다) */
  get missCount(): number {
    return this.missed;
  }

  /** 고양이가 서랍에서 꺼내 간 켤레의 수 */
  get swipeCount(): number {
    return this.swipes;
  }

  /** 숨을 만한 곳 하나를 뒤진다 */
  search(place: Hideout, now: number): RoundEvent[] {
    const lost = this.lost;
    if (this.cleared || !lost) return [];
    const events = this.settle(now);
    if (this.hold && !this.hold.isSkippable) return [...events, { type: "blocked" }];
    if (place !== lost.place) return [...events, { type: "empty", place }];
    lost.left -= 1;
    if (lost.left > 0) return [...events, { type: "nudge", id: lost.id, left: lost.left }];
    this.lost = null;
    return [...events, { type: "found", id: lost.id, place }];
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
    if (!card || card.isUp || this.lost?.id === id) return events;

    const first = this.open === null ? null : (this.cards.get(this.open) ?? null),
      wasSeen = card.kind !== null,
      // 한 판의 둘째 장은 첫 장의 짝이 나온다(첫 두 장은 무엇을 눌러도 맞는다) — 그 뒤로는 열린 양말의 짝을 피한다
      isGift = this.flips === 1,
      avoid = first && !isGift ? first.kind : null,
      kind = card.kind ?? draw(this.pool, avoid);
    if (!wasSeen) this.flips += 1;
    card.kind = kind;
    card.isUp = true;
    events.push({ type: "flip", id, kind });
    if (!first) {
      this.open = id;
      this.openWasSeen = wasSeen;
      return events;
    }
    this.open = null;
    const judged =
      first.kind === kind
        ? this.match(first, card, kind, now)
        : this.miss(first, card, wasSeen, now);
    return [...events, ...judged];
  }

  /* ─── 내부 ─────────────────────────── */

  private match(a: Card, b: Card, kind: SockKind, now: number): RoundEvent[] {
    this.cards.delete(a.id);
    this.cards.delete(b.id);
    this.drawer.push(kind);
    // 혼난 바로 다음에 맞춘 것은 갚은 것으로 치지 않는다
    this.matched += 1;
    if (!this.wasScolded && this.strikes > 0) this.strikes -= 1;
    this.wasScolded = false;
    const events: RoundEvent[] = [
      { type: "match", a, b, kind, count: this.count, strikes: this.strikes },
    ];
    if (this.count === GOAL) {
      this.cleared = true;
      events.push({ type: "clear" });
      return events;
    }
    if (this.count === GOAL - 1) return [...events, this.lose()];
    const isLastLoad = this.nextLoad >= this.loads.length,
      poured = this.pourIfDue(),
      swapped = isLastLoad ? this.swaps() : [];
    if (!this.catHere && this.count >= CAT_AFTER) {
      this.catHere = true;
      poured.push({ type: "cat" });
    }
    const stirred = this.count === STIR_AT && !this.hasStirred ? this.stir(now) : [];
    return [...events, ...poured, ...swapped, ...stirred];
  }

  // 고양이가 더미로 뛰어든다: 덮인 양말 두 쌍이 한꺼번에 자리를 바꾼다(아까 본 양말부터). 그동안 손이 묶인다
  private stir(now: number): RoundEvent[] {
    this.hasStirred = true;
    const down = [...this.cards.values()].filter((card) => !card.isUp),
      seen = shuffled(
        down.filter((card) => card.kind !== null),
        this.rng,
      ),
      unseen = down.filter((card) => card.kind === null),
      picked = [...seen, ...unseen].slice(0, 4),
      swaps: Trade[] = [];
    for (let k = 0; k + 1 < picked.length; k += 2) {
      const a = picked[k],
        b = picked[k + 1],
        cell = a.cell;
      a.cell = b.cell;
      b.cell = cell;
      swaps.push({ a: a.id, b: b.id, toA: a.cell, toB: b.cell });
    }
    if (swaps.length === 0) return [];
    this.grace = swaps.length;
    this.hold = { a: -1, b: -1, since: now, until: now + STIR_MS, isSkippable: false };
    return [{ type: "stir", swaps }];
  }

  private miss(a: Card, b: Card, wasSeen: boolean, now: number): RoundEvent[] {
    // 놓친 것: a 의 짝이 어디 있는지 이미 봤거나, 이미 본 양말(b)을 또 뒤집었다
    const mate = this.seenMate(a, b),
      isMissed = this.catHere && (mate !== null || wasSeen || this.openWasSeen);
    this.wasScolded = isMissed;
    if (!isMissed) {
      this.hold = { a: a.id, b: b.id, since: now, until: now + PEEK_MS, isSkippable: true };
      return [{ type: "miss", a: a.id, b: b.id, isMissed, strikes: this.strikes, mate }];
    }
    // 보지 않고 누르는 손(맞춘 것보다 놓친 것이 많다)은 봐주지 않는다
    if (this.grace > 0 && this.missed <= this.matched) {
      this.grace -= 1;
      this.hold = { a: a.id, b: b.id, since: now, until: now + SCOLD_MS, isSkippable: false };
      return [{ type: "miss", a: a.id, b: b.id, isMissed, strikes: this.strikes, mate }];
    }
    this.missed += 1;
    // 판에 빈자리가 없으면 고양이는 꺼낼 데가 없어 벼르기만 한다(센 수가 끝에 머문다)
    const counted = this.strikes + 1,
      // 두 번 꺼낸 뒤로는 맞춘 것보다 놓친 것이 많은 손에게만 더 꺼낸다
      isSpared = this.swipes >= SWIPE_MAX && this.missed <= this.matched,
      hasRoom = this.cards.size + 2 <= CELLS,
      isSwiping = counted >= CAT_LIMIT && !isSpared && hasRoom && this.count > 0,
      strikes = Math.min(counted, CAT_LIMIT),
      wait = isSwiping ? SWIPE_MS : SCOLD_MS;
    this.strikes = strikes;
    const events: RoundEvent[] = [{ type: "miss", a: a.id, b: b.id, isMissed, strikes, mate }];
    this.hold = { a: a.id, b: b.id, since: now, until: now + wait, isSkippable: false };
    if (isSwiping) {
      this.strikes = 0;
      this.swipes += 1;
      const swiped = this.swipe();
      events.push(...swiped);
    }
    return events;
  }

  // a 의 짝을 이미 본 적 있으면 그 양말의 id
  private seenMate(a: Card, b: Card): number | null {
    for (const card of this.cards.values()) {
      const isOther = card.id !== a.id && card.id !== b.id;
      if (isOther && card.kind === a.kind) return card.id;
    }
    return null;
  }

  // 맞춘 뒤 고양이가 자리를 바꾼다: 덮인 양말이 넉 장 남았으면 잇달아 두 번, 그 밖에는 한 번
  private swaps(): RoundEvent[] {
    const down = [...this.cards.values()].filter((card) => !card.isUp);
    if (down.length < SWAP_CARDS.min || down.length > SWAP_CARDS.max) return [];
    const times = down.length === LAST_SWAPS.cards ? LAST_SWAPS.times : 1,
      events: RoundEvent[] = [];
    let last: readonly number[] = [];
    for (let k = 0; k < times; k += 1) {
      const pair = this.swap(down, last);
      if (!pair) break;
      const [a, b] = pair;
      events.push({ type: "swap", a: a.id, b: b.id, toA: a.cell, toB: b.cell });
      last = [a.id, b.id];
    }
    return events;
  }

  // 덮인 양말 두 장의 자리를 바꾼다. 한 장은 꼭 아까 본 양말이다(외운 자리가 움직여야 따라갈 것이 생긴다).
  // last 는 바로 앞에 바꾼 둘 — 그 둘을 다시 바꾸면 제자리라, 둘 중 한 장만 다시 집는다(한 장을 두 번 따라가게 된다)
  private swap(down: Card[], last: readonly number[]): [Card, Card] | null {
    const seen = down.filter((card) => card.kind !== null),
      moved = seen.filter((card) => last.includes(card.id)),
      firsts = moved.length > 0 ? moved : seen;
    if (firsts.length === 0) return null;
    const a = firsts[pickIndex(firsts.length, this.rng)],
      // 짝끼리 바꾸면 달라지는 것이 없다
      others = down.filter(
        (card) => card.id !== a.id && card.kind !== a.kind && !last.includes(card.id),
      ),
      known = others.filter((card) => card.kind !== null),
      choices = known.length > 0 ? known : others;
    if (choices.length === 0) return null;
    const b = choices[pickIndex(choices.length, this.rng)],
      cell = a.cell;
    a.cell = b.cell;
    b.cell = cell;
    return [a, b];
  }

  // 남은 두 장 가운데 한 장이 없어진다: 세 곳 가운데 한 곳에 숨는다
  private lose(): RoundEvent {
    const cards = [...this.cards.values()],
      card = cards[pickIndex(cards.length, this.rng)],
      place = HIDEOUTS[pickIndex(HIDEOUTS.length, this.rng)],
      left = place === "cat" ? SIT_NUDGES : 1;
    this.lost = { id: card.id, place, left };
    return { type: "lost", id: card.id, place };
  }

  // 고양이가 서랍에서 가장 나중에 넣은 켤레를 꺼내 판에 도로 흩는다. 무늬는 그대로다 — 날아가는 것을 본 손은 바로 다시 맞춘다
  private swipe(): RoundEvent[] {
    const kind = this.drawer.pop();
    if (kind === undefined) return [];
    const ids = this.place(2);
    for (const id of ids) {
      const card = this.cards.get(id);
      if (card) card.kind = kind;
    }
    return [{ type: "swipe", kind, ids, count: this.count }];
  }

  private closeHold(hold: Hold): RoundEvent[] {
    this.hold = null;
    // 고양이가 판을 흔드느라 묶인 손은 덮을 양말이 없다
    if (hold.a < 0) return [];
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
      ids = this.pour();
    return [{ type: "load", index, ids }];
  }

  private pour(): number[] {
    const load = this.loads[this.nextLoad],
      socks = schedule(load.kinds, load.turns, this.rng);
    this.nextLoad += 1;
    this.pool.push(...socks);
    return this.place(socks.length);
  }

  // 빈자리 중 엄지에 가까운 쪽부터 채우되, 자리가 매번 같지 않게 넉넉히 잡아 섞는다
  private place(count: number): number[] {
    const taken = new Set<number>();
    for (const card of this.cards.values()) taken.add(card.cell);
    const free: number[] = [];
    for (let cell = 0; cell < CELLS; cell += 1) if (!taken.has(cell)) free.push(cell);
    const reach = count + PLACE_SPREAD,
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
