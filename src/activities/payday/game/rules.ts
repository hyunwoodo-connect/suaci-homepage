// 판의 치수와 떨어지는 것의 성질. 판정(round)·길(course)·그리기가 같이 읽는다

/** 떨어지는 것: 받을 것 넷(동전·금화·지폐·자석)과 피할 것 셋(고지서·구독료·축의금 봉투) */
export type Kind = "coin" | "gold" | "note" | "magnet" | "bill" | "sub" | "gift";

/** 한 종류의 성질 */
export interface KindRule {
  /** 저금되는 동전 수(피할 것은 0) */
  value: number;
  isBad: boolean;
  /** 저금통 가운데에서 이 안(m)에 떨어지면 들어간다 — 받을 것은 그림보다 넉넉하게, 피할 것은 그림보다 좁게 */
  reach: number;
  /** 떨어지는 빠르기의 배수 */
  pace: number;
  /** 좌우로 흔들리는 폭(m) */
  sway: number;
}

/** 종류마다의 성질 */
export const KINDS: Readonly<Record<Kind, KindRule>> = {
  coin: { value: 1, isBad: false, reach: 0.42, pace: 1, sway: 0 },
  gold: { value: 5, isBad: false, reach: 0.5, pace: 1.12, sway: 0 },
  note: { value: 3, isBad: false, reach: 0.47, pace: 0.62, sway: 0.42 },
  magnet: { value: 0, isBad: false, reach: 0.48, pace: 0.8, sway: 0 },
  bill: { value: 0, isBad: true, reach: 0.38, pace: 1, sway: 0 },
  sub: { value: 0, isBad: true, reach: 0.38, pace: 1.08, sway: 0 },
  gift: { value: 0, isBad: true, reach: 0.4, pace: 0.66, sway: 0.34 },
};

/** 받는 사람이 갈 수 있는 가로 끝(±m)과, 받을 것·피할 것이 떨어지는 가로 끝(±m) */
export const HERO_LIMIT = 1.75,
  LANE = 1.6,
  HAZARD_LANE = 1.8;
/** 나타나는 높이·저금통 입구의 높이(m) */
export const SPAWN_Y = 8,
  CATCH_Y = 2.06;
/** 입구를 지난 뒤에도 이만큼(m)까지는 밑으로 미끄러져 들어가 받는다 */
export const LATE_CATCH = 0.26;
/** 떨어지는 빠르기(m/초): 처음과, 가장 어려울 때 */
export const FALL_SLOW = 3.4,
  FALL_FAST = 5.8;
/** 난이도가 오르기 시작하는 때와 다 오르는 때(초) */
export const RAMP_FROM = 4,
  RAMP_TO = 34;
/** 보너스 타임: 첫 시작·길이·되풀이 간격(초) */
export const BONUS_FIRST = 26,
  BONUS_SECONDS = 4.2,
  BONUS_EVERY = 30;

/** 그 시각의 난이도(0..1) */
export function difficultyAt(time: number): number {
  const ratio = (time - RAMP_FROM) / (RAMP_TO - RAMP_FROM);
  const raised = Math.max(0, ratio);
  return Math.min(1, raised);
}

/** 그 시각이 보너스 타임 안인가 */

/** 그 시각에 저금통 높이에 닿는 것이 떨어지는 빠르기(m/초) */
export function fallSpeed(kind: Kind, landAt: number): number {
  const d = difficultyAt(landAt);
  const base = FALL_SLOW + (FALL_FAST - FALL_SLOW) * d;
  return base * KINDS[kind].pace;
}

/** 나타나서 저금통 높이에 닿기까지(초) */
export function fallSeconds(kind: Kind, landAt: number): number {
  return (SPAWN_Y - CATCH_Y) / fallSpeed(kind, landAt);
}
