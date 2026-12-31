import type { Gate } from "./course";
import { gateOf, slideOf } from "./course";
import { bestOf } from "./rules";
import type { Run } from "./rules";

// 읽기 창: 자동으로 한 판을 도는 스크립트가 지금 때를 읽는다. 개발 빌드에서 주소에 ?probe 가 있을 때만 열리고 읽기만 한다

/** 지금의 판 */
export interface Snapshot {
  lane: number;
  /** 지금 누르면 모서리에서 벗어나는 거리와, 눌러도 되는 폭 */
  aim: number;
  gate: Gate | null;
  best: Gate | null;
  line: number;
  isTurning: boolean;
  hasTwin: boolean;
  slide: number;
  speed: number;
  count: number;
  crashes: number;
  crashed: number;
  isWaiting: boolean;
  zone: number;
  rested: number;
  what: string;
}

type ProbeWindow = Window & { __cartRun?: () => Snapshot };

/** 읽기 창을 연다(열 조건이 아니면 아무것도 안 한다). 닫는 함수를 돌려준다 */
export function openProbe(read: () => { run: Run; rested: number }): () => void {
  const isAsked = new URLSearchParams(location.search).has("probe");
  if (process.env.NODE_ENV === "production" || !isAsked) return () => {};
  const host: ProbeWindow = window;
  host.__cartRun = () => {
    const { run, rested } = read(),
      { lane } = run,
      gate = gateOf(lane);
    return {
      lane: lane.id,
      aim: run.aim,
      gate,
      best: bestOf(lane),
      line: lane.turn?.line ?? 0,
      isTurning: run.heading !== lane.dir,
      hasTwin: lane.straight !== null,
      slide: slideOf(lane),
      speed: run.speed,
      count: run.count,
      crashes: run.crashes,
      crashed: run.crashed,
      isWaiting: run.isWaiting,
      zone: run.zone,
      rested,
      what: [lane.isWet && "wet", lane.turn?.blocker?.kind, lane.isTwin && "twin"].join(" "),
    };
  };
  return () => {
    delete host.__cartRun;
  };
}
