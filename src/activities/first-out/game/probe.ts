import type { Advice } from "./hands";
import { advise } from "./hands";
import type { CarMode, Round } from "./round";

// 개발 중 시험용 읽기 창 — 운영 빌드에서는 NODE_ENV 비교가 상수가 되어 통째로 빠진다.
// ?probe 로 열면 window.__firstOut.read() 가 지금 판의 상태를 내준다(읽기만 한다 — 판을 바꾸지 않는다).
// 대신 하는 손은 이것을 읽고 진짜 손가락처럼 화면을 쓸고 눌러 한 판을 돈다

/** 읽기 창이 내주는 것 */
export interface Probed {
  day: number;
  job: number;
  mode: CarMode;
  /** 차의 자리·빠르기, 빈 칸의 가운데, 아바타의 자리 */
  s: number;
  v: number;
  bay: number;
  hero: number;
  isTied: boolean;
  isLeaving: boolean;
  isCleared: boolean;
  isDone: boolean;
  /** 잘하는 손이 지금 할 손짓 · 화면만 보는 손이 지금 할 손짓 · 밀다가 놓는 손(서툰 손)이 지금 할 손짓 */
  advice: Advice;
  watch: Advice;
  fling: Advice;
  /** "여기까지" 표시의 자리(없으면 null) · 고르게 읽은 손의 빠르기 · 손가락 1 m 가 화면에서 몇 px 인가 */
  flag: number | null;
  hand: number;
  pxPerM: number;
  /** 아바타의 키가 화면 높이에서 차지하는 비율 */
  heroTall: number;
  /** 아바타의 허리가 화면에 놓인 자리(px) */
  heroX: number;
  heroY: number;
  /** 아바타의 몸과 차가 겹친 깊이(m). 0 보다 크면 뚫었다 */
  clash: number;
  bumps: number;
  calls: number;
  parked: number;
  seconds: number;
}

/** 읽기 창에 대 줄 것: 지금 판과 화면에서 잰 것들 */
export interface ProbeSource {
  round(): Round;
  pxPerM(): number;
  heroTall(): number;
  heroSpot(): { x: number; y: number };
  clash(): number;
  /** 아바타의 몸짓을 붙박는다(자세를 확대해 찍을 때). null 이면 푼다 */
  pin(act: string | null): void;
}

declare global {
  interface Window {
    __firstOut?: { read(): Probed; pin(act: string | null): void };
  }
}

/** ?probe 로 연 개발 빌드면 읽기 창을 건다. 건 것을 거두는 함수를 돌려준다 */
export function openProbe(source: ProbeSource): () => void {
  if (process.env.NODE_ENV === "production") return () => {};
  if (!new URLSearchParams(location.search).has("probe")) return () => {};
  window.__firstOut = { read: () => readProbe(source), pin: (act) => source.pin(act) };
  return () => {
    delete window.__firstOut;
  };
}

/* ─── 내부 ─────────────────────────── */

function readProbe(source: ProbeSource): Probed {
  const round = source.round(),
    now = performance.now(),
    spot = source.heroSpot();
  return {
    day: round.dayAt,
    job: round.jobAt,
    mode: round.mode,
    s: round.car.s,
    v: round.car.v,
    bay: round.job.bay,
    hero: round.heroAt,
    isTied: round.isTied(now),
    isLeaving: round.isLeaving,
    isCleared: round.isCleared,
    isDone: round.isDone,
    advice: advise(round, now),
    watch: advise(round, now, "watch"),
    fling: advise(round, now, "fling"),
    flag: round.flag,
    hand: round.hand,
    pxPerM: source.pxPerM(),
    heroTall: source.heroTall(),
    heroX: spot.x,
    heroY: spot.y,
    clash: source.clash(),
    bumps: round.bumps,
    calls: round.calls,
    parked: round.parked,
    seconds: round.elapsed(now) / 1000,
  };
}
