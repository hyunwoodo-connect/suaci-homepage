import { BRAND_COLORS } from "@/constants/site";

// 이 게임의 색. 사무실은 색을 뺀 회색이고, 색이 있는 것은 내 아바타와 사이트의 두 색(라임·짙은 초록)뿐이다

/** 글자·테두리·보는 자리의 짙은 초록 */
export const INK = BRAND_COLORS.ink;
/** 지나온 자리·엘리베이터 안·도장의 라임 */
export const LIME = BRAND_COLORS.paper;
/** 벽·바닥·문·창의 회색 */
export const WALL = "#eceeec",
  FLOOR = "#d3d6d4",
  FLOOR_LINE = "#c6cac7",
  TRIM = "#b9bebb",
  DOOR = "#f7f8f7",
  GLASS = "#a9b1ae",
  SHADE = "#7d8481";
/** 화면 밖(복도 바깥)의 배경 */
export const BACKDROP = "#dfe2e0";

/** 움직임 줄이기를 켠 기기인가 — 화면 흔들림·번쩍임을 빼고, 문과 도장은 바로 바뀐다 */
export const REDUCED_MOTION =
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
