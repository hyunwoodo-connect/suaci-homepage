import type { Rng } from "../kinds";
import type { Card, RoundEvent } from "../round";
import { pickIndex } from "../kinds";
import { HIDEOUTS, PEEK_MS, Round, SIT_NUDGES, SWIPE_MS } from "../round";

// 시험용 손들. 판정(round)만 가지고 한 판을 끝까지 누른다

/** 한 판을 누른 결과 */
export interface Played {
  round: Round;
  /** 뒤집은 판(둘씩)의 수 */
  turns: number;
  taps: number;
  events: RoundEvent[];
  /** 걸린 시간(ms) — 손이 누르는 틈과 묶인 시간을 더한 것 */
  ms: number;
}

/**
 * 손의 모양: 본 양말을 기억할 확률(0..1)과 한 번 누르는 데 드는 시간(ms).
 * span 이 있으면 가장 최근에 본 그만큼의 양말만 기억한다. slip 은 엉뚱한 양말을 누를 확률(0..1)
 */
export interface Hand {
  recall: number;
  tapMs: number;
  span?: number;
  slip?: number;
  /** 들썩여 알려 주는 짝도, 고양이가 바꾸는 자리도 보지 않고, 모르는 양말은 아무거나 집는다 */
  isScattered?: boolean;
}

/** 하나도 안 잊는 빠른 사람 손(추정): 양말을 찾아 누르는 데 0.8초 */
export const SHARP: Hand = { recall: 1, tapMs: 800 };
/** 반쯤 잊는 느린 손 */
export const CLUMSY: Hand = { recall: 0.55, tapMs: 1300 };
/** 아주 서툰 손: 방금 본 여섯 장만 기억하고, 백 번에 일곱 번 헛누르며, 느리고, 화면이 알려 주는 것도 안 본다 */
export const FUMBLING: Hand = { recall: 1, tapMs: 1500, span: 6, slip: 0.07, isScattered: true };
/** 고양이가 자리를 바꾸는 것을 끝까지 지켜보느라 손이 서는 시간(ms) */
export const SWAP_WATCH_MS = 900;
/** 훑는 손이 한 번 누르는 데 드는 시간(ms) — 보지 않으니 빠르다 */
export const SWEEP_TAP_MS = 300;

const down = (round: Round): Card[] => [...round.cards.values()].filter((card) => !card.isUp);

/**
 * 보고 누르는 손: 아는 짝부터 맞추고, 없으면 안 본 양말을 뒤집는다. 기억은 hand.recall 만큼만 난다.
 * 하던 판을 이어서 누를 때는 fromMs 에 지금 시각을 준다(판정의 시계는 거꾸로 가지 않는다)
 */
