import type { Look } from "./knots";

// 이 게임의 색: 밤의 책상. 스탠드 불빛이 닿는 둥근 자리만 따뜻하고 둘레는 짙은 남색이다

/** 화면 밖의 어둠 · 벽 · 창밖의 밤 */
export const NIGHT = "#0d1230",
  WALL = "#1b2350",
  SKY = "#27336f";
/** 책상의 나무 · 구슬이 놓이는 깔개 · 깔개의 박음질 */
export const WOOD = "#a9683c",
  MAT = "#27356e",
  STITCH = "#5e70c4";
/** 스탠드의 몸과 갓 · 불빛 */
export const LAMP = "#f2b84b",
  GLOW = "#ffd9a0";
/** 겹친 줄 · 겹친 자리의 불꽃 · 못 */
export const SNAG = "#ff4d3d",
  SPARK = "#ffe36b",
  PIN = "#8d96b8";
/** 옮길 자리를 알리는 고리 */
export const HINT = "#d2f074";

/** 줄의 종류마다: 줄의 색 · 굵기(m) · 구슬의 색들 */
export const LOOKS: Readonly<
  Record<Look, { cord: string; thick: number; beads: readonly string[] }>
> = {
  buds: { cord: "#f6f3ec", thick: 0.011, beads: ["#ffffff"] },
  cable: { cord: "#ff9a3d", thick: 0.014, beads: ["#fff3df"] },
  lights: { cord: "#3fcf86", thick: 0.01, beads: ["#ff5f6d", "#ffd23f", "#59c3ff", "#ff8fd0"] },
  yarn: { cord: "#ff8fb3", thick: 0.019, beads: ["#ffd0df", "#ffb3c9"] },
};
