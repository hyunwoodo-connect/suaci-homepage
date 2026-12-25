import { BRAND_COLORS } from "@/constants/site";

// 게임마다 세계의 색은 달라도, 그 위에 얹는 글자·단추·판은 사이트의 두 색이고 움직임 줄이기를 지킨다

/** 글자·테두리의 짙은 초록 */
export const INK = BRAND_COLORS.ink;
/** 판·단추 바탕의 라임 */
export const LIME = BRAND_COLORS.paper;

/** 움직임 줄이기를 켠 기기인가 — 화면 흔들림·번쩍임을 뺀다 */
export const REDUCED_MOTION =
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
