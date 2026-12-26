import type { NoteKind } from "./board";

// 이 게임의 색: 야근하는 밤의 군청색 벽. 벽은 차갑고 깊게, 포스트잇과 공만 따뜻하고 밝게 — 눈이 갈 곳이 그 둘뿐이다

/** 벽: 포스트잇이 붙는 밝은 가운데와 어두운 가장자리, 틀 밖의 벽, 아래쪽 판자, 포스트잇이 있던 자리의 덜 바랜 자국 */
export const WALL = "#3a4ff0",
  WALL_EDGE = "#2433c4",
  WALL_OUTSIDE = "#1d2aa6",
  DADO = "#2230b4",
  DADO_GROOVE = "#1a2596",
  WALL_GHOST = "#4a60ff";
/** 공이 튀는 틀(기둥·천장)과 걸레받이 */
export const TRIM = "#fff3df",
  TRIM_SHADE = "#d9cdbf";
/** 바닥과 깔개 */
export const FLOOR = "#18207c",
  RUG = "#ff7a59",
  RUG_LINE = "#ffd9c4";
/** 방 밖(넓은 화면의 양옆) */
export const BACKDROP = "#1c2890";
/** 쿠션과 그 누빔 단추 */
export const CUSHION = "#ff6a45",
  CUSHION_BUTTON = "#fff3df";
/** 공: 흰 바탕에 띠 */
export const BALL = "#ffffff",
  BALL_STRIPE = "#ff4b2e";
/** 포스트잇의 낙서 */
export const DOODLE = "#2a2350";
/** 포스트잇의 종이색. 보통 것은 노랑 셋 가운데 하나를 쓴다 */
export const PLAIN_PAPERS: readonly string[] = ["#ffdf3d", "#ffcb2b", "#fff06a"];
/** 종류마다의 종이색: 급한 일은 겹쳐 붙은 두 장(위·아래) */
export const PAPER: Readonly<Record<Exclude<NoteKind, "plain">, string>> = {
  urgent: "#ff4f86",
  multi: "#7fe6ff",
  wide: "#8dfab4",
  burst: "#ff9330",
};
/** 급한 일의 아랫장 */
export const URGENT_UNDER = "#ff86ab";
/** 방 안의 소품: 시계·선반·화분·책 */
export const PROP_LIGHT = "#fff3df",
  PROP_DARK = "#141b6a",
  PROP_WARM = "#ff7a59",
  PROP_LEAF = "#3fd6a0",
  PROP_YELLOW = "#ffd43a";
