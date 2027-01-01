import { smooth } from "@/lib/game-kit/maths";

// 줄이 도는 법. 바퀴(turn)는 정수일 때 발밑을 지나고, 반 바퀴가 머리 위다. 그림을 모른다

/** 발밑을 한 번 지나는 줄 */
export interface Pass {
  id: number;
  /** 이 바퀴가 도는 시간(초) */
  period: number;
  /** 머리 위에 세워 "하나 둘"을 센 다음에 내려오는 줄 */
  isCounted: boolean;
  /** 움직이기 시작하는 때와 바퀴, 발밑을 지나는 때와 바퀴 */
  from: number;
  start: number;
  at: number;
  turn: number;
  /** 머리 위까지 드는 시간(초) */
  rise: number;
  /** 센 수(0~2) · 바닥을 치는 소리를 냈다 */
  ticks: number;
  isStruck: boolean;
  /** 이 줄에 뛴 것: 맞게 · 너무 일찍. off: 딱 맞는 때에서 벗어난 시간(초, 늦으면 +) */
  tap: "hit" | "early" | null;
  off: number;
}

/** 그때 줄이 돈 바퀴 */
export function turnAt(pass: Pass, time: number): number {
  const { from, at, start, turn, period } = pass;
  if (!pass.isCounted) {
    const passed = (time - from) / (at - from),
      along = Math.min(1, passed);
    return start + (turn - start) * Math.max(0, along);
  }
  // 머리 위로 들어 세웠다가, 지나기 반 바퀴 앞에서 제 빠르기로 내려온다
  const top = turn - 0.5,
    fall = at - period / 2;
  if (time >= fall) {
    const down = (time - fall) / (period / 2);
    return top + 0.5 * Math.min(1, down);
  }
  const lifted = (time - from) / pass.rise;
  return start + (top - start) * smooth(lifted);
}

/** 줄이 아직 머리 위에 서 있나 — 내려오기 시작하면 아니다 */
export function isHeld(pass: Pass, time: number): boolean {
  return pass.isCounted && time < pass.at - pass.period / 2;
}
