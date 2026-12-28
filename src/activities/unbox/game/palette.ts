// 이 게임의 색: 퇴근하고 들어선 저녁의 현관. 살구색 벽에 민트 문, 따뜻한 나무 바닥 — 택배 상자의 누런색이 가운데서 도드라진다

/** 벽 · 벽 아래 띠 · 바닥 · 바닥의 짙은 줄 */
export const WALL = "#ffd9c2",
  WALL_TRIM = "#fff4e8",
  FLOOR = "#e9b98a",
  FLOOR_DARK = "#d9a273";
/** 현관문 · 문틀과 손잡이 · 문의 둥근 창 */
export const DOOR = "#7fd6c2",
  DOOR_TRIM = "#fff4e8",
  DOOR_GLASS = "#ffe58a";
/** 발판 · 깔개 · 깔개의 띠 */
export const MAT = "#ff8f7a",
  RUG = "#fff1d6",
  RUG_RING = "#9fd8ff";
/** 신발장 · 신발들 · 우산 */
export const SHELF = "#f6c48f",
  SHOE_A = "#ff6f91",
  SHOE_B = "#5b8def",
  UMBRELLA = "#ffcf3f";
/** 상자: 겉 · 그늘진 겉 · 속 · 운송장 */
export const CARDBOARD = "#e0a765",
  CARDBOARD_DARK = "#c98d4c",
  INSIDE = "#8a5a2b",
  LABEL = "#fffaf0";
/** 테이프 · 뜯긴 자리의 종이 결 · 칼이 지나간 틈 */
export const TAPE = "#fff3b0",
  TORN = "#f3d9a4",
  SLIT = "#5a3a1c";
/** 살살 구간의 빗금 둘 · 파손주의 딱지 · 고리 */
export const HATCH_RED = "#ff5a5f",
  HATCH_WHITE = "#ffffff",
  STICKER = "#ff5a5f",
  RING = "#7cf29a";
/** 칼: 몸 · 날 */
export const KNIFE = "#ffb400",
  BLADE = "#e8eef5";
/** 눈 · 눈의 반짝임 */
export const EYE = "#2b2b3a",
  GLINT = "#ffffff";
/** 고양이: 털 · 흰 데 · 귀 속과 코 */
export const CAT = "#ff9f43",
  CAT_WHITE = "#fff6e9",
  CAT_PINK = "#ff8fa3";
/** 물건들의 색(차례대로 돌려 쓴다) */
export const GOODS = ["#5b8def", "#ff6f91", "#7cd67a", "#ffcf3f", "#b28dff", "#ff8f4f"] as const;
/** 물건에 곁들이는 색: 흙 · 잎 · 흰 */
export const SOIL = "#8a5a2b",
  LEAF = "#4cc46a",
  CREAM = "#fffaf0";
