import type { SockKind } from "./kinds";

// 개발 중 시험용 — 운영 빌드에서는 NODE_ENV 비교가 상수가 되어 통째로 빠진다.
// ?probe 를 붙이면 window.__sockPairs() 가 지금 판을 돌려준다(화면을 읽는 손을 자동으로 흉내 낼 때 쓴다).
// 안 뒤집은 양말의 무늬는 아직 정해지지 않아 여기에도 없다

/** 시험 창구가 보여 주는 판 */
export interface Probe {
  count: number;
  strikes: number;
  isCleared: boolean;
  isBlocked: boolean;
  /** 한 짝이 없어졌을 때 뒤질 수 있는 곳들의 화면 좌표(어디에 있는지는 알려 주지 않는다). 없어지지 않았으면 빈 목록 */
  nooks: { place: string; x: number; y: number }[];
  /** 양말마다: 화면 좌표(가운데)와 본 적 있으면 그 무늬 */
  cards: { id: number; x: number; y: number; kind: SockKind | null; isUp: boolean }[];
}

interface DebugWindow {
  __sockPairs?: () => Probe;
}

/** ?seed=숫자 가 있으면 그 씨앗(개발에서만). 없으면 null */
export function devSeed(): number | null {
  if (process.env.NODE_ENV === "production") return null;
  const seed = new URLSearchParams(location.search).get("seed");
  if (seed === null) return null;
  const n = Number(seed);
  return n >>> 0;
}

/** ?probe 가 있으면 시험 창구를 창에 건다(개발에서만). 떼는 함수를 돌려준다 */
export function exposeProbe(read: () => Probe): () => void {
  if (process.env.NODE_ENV === "production") return () => {};
  if (!new URLSearchParams(location.search).has("probe")) return () => {};
  const w = window as unknown as DebugWindow;
  w.__sockPairs = read;
  return () => {
    delete w.__sockPairs;
  };
}
