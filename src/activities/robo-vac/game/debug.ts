import type { Dir } from "./room";

// 개발 중 시험용 — 운영 빌드에서는 NODE_ENV 비교가 상수가 되어 통째로 빠진다.
// ?probe 를 붙이면 window.__roboVac() 가 화면에 보이는 것(청소기·먼지·양말·공의 자리)을 돌려준다 —
// 화면을 읽는 손을 자동으로 흉내 낼 때 쓴다(그림과 색이 바뀌어도 읽힌다). 판정 속(예약한 쪽·멈칫)은 내주지 않는다

/** 시험 창구가 보여 주는 판. 자리는 모두 방의 칸(가로 9 × 세로 15)이다 */
export interface Probe {
  /** 그려진 청소기의 자리(칸 단위, 소수) */
  robot: { x: number; y: number };
  /** 못 들어가는 칸(가구·충전대) */
  blocked: readonly boolean[];
  dust: number[];
  /** 놓인 양말과 떨어지려고 깜빡이는 양말 */
  socks: number[];
  /** 공의 자리(칸 단위, 소수)와 구르는 쪽. 없으면 null */
  ball: { x: number; y: number; dir: Dir } | null;
  eaten: number;
  isCleared: boolean;
  /** 방을 옆에서 보는가(눕힌 화면) — 그러면 방의 오른쪽이 화면의 위, 방의 아래가 화면의 오른쪽이다 */
  isTurned: boolean;
  /** 그려진 청소기와 칸마다(번호 순)의 화면 자리(px) — 3D 무대에서 어디에 보이는가 */
  robotAt: { x: number; y: number } | null;
  cellAt: readonly ({ x: number; y: number } | null)[];
}

interface DebugWindow {
  __roboVac?: () => Probe;
}

/** ?probe 가 있으면 시험 창구를 창에 건다(개발에서만). 떼는 함수를 돌려준다 */
export function exposeProbe(read: () => Probe): () => void {
  if (process.env.NODE_ENV === "production") return () => {};
  if (!new URLSearchParams(location.search).has("probe")) return () => {};
  const w = window as unknown as DebugWindow;
  w.__roboVac = read;
  return () => {
    delete w.__roboVac;
  };
}
