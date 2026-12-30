import { say } from "@/lib/game-words";

// 차 좀 뺄게요의 숫자들. 판정(round)과 그리기가 같이 읽는다 — 길이는 m, 빠르기는 m/초, 시간은 ms

/** 차의 종류: 경차 · 승용차 · 버스 */
export type Kind = "mini" | "sedan" | "bus";

/** 차 한 종류: 무게(클수록 손가락을 덜 따라온다) · 길이 · 빈 칸까지의 거리 범위 */
export interface Make {
  mass: number;
  long: number;
  near: number;
  far: number;
}

/** 차의 종류마다의 무게·길이·거리 */
export const MAKES: Readonly<Record<Kind, Make>> = {
  mini: { mass: 1, long: 2.1, near: 1.8, far: 2.7 },
  sedan: { mass: 1.4, long: 2.5, near: 1.8, far: 2.5 },
  bus: { mass: 2.4, long: 3, near: 1.6, far: 2.1 },
};

/** 그날의 바닥: 마찰(m/초²) · 오르막이 당기는 힘(m/초², 0 이면 평지) */
export interface Ground {
  grip: number;
  slope: number;
}

/** 빈 칸 끝의 바퀴 턱: 높은 턱(세게 밀어도 걸려 선다) · 낮은 턱(살살 닿아야 걸린다) · 없음 */
export type Stop = "tall" | "low" | "none";

/**
 * 하루: 화면에 적는 이름 · 한 글자 · 그날 나올 수 있는 차들(pool 에서 count 대를 뽑는다, must 는 꼭 낀다) ·
 * 바닥 · 차례마다의 바퀴 턱 · 사이드가 풀려 굴러오는 차의 수 · 건네는 한 줄 · "여기까지" 표시의 진하기(0 이면 없다) ·
 * 빈 칸의 너그러움(칸의 가운데에서 이만큼 안에 차의 가운데가 서면 주차다 — 날이 갈수록 좁아진다)
 */
export interface Day {
  mark: string;
  pool: readonly Kind[];
  must: readonly Kind[];
  count: number;
  ground: Ground;
  stops: readonly Stop[];
  runaways: number;
  says: string;
  hint: number;
  bay: number;
}

const FLAT: Ground = { grip: 6, slope: 0 },
  HILL: Ground = { grip: 6, slope: 2 },
  WET: Ground = { grip: 3.4, slope: 0 };

/**
 * 월요일부터 금요일까지의 퇴근길 — 날마다 새 일이 하나씩 는다.
 * 월요일은 배우는 날이라 빈 칸 끝에 높은 바퀴 턱이 있다(세게 밀어도 걸려 선다 — 실패가 없다).
 * 화요일의 첫 차에는 낮아진 턱이 남아 "살살"을 한 번 보여 준다
 */
export const DAYS: readonly Day[] = [
  { mark: say({ ko: "월", en: "MON", ja: "月" }), pool: ["mini"], must: [], count: 2, ground: FLAT, stops: ["tall", "tall"], runaways: 0, says: say({ ko: "끌어서 P에 세워요", en: "Drag it onto P", ja: "ドラッグしてPに止める" }), hint: 1, bay: 0.8 }, // prettier-ignore
  { mark: say({ ko: "화", en: "TUE", ja: "火" }), pool: ["sedan", "mini"], must: ["bus"], count: 3, ground: FLAT, stops: ["low"], runaways: 0, says: say({ ko: "턱이 낮아요. 칸 앞에서 살살 놓기", en: "Low stop. Let go gently", ja: "車止めが低い。手前でそっと離す" }), hint: 1, bay: 0.7 }, // prettier-ignore
  { mark: say({ ko: "수", en: "WED", ja: "水" }), pool: ["mini", "sedan"], must: [], count: 3, ground: HILL, stops: [], runaways: 0, says: say({ ko: "오르막! 칸에서 손을 떼고 톡 눌러 고깔 괴기", en: "Uphill! Let go in the bay, then tap to wedge it", ja: "上り坂！枠で離して、タップで車止め" }), hint: 0.8, bay: 0.72 }, // prettier-ignore
  { mark: say({ ko: "목", en: "THU", ja: "木" }), pool: ["sedan", "mini"], must: ["bus"], count: 3, ground: WET, stops: [], runaways: 0, says: say({ ko: "빗길! 놓으면 더 미끄러져요", en: "Wet road! Cars slide further", ja: "雨の道！離すともっと滑る" }), hint: 0.8, bay: 0.72 }, // prettier-ignore
  { mark: say({ ko: "금", en: "FRI", ja: "金" }), pool: ["sedan", "mini"], must: [], count: 3, ground: FLAT, stops: [], runaways: 2, says: say({ ko: "굴러오는 차는 마주 밀어요", en: "Push back rolling cars", ja: "転がる車は押し返す" }), hint: 0, bay: 0.7 }, // prettier-ignore
];

/** 바닥이 건네는 한 줄: 오르막과 빗길은 수·목 사이에서 자리를 바꾸니, 그날의 바닥을 보고 고른다 */
export function saysOf(day: Day, ground: Ground): string {
  if (ground.slope > 0)
    return say({
      ko: "오르막! 칸에서 손을 떼고 톡 눌러 고깔 괴기",
      en: "Uphill! Let go in the bay, then tap to wedge it",
      ja: "上り坂！枠で離して、タップで車止め",
    });
  if (ground.grip < FLAT.grip)
    return say({
      ko: "빗길! 놓으면 더 미끄러져요",
      en: "Wet road! Cars slide further",
      ja: "雨の道！離すともっと滑る",
    });
  return day.says;
}

