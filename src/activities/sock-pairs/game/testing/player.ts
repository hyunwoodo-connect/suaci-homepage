import type { Rng } from "../kinds";
import type { Card, RoundEvent } from "../round";
import { pickIndex } from "../kinds";
import { PEEK_MS, Round, SWIPE_MS } from "../round";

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

/** 손의 모양: 본 양말을 기억할 확률(0..1)과 한 번 누르는 데 드는 시간(ms) */
export interface Hand {
  recall: number;
  tapMs: number;
}

/** 하나도 안 잊는 빠른 손 */
export const SHARP: Hand = { recall: 1, tapMs: 550 };
/** 반쯤 잊는 느린 손 */
export const CLUMSY: Hand = { recall: 0.55, tapMs: 1300 };

const down = (round: Round): Card[] => [...round.cards.values()].filter((card) => !card.isUp);

/** 보고 누르는 손: 아는 짝부터 맞추고, 없으면 안 본 양말을 뒤집는다. 기억은 hand.recall 만큼만 난다 */
export function play(round: Round, hand: Hand, rng: Rng, maxTaps = 600): Played {
  const out: Played = { round, turns: 0, taps: 0, events: [], ms: 0 };
  const tap = (card: Card) => {
    out.ms += hand.tapMs;
    while (round.isBlocked(out.ms)) out.ms += 50;
    out.taps += 1;
    const events = round.tap(card.id, out.ms);
    out.events.push(...events);
  };
  const remembers = () => rng() < hand.recall;
  while (!round.isCleared && out.taps < maxTaps) {
    const cards = down(round),
      seen = cards.filter((card) => card.kind !== null),
      unseen = cards.filter((card) => card.kind === null);
    const known = seen.find((card) =>
      seen.some((other) => other !== card && other.kind === card.kind),
    );
    const first = known && remembers() ? known : (unseen[0] ?? seen[0]);
    tap(first);
    const rest = down(round),
      mate = rest.find((card) => card.kind === first.kind),
      fresh = rest.filter((card) => card.kind === null),
      // 기억이 안 나면 안 본 것을, 그것도 없으면 아무거나 누른다
      guess = fresh[0] ?? rest[pickIndex(rest.length, rng)];
    const second = mate && remembers() ? mate : guess;
    tap(second);
    out.turns += 1;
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
