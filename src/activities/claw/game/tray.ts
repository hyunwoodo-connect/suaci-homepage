/** 뽑은 인형 칸: 칸막이로 나눈 칸의 수 · 칸의 너비 · 줄 수(차면 뒷줄로) · 칸에 맞춘 인형의 반너비(m) */
export const TRAY = { cells: 7, wide: 0.352, rows: 3, half: 0.155 } as const;
/** 눕힌 폰의 진열장: 기계 옆에 선다. 칸의 수 · 너비 · 층 수 · 층의 높이 · 가운데 x · 맨 아래층의 바닥 · z(m) */
export const SHELF = {
  cells: 4,
  wide: 0.37,
  rows: 5,
  step: 0.5,
  x: 2.55,
  low: 0.36,
  z: 0.5,
} as const;