/** 닷새 동안 치울 차의 수 */
export const CAR_COUNT = DAYS.reduce((sum, day) => sum + day.count, 0);

/** 가벼움: 손가락의 빠르기에 (1 / 무게^이만큼)을 곱한 만큼만 차가 따라온다 */
export const LIGHT_POWER = 0.8;
/** 아바타가 밀며 달리는 빠르기의 끝 · 도로 당기는 빠르기의 끝(m/초) */
export const PUSH_MOST = 6.5,
  PULL_MOST = 1.8;
/** 차가 손을 따라 빨라지는 정도(m/초², 무게의 제곱근으로 나눈다) */
export const PICKUP = 26;
/** 손가락의 빠르기를 고르게 읽는 시간(ms) — 한 번 튄 값으로 차가 튀지 않는다 */
export const HAND_SMOOTH_MS = 70;

/** 칸을 넘친 차가 뒤차에 닿는 곳: 칸 끝에서 이만큼 지난 자리. 쿵 한 차는 거기 선다(되밀어 넣는다) */
export const OVER = 0.55;
/** 바퀴 턱: 빈 칸 가운데에서 이만큼 지난 곳 · 낮은 턱은 이보다 빠르면 타고 넘는다 */
export const STOP_AT = 0.3,
  LOW_STOP_SPEED = 3.2;
/** 뒤차(나 차단기)에 이보다 빠르게 닿으면 쿵이다. 느리면 살짝 닿고 선다 */
export const BUMP_SPEED = 1.1;
/** 뒤차에 닿아 선 차를 이보다 세게 또 밀면 그것도 쿵이다 */
export const RAM_SPEED = 2.6;
/** 내리막을 도로 굴러올 때의 빠르기의 끝 */
export const BACK_SPEED = 3.2;
/** 이보다 느릴 때 톡 누르면 고깔이 바퀴를 괸다. 빠를 때 누르면 고깔이 튕겨 나간다 · 괸 고깔을 보여 주는 시간 */
export const CHOCK_SPEED = 2.2,
  CHOCK_SHOW_MS = 650;
/** 사이드 풀린 차가 굴러오는 빠르기 · 구르기 전에 들썩이는 시간 · 마주 밀어 세우는 데 드는 손의 빠르기(m/초) */
export const RUNAWAY_SPEED = 3.6,
  RUNAWAY_WARN_MS = 700,
  CATCH_SPEED = 1.5;
/** 금요일 마지막 차: 차단기가 이 시간에 걸쳐 내려온다 — 다 내려오면 경비실 전화를 받고 다시 열린다 */
export const GATE_MS = 9000;

/** 아바타: 차 꽁무니에서 이만큼 뒤에 선다 · 이만큼 안이면 손이 닿는다 · 굴러오는 차를 받는 팔 길이 · 따라가는 빠르기 · 이보다 느린 차는 붙어서 따라간다 */
export const STAND_OFF = 0.55,
  ARM = 0.85,
  CATCH_ARM = 1.7,
  JOG = 7,
  KEEP_UP = 3.6;

/** 고깔이 튕겨 나가면 이만큼 손이 묶인다 */
export const CHOCK_MISS_MS = 700;
/** 쿵 하면 놀라 뒤로 휘청한다 — 바로 설 때까지 손이 묶인다 */
export const FLOP_MS = 900;
/** 쿵이 쌓일수록 더 오래 주저앉는다(한 번에 이만큼씩, 이 끝까지) — 보지 않고 미는 손이 운으로 깨지 못하게 */
export const FLOP_MORE_MS = 100,
  FLOP_MAX_MS = 1600;
/**
 * 쿵이 이만큼 쌓이면 전화가 온다("차 좀 빼 주세요") — 받는 동안 손이 묶인다. 시계는 계속 간다.
 * 전화는 받을 때마다 길어진다: 보지 않고 마구 미는 손은 쿵과 전화로 시간을 다 쓴다
 */
export const BUMPS_TO_CALL = 5;
/** 전화 한 통의 길이 · 받을 때마다 늘어나는 만큼 · 그 끝 */
export const CALL_MS = 2000,
  CALL_MORE_MS = 1000,
  CALL_MAX_MS = 8000;

/** 주차한 차가 옆 칸으로 비켜 들어가는 시간 · 내 차를 타고 차단기를 나가는 시간 · 마지막 날 주말 장면까지 */
export const SCOOT_MS = 650,
  LEAVE_MS = 1900,
  FINALE_MS = 3500;
/** 차와 차 사이(앞차의 빈 칸 끝에서 다음 차의 꽁무니까지) · 첫 차 꽁무니의 자리 */
export const CAR_GAP = 0.3,
  FIRST_REAR = 1.1;

/** 아바타의 몸집(받은 몸의 배수) · 손을 흔들 때 몸 가운데에서 팔 끝까지(m) · 차 옆에 설 때 차와 팔 끝 사이에 두는 틈 */
export const BODY_SCALE = 1.75,
  HERO_HALF = 1.3,
  BESIDE_GAP = 0.4;

/** 그 너비의 차 옆(카메라 쪽)에 아바타가 서는 자리(차의 가운데에서, m) — 팔을 벌려도 차에 닿지 않는다 */
export function besideOf(carWide: number): number {
  return carWide / 2 + BESIDE_GAP + HERO_HALF;
}
