import type { Rng } from "@/lib/game-kit/random";
import { shuffled } from "@/lib/game-kit/random";

import type { Pass } from "./rope";

// 판의 차례: 줄 돌리기 묶음들을 판마다 다르게 섞는다. 배우는 처음 세 줄과 마지막 셋의 모양만 정해져 있다

/** 발 앞에서 기다려 주는 처음 줄의 수 */
export const OPENING = 3;

/** 묶음: 고르게 · 점점 빠르게 · 멈칫 · 느리게 · 두 줄 · 머리 높이 · 섞어서 · 짧게 짧게 길게 */
export type Trick = "plain" | "rush" | "stall" | "slow" | "double" | "high" | "mixed" | "skip";

/** 줄 하나(두 줄 돌리기면 한 쌍)를 앞의 것에서 gap 초 뒤에 돌린다 */
export interface Beat {
  gap: number;
  type: "low" | "high" | "double";
  isStalled?: boolean;
  /** 더 오래 멈칫했다가 확 떨어진다 */
  isSnap?: boolean;
  isLesson?: boolean;
}

/** 두 줄 돌리기의 첫 줄과 둘째 줄 사이(초) — 짧은 뜀으로는 못 넘는다 */
export const DOUBLE_GAP = 0.42;
/** 판마다 줄이 도는 시간(초) */
const PACE = [1.02, 0.92, 0.86, 0.8] as const;

/** 한 판의 묶음 차례 */
export class Program {
  /** 이 판에서 먼저 배우는 것과 나중에 배우는 것 */
  readonly early: "double" | "high";
  readonly late: "double" | "high";
  private bag: Trick[] = [];
  private stage = -1;
  private last: Trick | null = null;
  private readonly taught = new Set<Trick>();
  /** 배울 줄을 이미 깔아 두었다 */
  private readonly offered = new Set<Trick>();

  constructor(private readonly rng: Rng) {
    const isHighFirst = rng() < 0.5;
    this.early = isHighFirst ? "high" : "double";
    this.late = isHighFirst ? "double" : "high";
  }

  /** 배웠다 — 다음부터는 기다려 주지 않는다 */
  learn(trick: "double" | "high") {
    this.taught.add(trick);
  }

  /** 이미 배웠나 */
  knows(trick: "double" | "high"): boolean {
    return this.taught.has(trick);
  }

  /** 다음 묶음 */
  next(stage: number): { trick: Trick; beats: Beat[] } {
    if (stage !== this.stage) {
      this.stage = stage;
      this.bag = [];
    }
    // 배울 때가 된 것은 다른 묶음보다 먼저 — 마지막 판 앞에서 반드시 한 번씩 배운다
    const due = stage === 0 ? [] : stage === 1 ? [this.early] : [this.early, this.late],
      fresh = due.find((one) => !this.taught.has(one) && !this.offered.has(one));
    if (fresh) {
      this.offered.add(fresh);
      return this.deal(fresh);
    }
    if (this.bag.length === 0) this.fill();
    const trick = this.bag.shift() ?? "plain";
    return this.deal(trick);
  }

  /** 깔아 둔 줄을 거둬들였다 — 아직 못 배운 것은 다시 깐다 */
  recall() {
    this.offered.clear();
  }

  /** 넘어졌다 일어난 뒤 숨을 고르는 묶음. 거푸 걸렸으면(slips) 더 길게 고른다 */
  breath(stage: number, slips: number): Beat[] {
    this.recall();
    const gap = PACE[stage] + 0.14,
      count = slips >= 4 ? 4 : slips >= 2 ? 3 : 1,
      calm = Array.from({ length: count }, (): Beat => ({ gap, type: "low" }));
    return [{ gap: 1.2, type: "low" }, ...calm];
  }

  /** 마지막 구간의 남은 left 개: 톡·밀기·꾹이 섞여 점점 빨라지고, 마지막 하나는 한 박 뜸을 들인다 */
  finale(left: number): Beat[] {
    const { rng } = this,
      last: Beat = { gap: 1.75 + rng() * 0.3, type: "low", isStalled: true, isSnap: true };
    if (left <= 1) return [last];
    const mixed = left - 1,
      kinds = finaleKinds(mixed, rng),
      quicken = 0.34 / kinds.length;
    const beats = kinds.map((type, i): Beat => {
      const pace = 1.04 - quicken * i,
        gap = type === "double" ? pace + 0.16 : pace;
      return { gap, type };
    });
    return [...beats, last];
  }

  /* ─── 내부 ─────────────────────────── */

  private fill() {
    const { early, late } = this;
    const kinds: readonly Trick[][] = [
      ["plain", "slow", "skip", "stall"],
      [early, "rush", "stall", early, "stall"],
      [late, "stall", early, "rush", late, "stall"],
      ["mixed", "stall", "double", "high", "rush", "mixed"],
    ];
    const bag = shuffled(kinds[this.stage], this.rng);
    // 같은 묶음이 이어지지 않게
    const isRepeated = bag[0] === this.last && bag.length > 1,
      [first] = bag;
    if (isRepeated) {
      bag.shift();
      bag.push(first);
    }
    this.bag = bag;
  }