export function play(round: Round, hand: Hand, rng: Rng, maxTaps = 600, fromMs = 0): Played {
  const out: Played = { round, turns: 0, taps: 0, events: [], ms: fromMs };
  // 가장 최근에 본 양말부터(span 이 있을 때만 쓴다)
  const recent: number[] = [];
  const note = (events: RoundEvent[]) => {
    for (const event of events) {
      if (event.type !== "flip") continue;
      const at = recent.indexOf(event.id);
      if (at >= 0) recent.splice(at, 1);
      recent.unshift(event.id);
    }
    recent.length = Math.min(recent.length, hand.span ?? recent.length);
  };
  const knows = (card: Card) =>
    card.kind !== null && (hand.span === undefined || recent.includes(card.id));
  const slipped = (card: Card): Card => {
    if (hand.slip === undefined || rng() >= hand.slip) return card;
    const others = down(round);
    return others[pickIndex(others.length, rng)] ?? card;
  };
  const tap = (card: Card) => {
    out.ms += hand.tapMs;
    while (round.isBlocked(out.ms)) out.ms += 50;
    out.taps += 1;
    const events = round.tap(slipped(card).id, out.ms);
    note(events);
    out.events.push(...events);
  };
  const remembers = () => rng() < hand.recall;
  // 고양이가 자리를 바꾼 것을 놓치면 그 둘을 뒤바꿔 안다(한 번 틀리면 바로잡힌다)
  const mixedUp = new Map<number, number>();
  const aimed = (card: Card): Card => {
    const other = mixedUp.get(card.id),
      wrong = other === undefined ? undefined : round.cards.get(other);
    mixedUp.delete(card.id);
    if (other !== undefined) mixedUp.delete(other);
    return wrong && !wrong.isUp ? wrong : card;
  };
  // 놓친 짝이 들썩이는 것을 보면 그 둘은 다음 판에 바로 맞춘다
  const shown: { pair: number[] } = { pair: [] };
  const watch = (events: RoundEvent[]) => {
    shown.pair = [];
    for (const event of events) {
      if (event.type === "miss" && event.isMissed && event.mate !== null && !hand.isScattered)
        shown.pair = [event.a, event.mate];
      const trades = event.type === "swap" ? [event] : event.type === "stir" ? event.swaps : [];
      for (const trade of trades) {
        // 자리가 바뀌는 것을 지켜보느라 손이 잠깐 선다
        if (!hand.isScattered) out.ms += SWAP_WATCH_MS;
        if (!hand.isScattered && remembers()) continue;
        mixedUp.set(trade.a, trade.b);
        mixedUp.set(trade.b, trade.a);
      }
    }
  };
  while (!round.isCleared && out.taps < maxTaps) {
    // 한 짝이 없어졌으면 숨을 만한 곳을 차례로 뒤진다(고양이 밑은 비킬 때까지)
    if (round.lostId !== null) {
      for (const place of HIDEOUTS)
        for (let k = 0; k < SIT_NUDGES && round.lostId !== null; k += 1) {
          out.ms += hand.tapMs;
          const searched = round.search(place, out.ms);
          out.events.push(...searched);
          if (searched.some((event) => event.type === "empty")) break;
        }
      continue;
    }
    const cards = down(round),
      seen = cards.filter(knows),
      unseen = cards.filter((card) => !knows(card));
    const known = seen.find((card) =>
      seen.some((other) => other !== card && other.kind === card.kind),
    );
    const seenFrom = out.events.length,
      taught = shown.pair.map((id) => round.cards.get(id));
    if (taught[0] && taught[1]) {
      tap(taught[0]);
      tap(taught[1]);
      out.turns += 1;
      const seenNow = out.events.slice(seenFrom);
      watch(seenNow);
      continue;
    }
    const blind = hand.isScattered ? unseen[pickIndex(unseen.length, rng)] : unseen[0],
      picked = known && remembers() ? aimed(known) : (blind ?? seen[0]);
    tap(picked);
    // 헛눌렀으면 실제로 열린 양말이 첫 장이다
    const first = round.openId === null ? undefined : round.cards.get(round.openId);
    // 헛눌러 아무것도 열리지 않았으면(깔고 앉은 고양이를 쳤다) 다시 고른다
    if (!first) continue;
    const rest = down(round),
      mate = rest.find((card) => knows(card) && card.kind === first.kind),
      fresh = rest.filter((card) => !knows(card)),
      // 기억이 안 나면 안 본 것을, 그것도 없으면 아무거나 누른다
      wild = hand.isScattered ? fresh[pickIndex(fresh.length, rng)] : fresh[0],
      guess = wild ?? rest[pickIndex(rest.length, rng)];
    const second = mate && remembers() ? aimed(mate) : guess;
    // 잘못 짚어 첫 장이 이미 열려 있으면(뒤바꿔 안 것) 다른 것을 누른다
    tap(second === first ? guess : second);
    out.turns += 1;
    const fresh2 = out.events.slice(seenFrom);
    watch(fresh2);
  }
  return out;
}

/**
 * 훑는 손: 보지도 외우지도 않는다. 맨 아래 양말 한 장을 쥐고(먼저 뒤집고) 나머지를 자리 순서대로 하나씩 눌러 본다.
 * 맞으면 다음 양말을 쥔다. limitMs 안에 못 깨면 그만둔다
 */
export function sweep(round: Round, limitMs: number): Played {
  const out: Played = { round, turns: 0, taps: 0, events: [], ms: 0 };
  const tap = (card: Card) => {
    out.ms += SWEEP_TAP_MS;
    while (round.isBlocked(out.ms)) out.ms += 50;
    out.taps += 1;
    const events = round.tap(card.id, out.ms);
    out.events.push(...events);
  };
  // 안 맞아 잠깐 열려 있는 둘도 곧 덮이므로 판 위의 양말 전부를 자리 순서로 본다
  const byCell = () => [...round.cards.values()].sort((a, b) => a.cell - b.cell);
  let next = 1;
  while (!round.isCleared && out.ms < limitMs) {
    const cards = byCell(),
      anchor = cards[0],
      others = cards.slice(1),
      other = others[next % others.length],
      before = round.count;
    tap(anchor);
    tap(other);
    out.turns += 1;
    // 맞았으면 새로 쥔 양말의 옆부터, 아니면 그다음 양말로
    next = round.count > before ? 0 : next + 1;
  }
  return out;
}

/** 보지 않고 마구 누르는 손: 덮인 양말 아무거나, 초당 여덟 번 */
export function mash(round: Round, rng: Rng, taps: number): Played {
  const out: Played = { round, turns: 0, taps: 0, events: [], ms: 0 };
  while (!round.isCleared && out.taps < taps) {
    out.ms += 125;
    out.taps += 1;
    const cards = [...round.cards.values()],
      card = cards[pickIndex(cards.length, rng)];
    const events = round.tap(card.id, out.ms);
    out.events.push(...events);
  }
  return out;
}

/** 묶인 시간이 다 지나도록 기다린 때 */
export function afterHold(now: number): number {
  return now + Math.max(PEEK_MS, SWIPE_MS) + 1;
}
