import type { Board } from "./board";
import { mirror, readBoard } from "./board";

// 층마다 나올 수 있는 판. 손으로 그리지 않았다 — testing/mine.ts 가 마구 놓은 층 가운데
// 풀이 탐색으로 "최소 수가 딱 그 층의 수"인 것만 캤다(pool.test 가 판마다 다시 풀어 본다).
// 한 층의 판은 차의 수도 같고, 마구 밀어서는 좀처럼 안 풀리는 것만 남겼다. 좌우로 뒤집어 두 배로 쓴다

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
    "y242 y512 y022 x112 y402 y423 y303 x003",
    "y242 y142 y512 y332 x132 x003 x303 x223",
    "y242 y412 x402 y342 x322 y513 x103 x203",
    "y242 x212 x022 x042 y532 x313 y003 x133",
    "y242 y422 y302 x312 x102 x533 x203 x003",
    "y242 x312 y422 x502 x032 x123 x203 y323",
    "y242 x222 x322 x342 x012 y013 y123 x133",
    "y242 x322 y032 y342 y512 x223 x103 x013",
    "y242 y522 y032 x012 y012 x223 x123 x313",
    "y242 x212 y522 x102 x542 x013 x313 x133",
    "y242 y322 x102 y142 y432 x013 x203 x303",
    "y242 y032 x322 y302 x202 y533 x003 x103",
  ],
  [
    "y242 y332 y302 x532 x222 x012 y033 y413 x103 p02 p53",
    "y242 y302 x542 x312 x202 y422 x003 y503 y033 p34 p33",
    "y242 x242 x102 y402 x432 x332 y303 x003 x533 p14 p03",
    "y242 x212 y012 x012 y342 y042 x313 y523 y303 p41 p55",
    "y242 y322 y122 x402 y402 x342 x113 x003 y503 p55 p45",
    "y242 x222 x042 y412 y432 x022 y003 x533 x113 p52 p14",
    "y242 x222 y022 y432 y122 y502 x013 y523 y403 p05 p14",
    "y242 y402 x112 x332 y122 y502 x013 x223 x533 p05 p04",
    "y242 x322 y142 y302 x142 x212 y423 y023 x533 p40 p54",
    "y242 x302 y342 x022 y312 x542 y413 x203 y513 p11 p00",
    "y242 y512 x342 y412 y122 y022 x013 x113 x533 p44 p14",
    "y242 x122 y442 x022 y422 x042 y533 x303 y003 p12 p32",
  ],
];

/** 한 판에 쓸 세 층을 고른다. avoid 는 바로 앞 판에 나온 것 — 한 번 더 할 때 같은 층이 또 나오지 않는다 */
export function pickBoards(random: () => number, avoid: readonly string[] = []): string[] {
  return POOL.map((floor) => {
    const fresh = floor.filter((text) => !avoid.includes(text)),
      roll = random() * fresh.length,
      at = Math.floor(roll);
    return fresh[at];
  });
}

/** 고른 판을 층으로 편다. 반은 좌우로 뒤집는다(어려움은 같다) */
export function openBoard(text: string, random: () => number): Board {
  const board = readBoard(text);
  return random() < 0.5 ? mirror(board) : board;
}
