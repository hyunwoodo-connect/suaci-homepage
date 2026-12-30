import type { Point } from "./view";

// 읽기 창: 대신 하는 손(자동으로 한 판을 도는 스크립트)이 3D 화면에서 별의 자리를 읽게 해 준다.
// 개발 빌드에서 주소에 ?probe 가 있을 때만 열리고, 읽기만 한다 — 판의 상태를 바꾸는 길은 없다

/** 사람을 재 본 값: 화면에서 차지하는 네모(px) · 밑창과 돗자리 사이(m, 음수면 파묻힘) · 밑창이 기운 정도(m) · 몸을 올린 높이 · 쥔 정도 · 지팡이가 짚을 곳에서 벗어난 각(도) */
export interface HeroSnapshot {
  box: { x0: number; y0: number; x1: number; y1: number };
  gap: number;
  slant: number;
  raised: number;
  /** 주먹 가운데와 자루 사이(m) · 화면에서 자루와 머리 사이(m, 음수면 머리를 덮었다) */
  grip: number;
  headClear: number;
  wandOff: number;
}

/** 지금 화면에 놓인 것들(자리는 모두 화면 px) */
export interface Snapshot {
  phase: string;
  done: number;
  goal: number | null;
  /** 긋는 순서에서 닿은 수와 전체 */
  reached: number;
  steps: number;
  isHeld: boolean;
  /** 손을 놓쳐 못 잡는 시간이 얼마나 남았나(ms) */
  stunMs: number;
  /** 별에 닿았다고 치는 거리(px) */
  hit: number;
  /** isNext: 이을 별(늘 켜져 있다) · isSoon: 그다음 별(희미하게 미리 보인다) */
  stars: (Point & { isLit: boolean; isNext: boolean; isSoon: boolean; isTip: boolean })[];
  /** 지나가는 것: 끊는 반지름(px), 지금 자리(쉬는 중이면 null), 0.1초마다 6초 뒤까지의 자리 */
  passers: { kind: string; r: number; at: Point | null; ahead: (Point | null)[] }[];
  /** 이을 별의 밝기(1 → 0), 유성 게이지, 놓친 수·끊긴 수·반짝한 수 */
  glow: number;
  gauge: number;
  slips: number;
  cuts: number;
  sparks: number;
  /** 난간 윗선의 화면 높이(px) — 별은 모두 이보다 위에 있어야 한다 */
  rail: number;
  /** 지팡이 끝의 별 */
  wand: Point | null;
  /** 사람(아직 안 왔으면 null)과, 고양이가 뛰어올랐나 */
  hero: HeroSnapshot | null;
  isLeaping: boolean;
  /** 시계(초). 아직 안 켜졌으면 null */
  seconds: number | null;
}

type ProbeWindow = Window & { __starLine?: () => Snapshot };

/** 읽기 창을 연다(열 조건이 아니면 아무것도 안 한다). 닫는 함수를 돌려준다 */
export function openProbe(read: () => Snapshot): () => void {
  const isAsked = new URLSearchParams(location.search).has("probe");
  if (process.env.NODE_ENV === "production" || !isAsked) return () => {};
  const host: ProbeWindow = window;
  host.__starLine = read;
  return () => {
    delete host.__starLine;
  };
}
