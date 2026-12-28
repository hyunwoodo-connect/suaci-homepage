import type { Board } from "./board";
import { rollTo, slide } from "./board";
import { middleOf } from "./grid";
import type { Round, Shove } from "./round";
import { solve } from "./solver";

// 개발 중 시험용 읽기 창 — 운영 빌드에서는 NODE_ENV 비교가 상수가 되어 통째로 빠진다.
// ?probe 로 열면 window.__firstOut.read() 가 지금 놓인 것들의 화면 자리와 상태를 내준다(읽기만 한다 — 판을 바꾸지 않는다).
// 대신 하는 손은 이것을 읽고 진짜 손가락처럼 화면을 쓸어 한 판을 돈다

/** 차 한 대: 화면의 자리(px)와, 양쪽으로 밀 때 손가락이 쓸 거리(px) · 그쪽으로 굴러가나 */
export interface ProbedCar {
  index: number;
  x: number;
  y: number;
  swipes: { toward: -1 | 1; dx: number; dy: number; rolls: boolean }[];
}

/** 읽기 창이 내주는 것 */
export interface Probed {
  day: number;
  cars: ProbedCar[];
  /** 몸이 묶여 있나 · 굴러오는 차(없으면 null) · 짚어 주는 밀기(없으면 null) */
  isTied: boolean;
  rolling: number | null;
  hint: Shove | null;
  /** 풀이의 다음 밀기(대신 하는 잘하는 손이 따라 민다). 굴러오는 중이면 마주 미는 밀기 */
  next: Shove | null;
  moves: number;
  flops: number;
  calls: number;
  isCleared: boolean;
  seconds: number;
}

/** 읽기 창에 대 줄 것: 지금 판과, 무대의 자리를 화면의 자리로 옮기는 법 */
export interface ProbeSource {
  round(): Round;
  hint(): Shove | null;
  project(x: number, z: number): { x: number; y: number };
}

declare global {
  interface Window {
    __firstOut?: { read(): Probed };
  }
}

/** ?probe 로 연 개발 빌드면 읽기 창을 건다. 건 것을 거두는 함수를 돌려준다 */
export function openProbe(source: ProbeSource): () => void {
  if (process.env.NODE_ENV === "production") return () => {};
  if (!new URLSearchParams(location.search).has("probe")) return () => {};
  window.__firstOut = { read: () => readProbe(source) };
  return () => {
    delete window.__firstOut;
  };
}

/* ─── 내부 ─────────────────────────── */

function readProbe(source: ProbeSource): Probed {
  const round = source.round(),
    now = performance.now(),
    { board } = round;
  return {
    day: round.dayAt,
    cars: board.cars.map((_car, index) => probeCar(source, board, index)),
    isTied: round.isTied(now),
    rolling: round.rolling ? round.rolling.car : null,
    hint: source.hint(),
    next: nextOf(round),
    moves: round.moves,
    flops: round.flops,
    calls: round.calls,
    isCleared: round.isCleared,
    seconds: round.elapsed(now) / 1000,
  };
}

function probeCar(source: ProbeSource, board: Board, index: number): ProbedCar {
  const car = board.cars[index],
    middle = middleOf(car, car.at),
    here = source.project(middle.x, middle.z);
  const swipes = ([-1, 1] as const).map((toward) => {
    // 한 칸 반쯤 쓴다
    const reach = toward * 1.5,
      thereX = car.axis === "x" ? middle.x + reach : middle.x,
      thereZ = car.axis === "x" ? middle.z : middle.z + reach,
      there = source.project(thereX, thereZ),
      rolls = rollTo(board, index, toward) !== car.at;
    return { toward, dx: there.x - here.x, dy: there.y - here.y, rolls };
  });
  return { index, x: here.x, y: here.y, swipes };
}

// 풀이의 다음 밀기. 굴러오는 차가 있으면 그것을 마주 민다
function nextOf(round: Round): Shove | null {
  const { board, rolling } = round;
  if (rolling) {
    const came = board.cars[rolling.car].at - rolling.from;
    return { car: rolling.car, toward: came > 0 ? -1 : 1 };
  }
  const move = solve(board)?.[0];
  if (!move) return null;
  const after = slide(board, move),
    isForward = after.cars[move.car].at > board.cars[move.car].at;
  return { car: move.car, toward: isForward ? 1 : -1 };
}
