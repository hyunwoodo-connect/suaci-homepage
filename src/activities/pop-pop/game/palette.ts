// 이 게임의 색: 볕 드는 겨자색 마루, 짙은 청록 러그, 골판지 상자. 뽁뽁이는 판마다 색이 바뀐다

/** 마루와 널 사이의 금 */
export const FLOOR = "#eba92c",
  FLOOR_LINE = "#d08f18";
/** 러그와 그 테두리 */
export const RUG = "#0e6f74",
  RUG_EDGE = "#fff1d6";
/** 상자: 골판지·안쪽·테이프·송장 */
export const CARDBOARD = "#c98f57",
  CARDBOARD_DARK = "#9c6736",
  TAPE = "#ff5a3c",
  LABEL = "#fffaf0";
/** 고양이: 털·얼룩 둘·코 */
export const FUR = "#fffaf2",
  PATCH_ORANGE = "#f08a2c",
  PATCH_DARK = "#3a2f33",
  NOSE = "#ff8fa0";
/** 판마다의 색상(0..1) — 러그의 청록과 겹치지 않는 밝은 것들 */
export const SHEET_HUES: readonly number[] = [0.56, 0.93, 0.14, 0.74, 0.03, 0.36, 0.62, 0.88, 0.1];
/** 깼을 때 날리는 색종이 */
export const CONFETTI: readonly string[] = ["#ff5a3c", "#ffd23c", "#ffffff", "#ff8fc0", "#6fd8ff"];
