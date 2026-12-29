import type { Point } from "./view";

// 별자리의 모양. 진짜 별자리가 아니라 오늘 하루에서 온 것들 — 별을 순서대로 이으면 그 물건의 윤곽이 된다.
// 점은 가로세로 1 인 네모 안의 자리(왼쪽 위가 0,0), path 는 긋는 순서(이미 지난 별로 돌아가 윤곽을 닫기도 한다)

/** 모양의 이름표(하늘에 뜨는 장난감과 짝이다) */
export type ShapeId =
  "sleep" | "pillow" | "chicken" | "home" | "ramen" | "fish" | "parcel" | "crown" | "beer";

/** 별자리 하나 */
export interface Shape {
  id: ShapeId;
  /** 다 그리면 부르는 이름 */
  name: string;
  /** 어려운 정도: 0 = 배우는 것, 1 = 가운데, 2 = 뒤쪽 */
  tier: 0 | 1 | 2;
  points: readonly Point[];
  path: readonly number[];
}

/** 모든 별자리 */
export const SHAPES: readonly Shape[] = [
  {
    id: "sleep",
    name: "늦잠자리",
    tier: 0,
    points: [at(0.15, 0.12), at(0.85, 0.12), at(0.15, 0.88), at(0.85, 0.88)],
    path: [0, 1, 2, 3],
  },
  {
    id: "pillow",
    name: "이불자리",
    tier: 0,
    points: [
      at(0.06, 0.3),
      at(0.5, 0.18),
      at(0.94, 0.3),
      at(0.94, 0.76),
      at(0.5, 0.88),
      at(0.06, 0.76),
    ],
    path: [0, 1, 2, 3, 4, 5, 0],
  },
  {
    id: "chicken",
    name: "치킨자리",
    tier: 1,
    points: [
      at(0.1, 0.86),
      at(0.4, 0.66),
      at(0.2, 0.38),
      at(0.45, 0.05),
      at(0.85, 0.2),
      at(0.78, 0.58),
      at(0.32, 0.98),
    ],
    path: [0, 1, 2, 3, 4, 5, 1, 6],
  },
  {
    id: "home",
    name: "칼퇴자리",
    tier: 1,
    points: [
      at(0.08, 0.92),
      at(0.08, 0.44),
      at(0.5, 0.08),
      at(0.92, 0.44),
      at(0.92, 0.92),
      at(0.5, 0.92),
    ],
    path: [0, 1, 2, 3, 4, 5, 0],
  },
  {
    id: "ramen",
    name: "라면자리",
    tier: 1,
    points: [
      at(0.88, 0.02),
      at(0.6, 0.42),
      at(0.97, 0.42),
      at(0.75, 0.92),
      at(0.25, 0.92),
      at(0.03, 0.42),
    ],
    path: [0, 1, 2, 3, 4, 5, 1],
  },
  {
    id: "fish",
    name: "붕어빵자리",
    tier: 1,
    points: [
      at(0.03, 0.5),
      at(0.38, 0.15),
      at(0.68, 0.5),
      at(0.97, 0.15),
      at(0.97, 0.85),
      at(0.38, 0.85),
    ],
    path: [0, 1, 2, 3, 4, 2, 5, 0],
  },
  {
    id: "parcel",
    name: "택배자리",
    tier: 2,
    points: [
      at(0.06, 0.4),
      at(0.28, 0.08),
      at(0.95, 0.08),
      at(0.72, 0.4),
      at(0.06, 0.94),
      at(0.72, 0.94),
      at(0.95, 0.62),
    ],
    path: [2, 1, 0, 3, 2, 6, 5, 3, 0, 4, 5],
  },
  {
    id: "crown",
    name: "월급자리",
    tier: 2,
    points: [
      at(0.1, 0.9),
      at(0.05, 0.25),
      at(0.3, 0.55),
      at(0.5, 0.1),
      at(0.7, 0.55),
      at(0.95, 0.25),
      at(0.9, 0.9),
    ],
    path: [0, 1, 2, 3, 4, 5, 6, 0],
  },
  {
    id: "beer",
    name: "맥주자리",
    tier: 2,
    points: [
      at(0.68, 0.95),
      at(0.12, 0.95),
      at(0.12, 0.32),
      at(0.27, 0.05),
      at(0.53, 0.05),
      at(0.68, 0.32),
      at(0.98, 0.44),
      at(0.98, 0.76),
    ],
    path: [0, 1, 2, 3, 4, 5, 6, 7, 0, 5],
  },
];

/* ─── 내부 ─────────────────────────── */

function at(x: number, y: number): Point {
  return { x, y };
}
