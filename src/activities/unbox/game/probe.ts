import type { HeroProbe } from "./hero";
import type { Span } from "./tapes";

// 시험 창구: 대신 하는 손(한 판을 자동으로 도는 스크립트)이 3D 화면에서 어디를 그어야 하는지 읽어 가는 창.
// 개발 빌드에서 주소에 ?probe 를 붙였을 때만 열리고, 읽기만 한다 — 판을 바꾸는 길은 없다

/** 지금의 모습 */
export interface ProbeView {
  phase: string;
  opened: number;
  /** 이 상자에서 뜯긴 길이 · 테이프의 길이(상자 칸) */
  cut: number;
  total: number;
  isHeld: boolean;
  /** 지금 누르면 칼을 쥐나(다음 상자가 놓이는 동안은 아니다) · 고양이가 앉은 자리(길이, 없으면 null) */
  canPress: boolean;
  paw: number | null;
  /** 저녁이 온 만큼(0..1) */
  dusk: number;
  slips: number;
  stickers: readonly Span[];
  gentles: readonly Span[];
  /** 테이프를 따라 찍은 점들: 처음부터의 길이와 화면의 자리(px) */
  path: { along: number; x: number; y: number }[];
  /** 칼의 화면 자리(px) · 칼과 손의 모습(사람이 없으면 null) */
  knife: { x: number; y: number };
  hero: HeroProbe | null;
}

interface ProbeWindow {
  __unbox?: { read: () => ProbeView };
}

/** 창구를 연다(열 수 없는 때는 아무것도 하지 않는다). 돌려주는 것을 부르면 닫는다 */
export function openProbe(read: () => ProbeView): () => void {
  const holder = window as ProbeWindow,
    isAsked = new URLSearchParams(location.search).has("probe");
  if (process.env.NODE_ENV === "production" || !isAsked) return () => {};
  holder.__unbox = { read };
  return () => {
    delete holder.__unbox;
  };
}