  private deal(trick: Trick): { trick: Trick; beats: Beat[] } {
    this.last = trick;
    const { rng } = this,
      sway = 0.9 + rng() * 0.2,
      pace = PACE[this.stage] * sway,
      roll = rng();
    const low = (gap = pace): Beat => ({ gap, type: "low" }),
      wait = (type: Beat["type"], gap: number): Beat => ({ gap, type, isStalled: true });
    if (trick === "slow") {
      const slow = pace * 1.45;
      return { trick, beats: [low(), low(slow), low()] };
    }
    if (trick === "skip") {
      const quick = pace * 0.8,
        long = pace * 1.35,
        gaps = roll < 0.5 ? [quick, quick, long] : [long, quick, quick];
      return { trick, beats: gaps.map((gap) => low(gap)) };
    }
    if (trick === "rush") {
      const count = roll < 0.5 ? 5 : 6,
        beats: Beat[] = [];
      for (let i = 0; i < count; i += 1) {
        const quick = pace * 0.88 ** i,
          gap = Math.max(0.56, quick);
        beats.push({ gap, type: "low" });
      }
      const after = pace * 1.25;
      beats.push({ gap: after, type: "low" });
      return { trick, beats };
    }
    if (trick === "stall") {
      const held = 1.2 + roll * 0.4,
        before = rng() < 0.5 ? [low()] : [low(), low()],
        again = rng() < 0.4 ? [wait("low", held)] : [low()];
      return { trick, beats: [...before, wait("low", held), ...again] };
    }
    if (trick === "double" || trick === "high") {
      const isLesson = !this.taught.has(trick),
        gap = trick === "double" ? 1.2 : pace * 1.12,
        one: Beat = { gap, type: trick };
      if (isLesson) return { trick, beats: [low(), { ...one, isLesson }, low(1.3), { ...one }] };
      const beats = roll < 0.4 ? [one, { ...one }, low()] : [one, low(), { ...one }];
      return { trick, beats: roll > 0.75 ? [low(), ...beats] : beats };
    }
    if (trick === "mixed") {
      const pair: Beat = { gap: 1.2, type: "double" },
        over: Beat = { gap: pace * 1.1, type: "high" },
        held = 1.3 + roll * 0.3,
        tricky = wait("high", held),
        easy = low(),
        parts = shuffled([pair, over, tricky, easy], rng);
      return { trick, beats: parts };
    }
    return { trick, beats: [low(), low(), low()] };
  }
}

/** 묶음의 줄 하나를 두 줄의 도는 길로 옮긴다 */
export function layBeat(
  beat: Beat,
  after: { at: number; turn: number; isDouble: boolean },
  second: { at: number; turn: number } | null,
  id: number,
): Pass[] {
  // 두 줄을 넘으려 오래 떠 있던 사람이 내려올 틈을 준다
  const spare = after.isDouble ? DOUBLE_GAP - 0.04 : 0,
    at = after.at + beat.gap + spare;
  const first: Pass = {
    id,
    rope: 0,
    kind: beat.type === "high" ? "high" : "low",
    shape: beat.isSnap ? "snap" : beat.isStalled ? "stall" : "swing",
    from: after.at,
    start: after.turn,
    at,
    turn: after.turn + 1,
    double: beat.type === "double" ? "first" : null,
    isLesson: beat.isLesson ?? false,
  };
  if (beat.type !== "double") return [first];
  const over = at + DOUBLE_GAP,
    // 둘째 줄은 머리 위에서 나타나거나, 앞의 바퀴에서 이어 돈다
    isLinked = second !== null && over - second.at < 2.2,
    fall = beat.gap * 0.62,
    from = isLinked ? second.at : over - fall,
    start = isLinked ? second.turn : 0.5,
    turn = isLinked ? second.turn + 1 : 1;
  const other: Pass = {
    ...first,
    id: id + 1,
    rope: 1,
    shape: "swing",
    from,
    start,
    at: over,
    turn,
    double: "second",
    isLesson: false,
  };
  return [first, other];
}

/* ─── 내부 ─────────────────────────── */

// 세 손짓을 고루 섞어 count 개를 채운다(두 줄은 둘로 센다). 같은 어려운 줄이 이어지지 않는다
function finaleKinds(count: number, rng: Rng): Beat["type"][] {
  const isWide = count >= 3,
    hard: Beat["type"][] = isWide ? ["double", "high"] : ["high"],
    used = isWide ? 3 : 1,
    rest = count - used,
    spare = Math.max(0, rest),
    extra = Array.from({ length: spare }, (_, i): Beat["type"] => (i === 2 ? "high" : "low")),
    order = shuffled([...hard, ...extra], rng);
  return order;
}
