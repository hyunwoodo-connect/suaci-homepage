// 이 게임의 색: 퇴근한 밤의 옥상. 남보라 하늘에 노란 별이 가장 먼저 보이고, 돗자리와 사람만 따뜻한 색이다

/** 밤하늘: 꼭대기·가운데·도시 불빛이 번진 지평선 */
export const SKY_TOP = "#141a52",
  SKY_MID = "#2a3288",
  SKY_LOW = "#6a5fc0";
/** 옥상 바닥(초록 방수 칠)·난간·난간 덮개 */
export const FLOOR = "#2f9c84",
  WALL = "#4a55a8",
  WALL_CAP = "#f4e6d2";
/** 건너편 건물과 켜진 창 */
export const CITY = "#232a70",
  CITY_FAR = "#39409a",
  WINDOW = "#ffd27a";
/** 달과 달의 얼굴 */
export const MOON = "#fff1b8",
  MOON_SHADE = "#f3d98a";
/** 돗자리의 두 색, 베개 */
export const MAT = "#ff8fa3",
  MAT_STRIPE = "#fff3e0",
  CUSHION = "#ffd23a";
/** 초롱과 그 불빛, 귤 */
export const LAMP = "#f4e6d2",
  LAMP_GLOW = "#ffc76a",
  TANGERINE = "#ff9a2e",
  LEAF = "#2e9d6c",
  BOWL = "#7fd2ff";
/** 별: 아직 안 이은 별 · 숨 쉬는(이을) 별 · 이은 별 · 선 · 손끝에서 늘어나는 선 */
export const STAR_IDLE = "#cfd6ff",
  STAR_NEXT = "#fff6a8",
  STAR_LIT = "#ffd23a",
  LINE = "#ffe98a",
  RUBBER = "#ffffff";
/** 눈·볼 */
export const EYE = "#2c3050",
  BLUSH = "#ff8fa3";
/** 비행기 불빛과 몸, 구름, 별똥별 */
export const PLANE_LIGHT = "#ff4d5e",
  PLANE_BODY = "#e8eefc",
  CLOUD = "#eef1ff",
  CLOUD_SHADE = "#c3c9f5",
  COMET = "#9ff3ff";
/** 고양이(치즈): 몸·줄무늬·배 */
export const CAT = "#ffb347",
  CAT_STRIPE = "#f08a24",
  CAT_BELLY = "#fff3e0";
/** 하늘에 뜨는 장난감들의 색 */
export const TOY = {
  lilac: "#b9a4ff",
  cream: "#fff3e0",
  fried: "#f2a23a",
  bone: "#fff7e6",
  roof: "#ff6b6b",
  door: "#39cdb6",
  bowlRed: "#ff5c5c",
  noodle: "#ffe066",
  stick: "#c98a4b",
  fish: "#f0a64a",
  box: "#e0a96d",
  tape: "#7fd2ff",
  gold: "#ffd23a",
  jewel: "#ff5c8a",
  beer: "#ffb52e",
  foam: "#ffffff",
  glass: "#bfe9ff",
} as const;
/** 별을 이을 때 튀는 가루 */
export const SPARK: readonly string[] = ["#ffffff", "#ffd23a", "#fff6a8", "#9ff3ff", "#ff8fa3"];
