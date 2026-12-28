import type { Point } from "./view";

// 읽기 창: 대신 하는 손(자동으로 한 판을 도는 스크립트)이 3D 화면에서 별의 자리를 읽게 해 준다.
// 개발 빌드에서 주소에 ?probe 가 있을 때만 열리고, 읽기만 한다 — 판의 상태를 바꾸는 길은 없다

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
  /** isNext: 지금 눈에 띄게 켜져 있나(비추고 꺼진 별은 false 다 — 손이 기억해야 한다) */
  stars: (Point & { isLit: boolean; isNext: boolean; isTip: boolean; isHidden: boolean })[];
  planes: Point[];
  clouds: (Point & { rx: number; ry: number })[];
  comet: Point | null;
  /** 이 별자리에서 다음 별을 몇 개씩 잠깐 비춰 주나(0 이면 내내 켜져 있다), 거듭 놓쳐서 내내 짚어 주는 중인가 */
  peek: number;
  isGuided: boolean;
  /** 지팡이 끝의 별 */
  wand: Point | null;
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
