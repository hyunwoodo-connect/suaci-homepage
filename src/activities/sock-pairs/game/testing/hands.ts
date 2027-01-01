import type { Rng } from "@/lib/game-kit/random";
import { seeded } from "@/lib/game-kit/random";

import { twinOf } from "../kinds";
import { DOT_COUNT, FIELD } from "../layout";
import type { Sock, Target } from "../rules";
import { Round } from "../rules";

// 시험용 자동 손: 규칙만으로 한 판을 논다. 눈으로 찾는 손은 양말을 하나씩 훑어보는 데 시간이 들고(가린 것은 더 오래),
// 닮은 무늬를 짝으로 잘못 보기도 한다. 마구 누르는 손은 보지 않고 누른다

/** 이번에 하는 것: 기다렸다가(ms) 누른다(null 이면 누르지 않는다) */
export interface Move {
  wait: number;
  target: Target | null;
}

/** 자동 손 */
export type Hand = (round: Round, now: number, rng: Rng) => Move;

/** 눈으로 찾는 손의 솜씨 */
export interface Skill {
  /** 양말 하나를 훑어보는 시간(ms) — 가린 것은 이보다 오래 걸린다 */
  look: number;
  /** 손가락이 가서 누르는 시간(ms) */
  motor: number;
  /** 닮지 않은 것을 짝으로 잘못 볼 확률(많이 가린 것일수록 커진다) · 닮은 무늬를 짝으로 잘못 볼 확률 */
  slip: number;
  twinSlip: number;
  /** 짝이 바닥에 없을 때(고양이·내 발) 알아채는 데 드는 시간(ms) */
  puzzle: number;
}

/** 손 모형 셋 */
export const HANDS: Record<"good" | "fair" | "poor", Skill> = {
  good: { look: 300, motor: 330, slip: 0.004, twinSlip: 0.08, puzzle: 500 },
  fair: { look: 430, motor: 450, slip: 0.03, twinSlip: 0.45, puzzle: 1500 },
  poor: { look: 640, motor: 620, slip: 0.05, twinSlip: 0.6, puzzle: 4000 },
};
/** 한 번도 안 틀리고 망설이지 않는 기계 */
export const MACHINE: Skill = { look: 160, motor: 250, slip: 0, twinSlip: 0, puzzle: 0 };

/** 가린 양말을 알아보는 데 더 드는 시간의 비 */
const HIDDEN_COST = 1.5;
/** 셈의 한 걸음(ms) */
const TICK = 50;

/** 한 판의 결과 */
export interface Result {
  isCleared: boolean;
  seconds: number;
  misses: number;
  /** 10초 때 서랍에 든 켤레 · 판 동안 가장 많이 든 켤레 */
  countAt10: number;
  peak: number;
}

/** 눈으로 찾는 손 */
export function looker(skill: Skill): Hand {
  return (round, now, rng) => {
    if (round.isBlocked(now)) return { wait: TICK, target: null };
    const held = round.picked === null ? undefined : round.sockOf(round.picked);
    if (!held) return choose(round, skill, rng);
    // 짝이 꼼지락거려 알려 주면 그것을 누른다
    const hint = round.hintAt(now);
    if (hint !== null) return { wait: skill.look + skill.motor, target: hint };
    const move = seek(round, held, skill, rng),
      hintIn = hintDelay(round, now);
    return move.wait > hintIn ? { wait: hintIn, target: null } : move;
  };
}

/** 바닥의 아무 데나 누르는 손(초당 rate 번) */
export function masher(rate: number): Hand {
  return (round, _now, rng) => {
    const x = FIELD.left - 0.3 + rng() * (FIELD.right - FIELD.left + 0.6),
      z = FIELD.back - 0.6 + rng() * (FIELD.front - FIELD.back + 0.9);
    return { wait: 1000 / rate, target: round.targetAt(x, z) };
  };
}

