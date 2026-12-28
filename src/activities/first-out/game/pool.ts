import type { Board } from "./board";
import { mirror, readBoard } from "./board";

// 층마다 나올 수 있는 판. 손으로 그리지 않았다 — testing/mine.ts 가 마구 놓은 층 가운데
// 풀이 탐색으로 "최소 수가 딱 그 층의 수"인 것만 캤다(pool.test 가 판마다 다시 풀어 본다).
// 한 층의 판은 차의 수도 같고, 마구 밀어서는 좀처럼 안 풀리는 것만 남겼다 — 밀기에 제한이 있는 층은
// 생각 없는 손(testing/hands.ts)이 그 밀기 안에 빼는 일이 드문 판만. 좌우로 뒤집어 두 배로 쓴다

/** 층마다의 판(글자로 — readBoard 가 읽는다). 내 차는 늘 첫째 */
export const POOL: readonly (readonly string[])[] = [
  [
    "y242 x212 y342 x322 x142",
    "y242 y022 x112 x022 y422",
    "y242 x022 y412 x322 y042",
    "y242 x112 y542 x312 x242",
    "y242 x022 y112 x122 y502",
    "y242 y502 x122 x012 y342",
    "y242 x122 y502 y402 x322",
    "y242 x012 y322 x112 y042",
    "y242 y542 x322 y002 x122",
    "y242 x332 y542 x222 x112",
    "y242 y322 x212 x032 y022",
    "y242 x312 x112 y342 x032",
  ],
  [
    "y242 y012 x032 x212 y412 y323 y503 x303",
    "y242 x322 y042 y512 x012 x103 y423 y123",
    "y242 x342 x232 x502 y402 x103 x433 x003",
    "y242 x232 y402 y012 x332 y123 x433 x003",
    "y242 x332 y032 x202 y302 y523 y403 x103",
    "y242 y302 x332 y032 y002 x203 y403 y523",
    "y242 x232 y502 x442 x202 x123 x313 x013",
    "y242 y412 x332 y132 y522 x103 x023 x533",
    "y242 y112 x322 x122 y522 x003 y403 y013",
    "y242 y512 y402 y332 y422 x103 x003 y023",
    "y242 y402 x342 x532 y022 x433 x113 x013",
    "y242 y332 y412 y432 y502 x113 y023 x003",
  ],
  [
    "y242 y422 y402 x222 x122 x302 y003 y503 x013 p34 p55",
    "y242 x302 x122 y112 y432 y042 y503 x013 y403 p55 p02",
    "y242 x332 x102 y412 x212 x312 y533 x033 y023 p05 p15",
    "y242 y032 x142 y522 x202 y312 x323 x013 x533 p15 p14",
    "y242 x532 x242 x332 y402 y122 y003 x113 x013 p15 p53",
    "y242 x302 x322 x432 x112 y002 y513 x023 x223 p31 p45",
    "y242 x022 x342 y502 y022 y142 x113 x533 y323 p54 p12",
    "y242 y402 x532 x332 y022 y302 x223 x003 y523 p11 p51",
    "y242 y412 y022 y132 y512 x222 x333 x113 x023 p05 p34",
    "y242 x442 y402 x532 y322 x342 x103 x013 y503 p12 p14",
    "y242 y312 x242 y502 y442 y012 x003 y533 y123 p33 p03",
    "y242 y032 x432 x332 y412 y512 x023 x113 y133 p32 p00",
  ],
];

/** 깬 적이 있는 사람의 첫 층(4수) — 두 번째 판부터는 첫 층도 한 번 더 생각하게 */
export const BACK_POOL: readonly string[] = [
  "y242 y022 y512 y422 x212 x022",
  "y242 x142 y002 y542 x212 x112",
  "y242 y102 y422 x022 x322 x212",
  "y242 y432 x142 x112 x312 x212",
  "y242 x212 x012 y142 x322 x032",
  "y242 x222 x122 x202 y502 y422",
  "y242 x212 x322 x242 x042 x012",
  "y242 x112 x342 y512 x212 x012",
  "y242 x122 y432 x012 x322 y012",
  "y242 x342 x012 x042 x312 x112",
  "y242 y432 x042 x122 x222 x312",
  "y242 x222 y022 x022 y412 y532",
];

/**
 * 한 판에 쓸 세 층을 고른다. avoid 는 바로 앞 판에 나온 것 — 한 번 더 할 때 같은 층이 또 나오지 않는다.
 * isBack 은 깬 적이 있는 사람 — 첫 층을 4수짜리에서 고른다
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

/** 한 층의 판 하나를 고른다. avoid 를 다 빼면 남는 것이 없을 때는 맨 끝의 것(지금 깔린 판)만 피한다 */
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

/** 고른 판을 층으로 편다. 반은 좌우로 뒤집는다(어려움은 같다) */
export function openBoard(text: string, random: () => number): Board {
  const board = readBoard(text);
  return random() < 0.5 ? mirror(board) : board;
}
