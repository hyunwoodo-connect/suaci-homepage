import type { Board } from "./board";
import { mirror, readBoard } from "./board";

// 날마다 나올 수 있는 판. 손으로 그리지 않았다 — testing/mine.ts 가 마구 놓은 주차장 가운데
// 풀이 탐색으로 "최소 수가 딱 그날의 수"인 것만 캤다(pool.test 가 판마다 다시 풀어 본다).
// 하루의 판은 차의 수도 같고, 보지 않고 마구 밀어서는 오래 걸리는 것만 남겼다(testing/hands.ts 의 손).
// 금요일의 판은 풀이대로 밀면 길이 뚫린 순간 굴러올 차가 있다. 좌우로 뒤집어 두 배로 쓴다

/** 날마다의 판(글자로 — readBoard 가 읽는다). 내 차는 늘 첫째 */
export const POOL: readonly (readonly string[])[] = [
  [
    "y242 x042 y322 x122",
    "y242 x022 y322 y432",
    "y242 x122 y402 y442",
    "y242 x402 x122 x442",
    "y242 x222 x102 x532",
    "y242 x432 x322 x232",
    "y242 x212 x232 y342",
    "y242 x502 x342 x212",
    "y242 x122 y522 x142",
    "y242 x112 x202 x332",
    "y242 x112 x142 x532",
    "y242 y122 x142 x322",
  ],
  [
    "y242 x212 y522 y432 x102 x013",
    "y242 y412 x442 x212 y332 x013",
    "y242 x142 x112 x042 x222 y433",
    "y242 y302 y142 y522 x102 x203",
    "y242 y512 x212 x332 y312 y023",
    "y242 x122 x022 y402 x442 x233",
    "y242 x112 x302 x342 x132 x213",
    "y242 x122 y522 y002 y402 y103",
    "y242 x302 y422 x022 y142 x103",
    "y242 x402 x102 x122 x332 x213",
    "y242 y322 x542 x212 y022 x033",
    "y242 y132 x212 x102 y542 x013",
  ],
  [
    "y242 y512 x032 x402 x222 y432 x123",
    "y242 y542 x112 x132 x312 y432 y023",
    "y242 y432 x002 x542 x222 y512 x103",
    "y242 y122 y412 x332 y522 x222 x003",
    "y242 x002 y542 x322 x022 x532 x103",
    "y242 y532 x022 x142 y322 x102 x203",
    "y242 y512 y532 y042 x022 y002 x213",
    "y242 y522 x532 x112 y132 y502 x203",
    "y242 y312 x022 y402 y432 x542 x203",
    "y242 y542 x342 x212 x322 x232 x103",
    "y242 x302 y542 y512 y402 x532 x103",
    "y242 y342 x022 x232 y102 x212 x123",
  ],
  [
    "y242 y332 x532 x122 x012 x032 y533 x223 p04",
    "y242 x232 x402 y432 y502 x542 x123 x023 p00",
    "y242 y022 x002 x102 y502 x322 y433 x223 p30",
    "y242 y342 x132 y532 x202 x302 y503 x023 p01",
    "y242 y422 x202 x542 y532 x322 y033 x013 p52",
    "y242 x032 y542 x342 x312 x202 y313 x103 p42",
    "y242 x312 y412 x032 x202 y142 x113 y333 p50",
    "y242 x002 y442 y412 y122 y332 x103 y503 p04",
    "y242 x142 y042 x212 y022 y442 x313 x013 p54",
    "y242 y312 x502 y502 x542 y402 y013 x013 p44",
    "y242 y432 y002 x042 x322 x132 x213 y533 p03",
    "y242 x102 x202 x042 y412 y542 x303 y513 p45",
  ],
  [
    "y242 x322 y502 x032 x112 y432 x202 y133 x233 p00 p10",
    "y242 x022 x042 x332 x222 y532 y122 x123 y033 p01 p15",
    "y242 x502 y412 y502 x122 x342 y542 x213 y023 p00 p14",
    "y242 x222 x332 x022 y012 y342 x312 x133 y533 p00 p05",
    "y242 x222 y002 y502 y342 y432 x132 y023 x013 p53 p11",
    "y242 x002 x232 x212 y132 y542 x532 x103 x023 p33 p03",
    "y242 x232 x502 y442 y402 x112 y342 y523 x323 p00 p02",
    "y242 x312 x102 y302 y022 y322 x012 y423 y513 p14 p12",
    "y242 y502 x122 x002 y032 y322 x442 x203 y133 p55 p35",
    "y242 x022 y022 x442 y412 x042 y132 x113 x533 p33 p15",
    "y242 x322 y442 y012 x242 x402 x212 x133 x033 p32 p13",
    "y242 y142 x332 x042 y042 y512 x022 x123 x533 p44 p32",
  ],
];

/** 깬 적이 있는 사람의 월요일(3수) — 두 번째 판부터는 첫날도 한 번 더 보게 */
export const BACK_POOL: readonly string[] = [
  "y242 y122 x112 y302 x222",
  "y242 x342 x212 x432 x322",
  "y242 y032 x332 x212 x112",
  "y242 x402 y122 x322 x222",
  "y242 x322 x212 y512 x232",
  "y242 y142 x012 y442 x222",
  "y242 y012 y412 x432 x222",
  "y242 x212 x442 y412 x112",
  "y242 x212 x012 y012 x142",
  "y242 y112 y412 x002 x122",
  "y242 x322 y132 y032 x212",
  "y242 x012 y402 y132 x112",
];

/**
 * 한 판에 쓸 닷새를 고른다. avoid 는 바로 앞 판에 나온 것 — 한 번 더 할 때 같은 판이 또 나오지 않는다.
 * isBack 은 깬 적이 있는 사람 — 월요일을 3수짜리에서 고른다
 */
export function pickBoards(
  random: () => number,
  avoid: readonly string[] = [],
  isBack = false,
): string[] {
  return POOL.map((floor, at) => {
    const from = at === 0 && isBack ? BACK_POOL : floor;
    return pickBoard(from, random, avoid);
  });
}

/** 하루의 판 하나를 고른다. avoid 를 다 빼면 남는 것이 없을 때는 맨 끝의 것(지금 깔린 판)만 피한다 */
export function pickBoard(
  floor: readonly string[],
  random: () => number,
  avoid: readonly string[] = [],
): string {
  const current = avoid.at(-1),
    unseen = floor.filter((text) => !avoid.includes(text)),
    others = floor.filter((text) => text !== current),
    fresh = unseen.length > 0 ? unseen : others,
    roll = random() * fresh.length,
    at = Math.floor(roll);
  return fresh[at];
}

/** 고른 판을 주차장으로 편다. 반은 좌우로 뒤집는다(어려움은 같다) */
export function openBoard(text: string, random: () => number): Board {
  const board = readBoard(text);
  return random() < 0.5 ? mirror(board) : board;
}
