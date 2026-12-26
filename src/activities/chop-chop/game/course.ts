import type { Kind, Log, Side } from "./rules";

// 통나무가 오는 차례. 종류의 차례는 판마다 같다(기록이 운이 아니라 손에 달리게) — 옹이가 어느 쪽인지만 판마다 다르다.
// 처음 셋은 옹이가 없어 어느 쪽을 눌러도 쪼개지고, 새 종류는 하나씩 사이를 두고 나온다

const LETTERS: Readonly<Record<string, Kind>> = {
  p: "plain",
  k: "knot",
  T: "thick",
  w: "wet",
  s: "squirrel",
};

/** 종류의 차례(글자 하나가 통나무 하나) */
const ORDER = [
  "ppp", // 눌러 보기
  "kkkkpk", // 옹이
  "Tkkpk", // 굵은 것
  "wkkTk", // 젖은 것
  "skppkw", // 다람쥐
  "kTksk",
  "pppkwk",
  "skTkwk",
  "ksppkw",
  "Tkskwk",
  "kkspppwkTskwkk",
].join("");

/** 차례가 끝나면 여기부터 되풀이한다(계속 놀기) */
const LOOP_FROM = 36;

/** 같은 쪽 옹이가 이어지는 최대 수 */
const LONGEST_RUN = 3;

/** n 번째(0부터) 통나무의 종류 */
export function kindAt(n: number): Kind {
  const span = ORDER.length - LOOP_FROM,
    beyond = (n - LOOP_FROM) % span,
    at = n < ORDER.length ? n : LOOP_FROM + beyond;
  return LETTERS[ORDER[at]];
}

/** 옹이 쪽을 정하는 주사위(씨앗이 같으면 같은 판) */
export interface Dice {
  state: number;
  /** 마지막으로 나온 쪽과 그쪽이 이어진 수 */
  last: Side;
  run: number;
}

/** 새 주사위 */
export function rollDice(seed: number): Dice {
  return { state: seed >>> 0 || 1, last: 1, run: 0 };
}

/** n 번째 통나무를 만든다(옹이 쪽은 주사위로 — 같은 쪽이 너무 길게 이어지지 않는다) */
export function makeLog(n: number, dice: Dice): Log {
  const kind = kindAt(n);
  if (kind === "plain") return { kind, knot: 0 };
  const drawn: Side = next(dice) < 0.5 ? -1 : 1,
    flipped: Side = drawn === 1 ? -1 : 1,
    isTooLong = drawn === dice.last && dice.run >= LONGEST_RUN,
    knot = isTooLong ? flipped : drawn;
  dice.run = knot === dice.last ? dice.run + 1 : 1;
  dice.last = knot;
  return { kind, knot };
}

/* ─── 내부 ─────────────────────────── */

// mulberry32 — 0..1
function next(dice: Dice): number {
  dice.state = (dice.state + 0x6d2b79f5) >>> 0;
  let t = dice.state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
