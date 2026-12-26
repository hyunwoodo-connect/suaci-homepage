// 이 게임의 색: 맑은 낮 하늘에서 구름 위를 지나 노을 지는 바다로 넘어간다. mood 0(빌딩 숲) → 1(구름 위) → 2(바다와 노을)

/** 한 구간의 하늘빛 */
export interface Mood {
  /** 하늘의 위·가운데·아래 */
  top: string;
  mid: string;
  low: string;
  /** 멀어지며 섞이는 빛 */
  haze: string;
  /** 해의 빛과 화면에서의 높이(0 아래 … 1 위) */
  sun: string;
  sunY: number;
  /** 햇빛·하늘빛·땅에서 되비치는 빛 */
  light: string;
  skyLight: string;
  bounce: string;
}

/** 빌딩 숲 · 구름 위 · 바다와 노을 */
export const MOODS: readonly Mood[] = [
  {
    top: "#1f86ea",
    mid: "#6cc4ff",
    low: "#d9f4ff",
    haze: "#c4eaff",
    sun: "#fff6c8",
    sunY: 0.84,
    light: "#fff4dc",
    skyLight: "#d6ecff",
    bounce: "#f0dcc4",
  },
  {
    top: "#2d6fe0",
    mid: "#8fc2ff",
    low: "#ffe9f3",
    haze: "#f4ecff",
    sun: "#fff0b8",
    sunY: 0.7,
    light: "#fff0d8",
    skyLight: "#e4e8ff",
    bounce: "#ffeef6",
  },
  {
    top: "#4a3f9e",
    mid: "#ff7d6b",
    low: "#ffd98a",
    haze: "#ffb690",
    sun: "#fff1b0",
    sunY: 0.5,
    light: "#ffc48a",
    skyLight: "#ffb9a8",
    bounce: "#7a6ac8",
  },
];

/** 종이·잉크·금빛·알림 빨강 */
export const PAPER = "#fffdf6",
  PAPER_SHADE = "#e4e1d6",
  INK_BLUE = "#1d3fa8",
  GOLD = "#ffc531",
  GOLD_DEEP = "#e08a00",
  ALERT = "#ff4b4b",
  WHITE = "#ffffff";
/** 빌딩의 벽 빛깔 */
export const WALLS: readonly string[] = [
  "#ffe6bd",
  "#ffc4a0",
  "#b2e4cd",
  "#b5cfff",
  "#d5c0ff",
  "#ffd978",
  "#f8aec2",
];
/** 바다의 깊은 빛과 얕은 빛 */
export const SEA_DEEP = "#2a4fa0",
  SEA_SHALLOW = "#4fb3c8";
/** 섬: 모래·나무 기둥·잎·파라솔 */
export const SAND = "#ffe2a6",
  TRUNK = "#a8724a",
  LEAF = "#3fae6a",
  PARASOL = "#ff6f61";
