import type { Line, Point } from "./path";
import { lineOf } from "./path";
import { seeded } from "./seeded";

// 상자 열 개의 테이프. 칸마다 모양이 두세 개 있고 판마다 하나를 뽑아 뒤집고 돌린다 —
// 두 번째 판은 다르게 보이지만, 한 칸의 모양들은 길이·꺾임 수·굵기가 같아 운으로 기록이 갈리지 않는다.
// 뒤로 갈수록 꺾이고 길어진다. 셋째에는 고양이가 테이프 위에 앉아 있고, 넷째부터 깨지는 것이 든 "살살" 구간(빗금)이 있고,
// 여섯째부터 테이프가 얇고, 마지막 상자에는 파손주의 스티커가 둘 붙어 있다

/** 테이프가 놓이는 칸의 한 변(상자 칸의 단위). 상자는 이보다 둘레 MARGIN 만큼 크다 */
export const FIELD = 240;
/** 상자 가장자리에서 테이프 칸까지 */
export const MARGIN = 30;
/** 파손주의 스티커가 막은 토막의 길이(테이프를 따라) · 그 바로 앞, 손을 떼면 건너뛰는 자리의 길이 */
export const STICKER = 56,
  LAND = 36;
/** 막힌 토막의 끝에서 이만큼은 딱지를 그리지 않는다 — 건너뛴 칼이 딱지에 가리지 않고 내려앉는다 */
export const STICKER_CLEAR = 14;

/** 테이프의 한 토막: 처음부터 잰 길이로 from..to */
export interface Span {
  from: number;
  to: number;
}

/** 상자 하나의 테이프 */
export interface Tape {
  line: Line;
  /** 선에서 이만큼까지는 벗어나도 된다 — 보이는 테이프 굵기의 절반 */
  reach: number;
  /** 배우는 상자: 벗어나도 칼이 테이프 위로 끌려올 뿐 처음부터 다시 긋지 않는다 */
  isGuided: boolean;
  /** 파손주의 스티커가 덮은 토막들(긋는 차례대로). 그 위는 긋지 못한다 — 바로 앞에서 손을 떼면 건너뛴다 */
  stickers: readonly Span[];
  /** "살살" 구간: 깨지는 것이 든 토막. 여기서는 칼이 빠르면 삐끗한다. 없으면 null */
  gentle: Span | null;
  /** 고양이가 앉은 자리(처음부터 잰 길이): 칼이 여기서 멈춘다 — 콕 건드리면 잠깐 뒤에 비킨다. 없으면 null */
  paw: number | null;
}

interface Shape {
  /** 꺾이는 점들: "x,y x,y …"(테이프 칸의 자리) */
  corners: string;
  /** 스티커들의 한가운데(처음부터 잰 길이) */
  stickersAt?: readonly number[];
  /** "살살" 구간(처음부터 잰 길이) */
  gentle?: Span;
  /** 긋는 쪽을 뒤집지 않는 모양 — 끝을 살살 긋게 해 둔 테이프는 뒤집으면 끝이 처음이 된다 */
  isOneWay?: boolean;
}

interface Pattern {
  /** 이 칸에 놓일 수 있는 모양들 — 길이와 꺾임 수가 서로 같다 */
  shapes: readonly Shape[];
  reach: number;
  isGuided: boolean;
  /** 고양이가 앉는 자리(처음부터 잰 길이) */
  catAt?: number;
}

const WIDE = 24,
  THIN = 17,
  TIGHT = 16;

