// 이 게임의 색: 볕 드는 아침 베란다. 연한 하늘과 크림색 타일, 초록 화분 — 그 앞에 네 통이 제 색으로 선다

/** 하늘: 위와 지평선 */
export const SKY_TOP = "#9fd4f2",
  SKY_LOW = "#eaf6f3";
/** 바닥 타일 두 색과 줄눈 */
export const TILE_LIGHT = "#f7ead0",
  TILE_MINT = "#bfe3cd",
  TILE_GROUT = "#dccfb2";
/** 난간 벽·쇠 난간·건조대 */
export const WALL = 0xfffaf0,
  RAIL = 0xf4f7f6,
  POLE = 0xdfe6ea;
/** 화분과 잎 */
export const POT = 0xe48a5a,
  LEAF = 0x3fae6b,
  LEAF_DARK = 0x2c8f57;
/** 멀리 보이는 아파트와 구름 */
export const TOWER = 0xd6e6ef,
  CLOUD = 0xffffff;

/** 통의 색: 페트(파랑) · 캔(노랑) · 종이(골판지) · 일반쓰레기(분홍 봉투) */
export const BIN_COLORS = {
  left: 0x2f7dff,
  right: 0xffc21f,
  up: 0xd08a45,
  down: 0xff7fa8,
} as const;

/** 물건의 색 */
export const PET_BODY = 0x6cb8f5,
  PET_CAP = 0x2f7dff,
  LABEL = 0xff5a4e,
  CAN_BODY = 0xffc21f,
  CAN_TOP = 0xe9edf0,
  CAN_BAND = 0xff8a1f,
  KRAFT = 0xd9a05b,
  KRAFT_DARK = 0xb97f3f,
  TAPE = 0xf6e7c4,
  PIZZA_BOX = 0xffc9d6,
  GREASE = 0xff7fa8,
  SAUCE = 0xff5a4e,
  CUP_BODY = 0xffb3c7,
  NOODLE = 0xffd45c;

/** 고양이: 치즈색 몸과 흰 주둥이 */
export const CAT_FUR = 0xf6a94a,
  CAT_STRIPE = 0xd9812b,
  CAT_SNOUT = 0xfff6e6,
  CAT_INK = 0x3a2a20;

/** 맞았을 때 튀는 색종이와, 틀렸을 때의 먼지 */
export const CONFETTI: readonly number[] = [0xffffff, 0xffe27a, 0x8fe0b0, 0xffb3c8, 0x8ec5ff];
/** 통이 뱉을 때 이는 먼지 */
export const DUST = 0xcfc8ba;
