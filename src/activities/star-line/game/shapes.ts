import { say } from "@/lib/game-words";

import type { Point } from "./view";

// 별자리의 모양. 진짜 별자리가 아니라 오늘 하루에서 온 것들 — 별을 순서대로 이으면 그 물건의 윤곽이 된다.
// 점은 가로세로 1 인 네모 안의 자리(왼쪽 위가 0,0), path 는 긋는 순서(이미 지난 별로 돌아가 윤곽을 닫기도 한다)

/** 모양의 이름표(하늘에 뜨는 장난감과 짝이다) */
export type ShapeId =
  | "sleep"
  | "pillow"
  | "moon"
  | "phone"
  | "chicken"
  | "home"
  | "ramen"
  | "fish"
  | "heart"
  | "coffee"
  | "umbrella"
  | "cat"
  | "parcel"
  | "crown"
  | "beer"
  | "bus"
  | "cake"
  | "star";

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
    name: say({ ko: "베개자리", en: "Pillow", ja: "まくら座" }),
    tier: 0,
    points: [at(0.15, 0.12), at(0.85, 0.12), at(0.15, 0.88), at(0.85, 0.88)],
    path: [0, 1, 2, 3],
  },
  {
    id: "pillow",
    name: say({ ko: "이불자리", en: "Blanket", ja: "ふとん座" }),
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
    name: say({ ko: "치킨자리", en: "Fried Chicken", ja: "チキン座" }),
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
    name: say({ ko: "칼퇴자리", en: "Quitting Time", ja: "定時退社座" }),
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
    name: say({ ko: "라면자리", en: "Ramyeon", ja: "ラーメン座" }),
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
    name: say({ ko: "붕어빵자리", en: "Taiyaki", ja: "たい焼き座" }),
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
    name: say({ ko: "택배자리", en: "Parcel", ja: "荷物座" }),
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
    name: say({ ko: "월급자리", en: "Payday", ja: "給料座" }),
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
    name: say({ ko: "맥주자리", en: "Beer", ja: "ビール座" }),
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
  {
    id: "moon",
    name: say({ ko: "달자리", en: "Moon", ja: "月座" }),
    tier: 0,
    points: [at(0.62, 0.05), at(0.18, 0.3), at(0.18, 0.7), at(0.62, 0.95), at(0.5, 0.5)],
    path: [0, 1, 2, 3, 4, 0],
  },
  {
    id: "phone",
    name: say({ ko: "알림자리", en: "Notification", ja: "通知座" }),
    tier: 0,
    points: [at(0.2, 0.08), at(0.8, 0.08), at(0.8, 0.92), at(0.2, 0.92)],
    path: [0, 1, 2, 3, 0],
  },
  {
    id: "heart",
    name: say({ ko: "최애자리", en: "Bias", ja: "推し座" }),
    tier: 1,
    points: [
      at(0.5, 0.95),
      at(0.04, 0.42),
      at(0.24, 0.08),
      at(0.5, 0.34),
      at(0.76, 0.08),
      at(0.96, 0.42),
    ],
    path: [0, 1, 2, 3, 4, 5, 0],
  },
  {
    id: "coffee",
    name: say({ ko: "아아자리", en: "Iced Americano", ja: "アイスコーヒー座" }),
    tier: 1,
    points: [
      at(0.05, 0.15),
      at(0.66, 0.15),
      at(0.58, 0.92),
      at(0.14, 0.92),
      at(0.97, 0.33),
      at(0.93, 0.7),
    ],
    path: [1, 0, 3, 2, 1, 4, 5, 2],
  },
  {
    id: "umbrella",
    name: say({ ko: "우산자리", en: "Umbrella", ja: "かさ座" }),
    tier: 1,
    points: [
      at(0.04, 0.5),
      at(0.5, 0.06),
      at(0.96, 0.5),
      at(0.5, 0.5),
      at(0.5, 0.95),
      at(0.18, 0.86),
    ],
    path: [3, 0, 1, 2, 3, 4, 5],
  },
  {
    id: "cat",
    name: say({ ko: "고양이자리", en: "Cat", ja: "ねこ座" }),
    tier: 1,
    points: [
      at(0.06, 0.04),
      at(0.08, 0.68),
      at(0.5, 0.96),
      at(0.92, 0.68),
      at(0.94, 0.04),
      at(0.67, 0.32),
      at(0.33, 0.32),
    ],
    path: [0, 1, 2, 3, 4, 5, 6, 0],
  },
  {
    id: "bus",
    name: say({ ko: "막차자리", en: "Last Bus", ja: "終バス座" }),
    tier: 2,
    points: [
      at(0.04, 0.14),
      at(0.7, 0.14),
      at(0.97, 0.5),
      at(0.97, 0.88),
      at(0.04, 0.88),
      at(0.04, 0.5),
    ],
    path: [5, 0, 1, 2, 3, 4, 5, 2],
  },
  {
    id: "cake",
    name: say({ ko: "생일자리", en: "Birthday", ja: "誕生日座" }),
    tier: 2,
    points: [
      at(0.02, 0.95),
      at(0.02, 0.62),
      at(0.33, 0.62),
      at(0.33, 0.3),
      at(0.5, 0.02),
      at(0.67, 0.3),
      at(0.67, 0.62),
      at(0.98, 0.62),
      at(0.98, 0.95),
    ],
    path: [0, 1, 2, 3, 4, 5, 6, 7, 8, 0],
  },
  {
    id: "star",
    name: say({ ko: "칭찬자리", en: "Gold Star", ja: "ごほうび座" }),
    tier: 2,
    points: [at(0.5, 0.03), at(0.97, 0.4), at(0.79, 0.95), at(0.21, 0.95), at(0.03, 0.4)],
    path: [0, 2, 4, 1, 3, 0],
  },
];

/* ─── 내부 ─────────────────────────── */

function at(x: number, y: number): Point {
  return { x, y };
}