const PATTERNS: readonly Pattern[] = [
  // 배우는 둘: 한 번에 쭉
  { shapes: [{ corners: "0,120 240,120" }], reach: 30, isGuided: true },
  { shapes: [{ corners: "0,40 240,200" }], reach: 26, isGuided: true },
  // 꺾인다: ㄱ · 계단 · ㄷ
  {
    shapes: [{ corners: "0,60 180,60 180,240" }, { corners: "0,120 240,120 240,240" }],
    reach: WIDE,
    isGuided: false,
    catAt: 216,
  },
  // 빗금이 처음 나온다: 계단의 가운데 한 줄
  {
    shapes: [
      { corners: "0,40 120,40 120,140 240,140 240,220", gentle: { from: 110, to: 330 } },
      { corners: "20,40 140,40 140,140 20,140 20,220", gentle: { from: 110, to: 330 } },
    ],
    reach: WIDE,
    isGuided: false,
  },
  {
    shapes: [
      { corners: "0,0 120,0 120,240 240,240", gentle: { from: 120, to: 420 } },
      { corners: "180,0 60,0 60,240 180,240", gentle: { from: 120, to: 420 } },
    ],
    reach: 22,
    isGuided: false,
  },
  // 얇은 테이프: Z · ㄹ · 성벽 — 뒤로 갈수록 길고 "살살" 구간도 길다
  {
    shapes: [
      { corners: "0,50 200,50 40,190 240,190", gentle: { from: 120, to: 600 } },
      { corners: "0,50 240,50 80,190 240,190", gentle: { from: 60, to: 540 } },
    ],
    reach: THIN,
    isGuided: false,
  },
  {
    shapes: [
      { corners: "0,40 240,40 240,100 40,100 40,160 240,160", gentle: { from: 180, to: 740 } },
      { corners: "0,0 240,0 240,200 40,200 40,140 100,140", gentle: { from: 180, to: 740 } },
    ],
    reach: THIN,
    isGuided: false,
  },
  {
    shapes: [
      {
        corners: "0,220 0,40 80,40 80,220 160,220 160,40 240,40 240,120",
        gentle: { from: 120, to: 840 },
      },
      {
        corners: "20,0 220,0 220,80 40,80 40,160 220,160 220,240 160,240",
        gentle: { from: 120, to: 840 },
      },
    ],
    reach: THIN,
    isGuided: false,
  },
  // 깨지는 것이 들었다: 번개 꼴 둘 — 가장 긴 한 줄이 "살살" 구간이다
  {
    shapes: [
      {
        corners: "60,200 60,240 240,240 240,150 120,150 240,60 240,0 0,0",
        gentle: { from: 640, to: 880 },
      },
      {
        corners: "60,0 240,0 240,90 120,180 240,180 240,240 0,240 0,200",
        gentle: { from: 600, to: 840 },
      },
    ],
    reach: THIN,
    isGuided: false,
  },
  // 마지막: 파손주의 스티커가 둘, 둘째 스티커 너머는 끝까지 "살살" 구간 — 가장 얇은 테이프의 마지막이 가장 아슬하다
  {
    shapes: [
      {
        corners: "0,30 240,30 240,110 0,110 0,190 240,190 240,240",
        stickersAt: [120, 440],
        gentle: { from: 468, to: 930 },
        isOneWay: true,
      },
      {
        corners: "0,0 240,0 240,100 40,100 40,230 220,230 220,150",
        stickersAt: [120, 440],
        gentle: { from: 468, to: 930 },
        isOneWay: true,
      },
    ],
    reach: TIGHT,
    isGuided: false,
  },
];

/** 깨려면 뜯어야 하는 상자의 수 */
export const GOAL = PATTERNS.length;
/** 테이프가 얇아지는 상자 · "살살" 구간이 처음 나오는 상자 · 마지막 상자(0부터 센 차례) — 판이 바뀌는 자리 */
export const THIN_FROM = 5,
  FRAGILE_FROM = 3,
  LAST = GOAL - 1;
/** 고양이가 테이프 위에 앉아 있는 상자(0부터 센 차례) */
export const CAT_BOX = 2;
/** 목표 없이 계속 뜯을 때 되풀이하는 모양의 처음(배우는 상자는 다시 나오지 않는다) */
const LOOP_FROM = 2;

