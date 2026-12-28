// 차 좀 뺄게요의 숫자들. 판정(round)과 그리기가 같이 읽는다 — 길이는 m, 빠르기는 m/초, 시간은 ms

/** 차의 종류: 경차 · 승용차 · 버스 */
export type Kind = "mini" | "sedan" | "bus";

/** 차 한 종류: 무게(클수록 같은 힘에 덜 간다) · 길이 · 빈 칸까지의 거리 범위 */
export interface Make {
  mass: number;
  long: number;
  near: number;
  far: number;
}

/** 차의 종류마다의 무게·길이·거리 */
export const MAKES: Readonly<Record<Kind, Make>> = {
  mini: { mass: 1, long: 2.1, near: 5, far: 8.5 },
  sedan: { mass: 1.4, long: 2.5, near: 4.2, far: 6.5 },
  bus: { mass: 3, long: 4.2, near: 3.2, far: 4.4 },
};

/** 그날의 바닥: 마찰(m/초²) · 오르막이 당기는 힘(m/초², 0 이면 평지) · 빈 칸 끝에 바퀴 턱이 있나 */
export interface Ground {
  grip: number;
  slope: number;
  hasStops: boolean;
}

/** 하루: 화면에 적는 이름 · 한 글자 · 그날 치울 차들 · 바닥 · 사이드가 풀려 굴러오는 차의 수 · 처음 보는 사람에게 건네는 한 줄 */
export interface Day {
  name: string;
  mark: string;
  cars: readonly Kind[];
  ground: Ground;
  runaways: number;
  says: string;
}

const FLAT: Ground = { grip: 6, slope: 0, hasStops: false };

/**
 * 월요일부터 금요일까지의 퇴근길 — 날마다 새 일이 하나씩 는다.
 * 월요일은 배우는 날이라 빈 칸 끝에 바퀴 턱이 있다(세게 밀어도 턱에 걸려 선다 — 실패가 없다)
 */
export const DAYS: readonly Day[] = [
  { name: "월요일", mark: "월", cars: ["mini", "mini"], ground: { ...FLAT, hasStops: true }, runaways: 0, says: "빈 칸까지 쓱 밀어요" }, // prettier-ignore
  { name: "화요일", mark: "화", cars: ["sedan", "bus", "mini"], ground: FLAT, runaways: 0, says: "버스는 으쌰으쌰 여러 번" }, // prettier-ignore
  { name: "수요일", mark: "수", cars: ["mini", "sedan", "mini"], ground: { ...FLAT, slope: 2 }, runaways: 0, says: "오르막! 빈 칸에서 톡 눌러 괴어요" }, // prettier-ignore
  { name: "목요일", mark: "목", cars: ["sedan", "mini", "bus"], ground: { ...FLAT, grip: 3.4 }, runaways: 0, says: "빗길이라 더 미끄러져요" }, // prettier-ignore
  { name: "금요일", mark: "금", cars: ["sedan", "mini", "sedan"], ground: FLAT, runaways: 2, says: "굴러오는 차는 마주 밀어요" }, // prettier-ignore
];

/** 있는 힘껏 한 번 밀면 무게 1 인 차가 얻는 빠르기 */
export const KICK = 11;
/** 이보다 느리게 밀리면 꿈쩍도 안 한다(살살 쓸기만 해서는 무거운 차가 안 움직인다) */
export const BUDGE = 1.6;
/** 가장 약한 손짓의 세기(0..1) */
export const POWER_MIN = 0.03;

/** 빈 칸의 가운데에서 이만큼 안에 차의 가운데가 서면 주차다(바닥의 칸은 차 길이에 이만큼씩 더 길다 — 차가 칸 안에 다 들어가면 주차) */
export const BAY_HALF = 1;
/** 월요일의 바퀴 턱: 빈 칸 가운데에서 이만큼 지난 곳 */
export const STOP_AT = 0.3;
/** 뒤차(나 차단기)에 이보다 빠르게 닿으면 쿵이다. 느리면 살짝 닿고 선다 */
export const BUMP_SPEED = 1.1;
/** 쿵 하면 이 빠르기로 도로 튕겨 나온다 */
export const BOUNCE = 5;
/** 튕겨 나온 차는 붙어 있던 아바타를 이만큼까지 밀고 나온다(빈 칸의 앞쪽 끝을 지나서) */
export const BOUNCE_BACK = 2.2;
/** 내리막을 도로 굴러올 때의 빠르기의 끝 */
export const BACK_SPEED = 3.2;
/** 이보다 느릴 때 톡 누르면 고깔이 바퀴를 괸다. 빠를 때 누르면 고깔이 튕겨 나간다 */
export const CHOCK_SPEED = 2.6;
/** 사이드 풀린 차가 굴러오는 빠르기 · 구르기 전에 들썩이는 시간 · 붙잡는 데 드는 세기 */
export const RUNAWAY_SPEED = 3.6,
  RUNAWAY_WARN_MS = 700,
  CATCH_POWER = 0.4;

/** 아바타: 차 꽁무니에서 이만큼 뒤에 선다 · 이만큼 안이면 손이 닿는다 · 굴러오는 차를 받는 팔 길이 · 따라가는 빠르기 · 이보다 느린 차는 붙어서 따라간다 */
export const STAND_OFF = 0.55,
  ARM = 0.85,
  CATCH_ARM = 1.7,
  JOG = 7,
  KEEP_UP = 3.6;

/** 한 번 밀면 이만큼 손이 묶인다 · 꿈쩍 안 했을 때 · 헛손질 · 고깔이 튕겨 나갔을 때 */
export const HEAVE_MS = 400,
  STUCK_MS = 450,
  WHIFF_MS = 600,
  CHOCK_MISS_MS = 700;
/** 쿵 하면 놀라 엉덩방아를 찧는다 — 일어날 때까지 손이 묶인다 */
export const FLOP_MS = 1300;
/** 쿵이 쌓일수록 더 오래 주저앉는다(한 번에 이만큼씩, 이 끝까지) — 보지 않고 미는 손이 운으로 깨지 못하게 */
export const FLOP_MORE_MS = 220,
  FLOP_MAX_MS = 2600;
/**
 * 쿵이 이만큼 쌓이면 전화가 온다("차 좀 빼 주세요") — 받는 동안 손이 묶인다. 시계는 계속 간다.
 * 전화는 받을 때마다 길어진다: 보지 않고 마구 미는 손은 쿵과 전화로 시간을 다 쓴다
 */
export const BUMPS_TO_CALL = 3;
/** 전화 한 통의 길이 · 받을 때마다 늘어나는 만큼 · 그 끝 */
export const CALL_MS = 2400,
  CALL_MORE_MS = 1200,
  CALL_MAX_MS = 8000;

/** 주차한 차가 옆 칸으로 비켜 들어가는 시간 · 내 차를 타고 차단기를 나가는 시간 · 마지막 날 주말 장면까지 */
export const SCOOT_MS = 550,
  LEAVE_MS = 2300,
  FINALE_MS = 2600;
/** 차와 차 사이(앞차의 빈 칸 끝에서 다음 차의 꽁무니까지) · 첫 차 꽁무니의 자리 */
export const CAR_GAP = 0.25,
  FIRST_REAR = 1.1;
