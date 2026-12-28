import type { Line, Point } from "./path";
import { lineOf } from "./path";
import { seeded } from "./seeded";

// 상자 열 개의 테이프. 모양은 정해져 있고(길이·꺾임·굵기가 판마다 같다) 판마다 뒤집히고 돌려질 뿐이다 —
// 두 번째 판은 다르게 보이지만 운으로 기록이 갈리지 않는다. 뒤로 갈수록 꺾이고 길어지고, 여섯째부터는 테이프가 얇다

/** 테이프가 놓이는 칸의 한 변(상자 칸의 단위). 상자는 이보다 둘레 MARGIN 만큼 크다 */
export const FIELD = 240;
/** 상자 가장자리에서 테이프 칸까지 */
export const MARGIN = 30;

/** 상자 하나의 테이프 */
export interface Tape {
  line: Line;
  /** 선에서 이만큼까지는 벗어나도 된다 — 보이는 테이프 굵기의 절반 */
  reach: number;
  /** 배우는 상자: 벗어나도 칼이 테이프 위로 끌려올 뿐 처음부터 다시 긋지 않는다 */
  isGuided: boolean;
}

interface Pattern {
  /** 꺾이는 점들: "x,y x,y …"(테이프 칸의 자리) */
  corners: string;
  reach: number;
  isGuided: boolean;
}

const WIDE = 24,
  THIN = 17,
  WOUND = 15;

const PATTERNS: readonly Pattern[] = [
  // 배우는 둘: 한 번에 쭉
  { corners: "0,120 240,120", reach: 30, isGuided: true },
  { corners: "0,40 240,200", reach: 26, isGuided: true },
  // 꺾인다: ㄱ · 계단 · ㄷ
  { corners: "0,60 180,60 180,240", reach: WIDE, isGuided: false },
  { corners: "0,40 120,40 120,140 240,140 240,220", reach: WIDE, isGuided: false },
  { corners: "220,30 20,30 20,210 220,210", reach: 22, isGuided: false },
  // 얇은 테이프: Z · ㄹ · 지그재그
  { corners: "0,40 240,40 0,200 240,200", reach: THIN, isGuided: false },
  { corners: "0,50 240,50 240,130 0,130 0,210 240,210", reach: THIN, isGuided: false },
  { corners: "0,30 48,210 96,30 144,210 192,30 240,210", reach: THIN, isGuided: false },
  // 칭칭 감았다: 달팽이 · 여섯 줄
  {
    corners: "0,0 240,0 240,240 0,240 0,60 180,60 180,180 60,180 60,120 120,120",
    reach: WOUND,
    isGuided: false,
  },
  {
    corners: "0,0 240,0 240,48 0,48 0,96 240,96 240,144 0,144 0,192 240,192 240,240 0,240",
    reach: WOUND,
    isGuided: false,
  },
];

/** 깨려면 뜯어야 하는 상자의 수 */
export const GOAL = PATTERNS.length;
/** 테이프가 얇아지는 상자 · 칭칭 감긴 상자 · 마지막 상자(0부터 센 차례) — 판이 바뀌는 자리 */
export const THIN_FROM = 5,
  WOUND_FROM = 8,
  LAST = GOAL - 1;
/** 목표 없이 계속 뜯을 때 되풀이하는 모양의 처음(배우는 상자는 다시 나오지 않는다) */
const LOOP_FROM = 2;

/** index 번째(0부터) 상자의 테이프. 같은 씨앗이면 늘 같은 모양이다. 열 개를 넘으면 뒤의 모양이 되풀이된다 */
export function layTape(index: number, seed: number): Tape {
  const loop = GOAL - LOOP_FROM,
    past = (index - LOOP_FROM) % loop,
    which = index < GOAL ? index : LOOP_FROM + past,
    { corners, reach, isGuided } = PATTERNS[which],
    // 첫 상자는 늘 같은 자리 — 시작 화면의 손짓 시연과 처음 긋는 손이 같은 것을 본다
    salt = index === 0 ? null : seed * 31 + index * 7919,
    points = corners.split(" ").map(toPoint),
    placed = salt === null ? points : turned(points, salt);
  return { line: lineOf(placed), reach, isGuided };
}

function toPoint(pair: string): Point {
  const [x, y] = pair.split(",").map(Number);
  return { x, y };
}

// 좌우·위아래로 뒤집고, 가로세로를 바꾸고, 긋는 쪽을 뒤집는다(열여섯 가지) — 길이와 꺾는 각은 그대로다
function turned(points: readonly Point[], salt: number): Point[] {
  const random = seeded(salt),
    isFlippedX = random() < 0.5,
    isFlippedY = random() < 0.5,
    isSwapped = random() < 0.5,
    isBackward = random() < 0.5;
  const placed = points.map(({ x, y }) => {
    const fx = isFlippedX ? FIELD - x : x,
      fy = isFlippedY ? FIELD - y : y;
    return isSwapped ? { x: fy, y: fx } : { x: fx, y: fy };
  });
  return isBackward ? placed.reverse() : placed;
}
