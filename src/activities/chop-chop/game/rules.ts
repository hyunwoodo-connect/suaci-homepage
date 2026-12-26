// 판의 숫자: 무엇이 얼마나 걸리고 실수하면 얼마나 손해인가. 판정(round)과 그리기가 같이 읽는다

/** 치는 쪽: 왼쪽(-1)·오른쪽(1) */
export type Side = -1 | 1;

/** 통나무의 종류: 맨 것 · 옹이 · 굵은 것(두 번) · 젖은 것(미끄러져 돈다) · 다람쥐가 앉은 것 · 금빛(덤) */
export type Kind = "plain" | "knot" | "thick" | "wet" | "squirrel" | "gold";

/** 그루터기에 오르는 통나무 하나. knot 은 칠 때의 옹이 쪽(0 이면 옹이가 없다 — 어느 쪽에서 쳐도 쪼개진다) */
export interface Log {
  kind: Kind;
  knot: Side | 0;
}

/** 깨려면 모을 장작 */
export const GOAL = 60;
/** 다음 통나무가 그루터기에 오르기까지(초): 박자가 없을 때와 붙었을 때 — 완벽한 손도 이보다 빨리 받지 못한다 */
export const ARRIVE_SLOW = 0.8,
  ARRIVE_FAST = 0.56;
/** 이만큼 이어 쪼개면 가장 빨리 온다 */
export const FULL_TEMPO = 12;
/** 이만큼 이어 쪼개면 한 단 더 빨리 온다 — 그때의 시간(초) */
export const TOP_TEMPO = 24,
  ARRIVE_TOP = 0.5;
/** 젖은 통나무가 미끄러져 도는 시간(초) */
export const SLIP_SECONDS = 0.34;
/** 다람쥐가 앉아 있는 시간(초)과, 뛰어내리기 직전 이만큼은 눌러도 봐준다 */
export const PERCH_SECONDS = 0.8,
  PERCH_GRACE = 0.16;
/** 옹이에 박힌 도끼를 빼는 시간(초). 빼는 동안 마구 누르면 누를 때마다 더 박혀 늦어진다(연타가 손해이게) — 그 합의 상한 */
export const STUCK_SECONDS = 0.8,
  WIGGLE_COST = 0.04,
  WIGGLE_MOST = 0.32;
/** 다람쥐를 놀라게 한 뒤 다시 칠 수 있기까지(초) */
export const SCARED_SECONDS = 0.95;
/** 굵은 통나무의 첫 도끼질 뒤 다음을 받기까지(초) */
export const CRACK_LOCK = 0.2;
/** 막힌 시간의 끝에서 이만큼(초) 안에 누른 것은 풀리자마자 친다 */
export const EARLY_TAP = 0.22;
/** 이만큼 이어 쪼갤 때마다 금빛 장작이 하나 온다 */
export const GOLD_EVERY = 10;
/** 같은 통나무에 이만큼 박히면 옹이가 떨어져 나간다(같은 자리에서 거듭 막히지 않게) */
export const MERCY_STUCKS = 2;
/** 통나무를 연달아 이만큼 그르치면 다음 것은 맨 통나무로 바꿔 준다 */
export const MERCY_RUN = 2;

/** 쪼갰을 때 얻는 장작 */
export function worthOf(kind: Kind): number {
  if (kind === "gold") return 3;
  return kind === "thick" ? 2 : 1;
}

/** 쪼개는 데 드는 도끼질 */
export function hitsOf(kind: Kind): number {
  return kind === "thick" ? 2 : 1;
}

/** 이어 쪼갠 수에 따라 다음 통나무가 오는 시간(초) */
export function arriveSeconds(combo: number): number {
  const share = combo / FULL_TEMPO,
    tempo = Math.min(1, share);
  // 박자를 더 이으면 한 단 더 빨라진다 — 한 번도 안 그르치는 손만 닿는 구간
  const beyond = (combo - FULL_TEMPO) / (TOP_TEMPO - FULL_TEMPO),
    over = Math.max(0, beyond),
    top = Math.min(1, over);
  return ARRIVE_SLOW + (ARRIVE_FAST - ARRIVE_SLOW) * tempo + (ARRIVE_TOP - ARRIVE_FAST) * top;
}