/** 보지 않고 양말만 골라 누르는 손(초당 rate 번) — 마구 누르기 가운데 가장 운이 좋은 경우 */
export function sockMasher(rate: number): Hand {
  return (round, _now, rng) => {
    const floor = round.floor,
      sock = floor[Math.floor(rng() * floor.length)];
    return { wait: 1000 / rate, target: sock?.id ?? null };
  };
}

/** 그 손으로 한 판을 논다(limit 초까지) */
export function play(seed: number, hand: Hand, limit = 200): Result {
  const round = new Round(seeded(seed)),
    rng = seeded(seed ^ 0x9e3779b9);
  let now = 0,
    countAt10 = -1,
    peak = 0;
  while (!round.isCleared && now < limit * 1000) {
    const move = hand(round, now, rng),
      until = now + Math.max(TICK, move.wait);
    while (now < until) {
      now += TICK;
      round.step(now);
      if (countAt10 < 0 && now >= 10_000) countAt10 = round.count;
    }
    if (move.target !== null) round.tap(move.target, now);
    peak = Math.max(peak, round.count);
  }
  if (countAt10 < 0) countAt10 = round.count;
  return {
    isCleared: round.isCleared,
    seconds: now / 1000,
    misses: round.missCount,
    countAt10,
    peak,
  };
}

/* ─── 내부 ─────────────────────────── */

// 한 짝을 고른다: 잘 보이는 것 가운데 하나
function choose(round: Round, skill: Skill, rng: Rng): Move {
  const seen = round.floor
    .filter((sock) => !isUnderCat(round, sock))
    .map((sock) => ({ sock, open: round.openOf(sock).length }))
    .sort((one, other) => other.open - one.open)
    .slice(0, 3);
  if (seen.length === 0) return { wait: skill.motor, target: "cat" };
  const { sock } = seen[Math.floor(rng() * seen.length)];
  return { wait: skill.look * 2 + skill.motor, target: sock.id };
}

// 든 것의 짝을 찾는다: 바닥의 양말을 하나씩 훑다가 짝을 만나면 누른다. 닮은 것에 속으면 그것을 누른다
function seek(round: Round, held: Sock, skill: Skill, rng: Rng): Move {
  const others = round.floor.filter((sock) => sock.id !== held.id),
    order = others
      .map((sock) => ({ sock, roll: rng() }))
      .sort((one, other) => one.roll - other.roll);
  let wait = 0;
  for (const { sock } of order) {
    const hidden = 1 - round.openOf(sock).length / DOT_COUNT;
    wait += skill.look * (1 + hidden * HIDDEN_COST);
    const isUnder = isUnderCat(round, sock);
    if (sock.kind === held.kind)
      return { wait: wait + skill.motor, target: isUnder ? "cat" : sock.id };
    if (isUnder) continue;
    const isTwin = twinOf(held.kind) === sock.kind,
      chance = isTwin ? skill.twinSlip : skill.slip * (0.3 + hidden * 2);
    if (rng() < chance) return { wait: wait + skill.motor, target: sock.id };
  }
  // 바닥에 없다: 고양이가 물고 있거나 내 발에 있다
  const mate = round.socks.find(
    (sock) => sock.kind === held.kind && sock.id !== held.id && sock.where !== "gone",
  );
  wait += skill.puzzle + skill.motor;
  if (mate?.where === "foot") return { wait, target: mate.id };
  if (mate?.where === "mouth") return { wait, target: "cat" };
  // 든 것이 내 발의 것이고 짝이 아직 안 쏟아졌다: 내려놓는다
  return { wait, target: held.id };
}

// 지금부터 알림이 뜰 때까지(ms)
function hintDelay(round: Round, now: number): number {
  for (let ahead = 0; ahead < 8000; ahead += TICK)
    if (round.hintAt(now + ahead) !== null) return ahead;
  return Infinity;
}

function isUnderCat(round: Round, sock: Sock): boolean {
  return round.cat.mode === "sit" && round.cat.sock === sock.id;
}
