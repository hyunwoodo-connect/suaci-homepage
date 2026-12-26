import type { Cord, Point } from "./geometry";

// 풀어야 할 줄들. 풀린 모양(homes)을 먼저 그려 두고 섞어서 내놓는다 — 그래서 어느 줄이든 반드시 풀린다

/** 줄의 종류: 이어폰 · 충전 케이블 · 전구 줄 · 털실 */
export type Look = "buds" | "cable" | "lights" | "yarn";

/** 줄 하나 */
export interface Knot {
  look: Look;
  /** 풀린 모양에서 구슬의 자리 */
  homes: readonly Point[];
  cords: readonly Cord[];
  /** 못에 박혀 못 움직이는 구슬 */
  pins: readonly number[];
  /** 섞을 때 옮겨 놓는 구슬 수 — 이만큼은 옮겨야 풀린다 */
  moves: number;
  /** 고양이가 지켜보는 줄 */
  hasCat: boolean;
}

/** 차례대로 푸는 줄 일곱(구슬 4 → 9) */
export const KNOTS: readonly Knot[] = [
  {
    look: "buds",
    homes: at([-0.2, -0.22], [0.2, -0.22], [0.2, 0.2], [-0.2, 0.2]),
    cords: ring(4),
    pins: [],
    moves: 1,
    hasCat: false,
  },
  {
    look: "buds",
    homes: at([0, -0.36], [0.32, -0.1], [0.2, 0.3], [-0.2, 0.3], [-0.32, -0.1]),
    cords: [...ring(5), [1, 4]],
    pins: [],
    moves: 2,
    hasCat: false,
  },
  {
    look: "cable",
    homes: at([0, -0.16], [0.15, 0.1], [-0.15, 0.1], [0, -0.44], [0.37, 0.32], [-0.37, 0.32]),
    cords: [
      [0, 1],
      [1, 2],
      [2, 0],
      [3, 4],
      [4, 5],
      [5, 3],
      [0, 3],
      [1, 4],
      [2, 5],
    ],
    pins: [],
    moves: 3,
    hasCat: false,
  },
  {
    look: "cable",
    homes: at([0, -0.4], [0.33, -0.2], [0.33, 0.2], [0, 0.4], [-0.33, 0.2], [-0.33, -0.2]),
    cords: [...ring(6), [0, 2], [2, 4], [4, 0]],
    pins: [0],
    moves: 3,
    hasCat: false,
  },
  {
    look: "lights",
    homes: at(
      [0, -0.42],
      [0.35, -0.21],
      [0.35, 0.21],
      [0, 0.42],
      [-0.35, 0.21],
      [-0.35, -0.21],
      [0, 0],
    ),
    cords: [...ring(6), [6, 0], [6, 2], [6, 4]],
    pins: [],
    moves: 4,
    hasCat: false,
  },
  {
    look: "lights",
    homes: at(
      [-0.36, -0.42],
      [0.36, -0.42],
      [0.36, 0.42],
      [-0.36, 0.42],
      [-0.14, -0.16],
      [0.14, -0.16],
      [0.14, 0.16],
      [-0.14, 0.16],
    ),
    cords: [...ring(4), [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]],
    pins: [2],
    moves: 3,
    hasCat: false,
  },
  {
    look: "yarn",
    homes: at(
      [-0.34, -0.42],
      [0, -0.42],
      [0.34, -0.42],
      [-0.34, 0],
      [0, 0],
      [0.34, 0],
      [-0.34, 0.42],
      [0, 0.42],
      [0.34, 0.42],
    ),
    cords: [
      [0, 1],
      [1, 2],
      [3, 4],
      [4, 5],
      [6, 7],
      [7, 8],
      [0, 3],
      [3, 6],
      [1, 4],
      [4, 7],
      [2, 5],
      [5, 8],
    ],
    pins: [4],
    moves: 5,
    hasCat: true,
  },
];

/** 한 줄에 가장 많은 구슬과 줄의 수(그리는 쪽이 자리를 미리 잡는다) */
export const MOST_BEADS = 9,
  MOST_CORDS = 12;

/* ─── 내부 ─────────────────────────── */

function at(...pairs: readonly (readonly [number, number])[]): Point[] {
  return pairs.map(([x, y]) => ({ x, y }));
}

// 0-1-2-…-0 으로 이어진 고리
function ring(count: number): Cord[] {
  return Array.from({ length: count }, (_, i): Cord => [i, (i + 1) % count]);
}
