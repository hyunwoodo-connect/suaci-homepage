import type { SockKind } from "./kinds";
import type { CatState, Where } from "./rules";

// 개발 중 시험용 — 운영 빌드에서는 NODE_ENV 비교가 상수가 되어 통째로 빠진다.
// window.__sock_pairs() 가 지금 화면에 보이는 것을 돌려준다(화면을 읽는 손을 자동으로 흉내 낼 때 쓴다)

/** 시험 창구가 보여 주는 판 */
export interface Probe {
  count: number;
  misses: number;
  isCleared: boolean;
  isBlocked: boolean;
  /** 들고 있는 양말(id) */
  picked: number | null;
  /** 양말들: 무늬, 있는 곳, 누를 자리(px — 위에 얹힌 것에 안 가린 데) */
  socks: { id: number; kind: SockKind; where: Where; x: number; y: number }[];
  /** 고양이가 하는 짓과 누를 자리(px) */
  cat: { mode: CatState["mode"]; x: number; y: number };
}

interface DebugWindow {
  __sock_pairs?: () => Probe | null;
}

/** ?seed=숫자 가 있으면 그 씨앗(개발에서만). 없으면 null */
export function devSeed(): number | null {
  if (process.env.NODE_ENV === "production") return null;
  const seed = new URLSearchParams(location.search).get("seed");
  if (seed === null) return null;
  const n = Number(seed);
  return n >>> 0;
}

/** 시험 창구를 창에 건다(개발에서만). 떼는 함수를 돌려준다 */
export function exposeProbe(read: () => Probe | null): () => void {
  if (process.env.NODE_ENV === "production") return () => {};
  const w = window as unknown as DebugWindow;
  w.__sock_pairs = read;
  return () => {
    delete w.__sock_pairs;
  };
}