/** index 번째(0부터) 상자에 놓일 수 있는 모양의 수 */
export function shapeCount(index: number): number {
  return patternAt(index).shapes.length;
}

/** index 번째(0부터) 상자의 테이프. 같은 씨앗이면 늘 같은 모양이다. 열 개를 넘으면 뒤의 모양이 되풀이된다 */
export function layTape(index: number, seed: number): Tape {
  const { shapes, reach, isGuided, catAt } = patternAt(index),
    // 첫 상자는 늘 같은 자리 — 시작 화면의 손짓 시연과 처음 긋는 손이 같은 것을 본다
    salt = seed * 31 + index * 7919,
    random = index === 0 ? null : seeded(salt),
    roll = random ? random() : 0,
    nth = roll * shapes.length,
    pick = Math.floor(nth),
    shape = shapes[pick],
    points = shape.corners.split(" ").map(toPoint),
    rolled = random ? turnOf(random) : STRAIGHT,
    flip = shape.isOneWay ? { ...rolled, isBackward: false } : rolled,
    placed = turned(points, flip),
    line = lineOf(placed),
    facing = (span: Span) => (flip.isBackward ? mirrored(span, line.total) : span),
    stickers = (shape.stickersAt ?? []).map(stickerOn).map(facing),
    gentle = shape.gentle ? facing(shape.gentle) : null;
  return { line, reach, isGuided, stickers, gentle, paw: catAt ?? null };
}

/** 같은 테이프를 반대쪽 끝에서 긋게 뒤집는다 — 배우는 상자는 어느 끝에서 그어도 뜯긴다 */
export function reversed(tape: Tape): Tape {
  const { total } = tape.line,
    points = [...tape.line.points].reverse(),
    line = lineOf(points),
    back = (span: Span) => mirrored(span, total),
    stickers = tape.stickers.map(back).reverse(),
    gentle = tape.gentle ? back(tape.gentle) : null,
    paw = tape.paw === null ? null : total - tape.paw;
  return { ...tape, line, stickers, gentle, paw };
}

function patternAt(index: number): Pattern {
  const loop = GOAL - LOOP_FROM,
    past = (index - LOOP_FROM) % loop,
    which = index < GOAL ? index : LOOP_FROM + past;
  return PATTERNS[which];
}

function toPoint(pair: string): Point {
  const [x, y] = pair.split(",").map(Number);
  return { x, y };
}

interface Flip {
  isFlippedX: boolean;
  isFlippedY: boolean;
  isSwapped: boolean;
  isBackward: boolean;
}

const STRAIGHT: Flip = {
  isFlippedX: false,
  isFlippedY: false,
  isSwapped: false,
  isBackward: false,
};

// 좌우·위아래로 뒤집고, 가로세로를 바꾸고, 긋는 쪽을 뒤집는다(열여섯 가지) — 길이와 꺾는 각은 그대로다
function turnOf(random: () => number): Flip {
  const isFlippedX = random() < 0.5,
    isFlippedY = random() < 0.5,
    isSwapped = random() < 0.5,
    isBackward = random() < 0.5;
  return { isFlippedX, isFlippedY, isSwapped, isBackward };
}

function turned(points: readonly Point[], flip: Flip): Point[] {
  const placed = points.map(({ x, y }) => {
    const fx = flip.isFlippedX ? FIELD - x : x,
      fy = flip.isFlippedY ? FIELD - y : y;
    return flip.isSwapped ? { x: fy, y: fx } : { x: fx, y: fy };
  });
  return flip.isBackward ? placed.reverse() : placed;
}

// 스티커가 덮은 토막(한가운데가 at)
function stickerOn(at: number): Span {
  const half = STICKER / 2;
  return { from: at - half, to: at + half };
}

// 긋는 쪽을 뒤집은 판에서는 끝에서부터 잰 자리가 된다
function mirrored(span: Span, total: number): Span {
  return { from: total - span.to, to: total - span.from };
}
