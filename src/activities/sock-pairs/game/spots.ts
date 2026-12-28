import { CELLS } from "./round";

// 양말이 놓이는 자리(러그 위, m). 판정의 자리 번호를 방 안의 점으로 옮긴다.
// 반듯한 줄이 아니라 바구니에서 쏟아 놓은 듯 엇갈리고 비뚤게 둔다 — 그래도 서로 겹치지 않게 간격은 지킨다.
// 번호가 작을수록 화면 아래(엄지)에 가깝다. 눕힌 폰에서는 같은 더미가 내 옆(화면 오른쪽)으로 옮겨 간다 — 위아래가 좁아 내 앞에 둘 수 없다

/** 양말 한 장의 자리와 놓인 각(라디안, 위에서 본 돌림) */
export interface Spot {
  x: number;
  z: number;
  turn: number;
}

/** 한 줄의 칸 수 */
const COLUMNS = 4;
/** 더미의 가운데(x)·맨 앞줄(z)·칸 사이(가로·세로): 세운 화면은 앞뒤로 길게, 눕힌 화면은 내 옆에 */
const TALL = { x: 0, frontZ: 2.5, stepX: 0.54, stepZ: 0.7 },
  WIDE = { x: 1.6, frontZ: 1.22, stepX: 0.56, stepZ: 0.56 };
/** 칸 안에서 비뚤어지는 폭(m)과 돌아가는 폭(라디안) */
const JITTER = 0.07,
  TILT = 0.5;

/** 그 자리 번호의 자리. isWide: 눕힌 화면 */
export function spotOf(cell: number, isWide: boolean): Spot {
  const pile = isWide ? WIDE : TALL,
    rows = cell / COLUMNS,
    row = Math.floor(rows),
    column = cell % COLUMNS,
    // 마지막 줄은 칸이 모자라다 — 남은 만큼만 가운데로 모은다
    left = CELLS - row * COLUMNS,
    inRow = Math.min(COLUMNS, left),
    middle = (inRow - 1) / 2,
    // 줄마다 조금씩 엇갈린다
    stagger = row % 2 === 0 ? 0.06 : -0.06,
    x = pile.x + (column - middle) * pile.stepX + stagger + wobble(cell, 1) * JITTER,
    z = pile.frontZ - row * pile.stepZ + wobble(cell, 2) * JITTER;
  return { x, z, turn: wobble(cell, 3) * TILT };
}

/* ─── 내부 ─────────────────────────── */

// 자리마다 늘 같은 -1..1 의 값(판마다 자리가 달라 보이지 않게 씨앗은 번호뿐이다)
function wobble(cell: number, salt: number): number {
  const seed = cell * 12.9898 + salt * 78.233,
    wave = Math.sin(seed) * 43758.5453;
  return (wave - Math.floor(wave)) * 2 - 1;
}
