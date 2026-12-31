// 줄이 도는 법. 바퀴(turn)는 정수일 때 땅을 치고, 반 바퀴가 머리 위다. 그림을 모른다

/** 한 번 땅(또는 머리 높이)을 지나는 줄 */
export interface Pass {
  id: number;
  /** 어느 줄: 0 = 늘 도는 줄, 1 = 두 줄 돌리기의 둘째 줄 */
  rope: 0 | 1;
  /** 지나는 높이: low = 발밑, high = 머리 */
  kind: "low" | "high";
  /** 도는 모양: swing = 고르게, stall = 머리 위에서 멈칫, snap = 더 오래 멈칫했다 확, wind = 뒤로 감았다가 */
  shape: "swing" | "stall" | "snap" | "wind";
  /** 이 바퀴가 시작하는 때와 바퀴, 지나는 때와 바퀴 */
  from: number;
  start: number;
  at: number;
  turn: number;
  /** 두 줄 돌리기의 첫 줄·둘째 줄 */
  double: "first" | "second" | null;
  /** 손짓을 할 때까지 앞에서 기다린다 */
  isLesson: boolean;
}

/** 멈칫한 줄이 머리 위에서 떨어지기 시작하는 몫, 그때까지 돈 몫 */
const STALL_FROM = 0.34,
  STALL_TO = 0.72,
  STALL_AT = 0.56,
  STALL_CREEP = 0.05,
  SNAP_TO = 0.78;
/** 감는 줄이 뒤로 물러난 끝의 몫 */
const WIND_TO = 0.42;

/** 그때 줄이 돈 바퀴 */
export function turnAt(pass: Pass, time: number): number {
  const { from, at, start, turn } = pass,
    passed = (time - from) / (at - from),
    along = clamp(passed, 0, 1),
    way = turn - start;
  if (pass.shape === "swing") return start + way * along;
  if (pass.shape === "stall") return start + way * stalled(along, STALL_TO);
  if (pass.shape === "snap") return start + way * stalled(along, SNAP_TO);
  // 발목 앞이나 얼굴 앞에서 멈춘 줄: 온 길로 되돌아 머리 위까지 갔다가 다시 내려온다
  const top = turn - 0.55;
  if (along < WIND_TO) {
    const back = along / WIND_TO;
    return start + (top - start) * smooth(back);
  }
  const down = (along - WIND_TO) / (1 - WIND_TO);
  return top + 0.55 * down;
}

/** 머리 위에서 내려오는 데 걸리는 시간(초) — 이 동안 표시가 조여 온다 */
export function fallOf(pass: Pass): number {
  const whole = pass.at - pass.from;
  if (pass.shape === "stall") return whole * (1 - STALL_TO);
  if (pass.shape === "snap") return whole * (1 - SNAP_TO);
  if (pass.shape === "wind") return whole * (1 - WIND_TO);
  const way = pass.turn - pass.start;
  return (whole / way) * 0.5;
}

/** 이 줄이 머리 높이로 도는 정도(0 = 발밑, 1 = 머리). wasHigh: 앞 바퀴가 머리 높이였나 */
export function raiseAt(pass: Pass, wasHigh: boolean, time: number): number {
  const passed = (time - pass.from) / (pass.at - pass.from),
    share = (passed - 0.08) / 0.38,
    along = clamp(share, 0, 1),
    before = wasHigh ? 1 : 0,
    after = pass.kind === "high" ? 1 : 0;
  return before + (after - before) * smooth(along);
}

/* ─── 내부 ─────────────────────────── */

// 머리 위에서 till 몫까지 머물다가 떨어진다
function stalled(along: number, till: number): number {
  if (along < STALL_FROM) {
    const gone = along / STALL_FROM;
    // 올라가며 느려진다
    return STALL_AT * (1 - (1 - gone) ** 1.7);
  }
  if (along < till) {
    const gone = (along - STALL_FROM) / (till - STALL_FROM);
    return STALL_AT + STALL_CREEP * gone;
  }
  const gone = (along - till) / (1 - till),
    low = STALL_AT + STALL_CREEP;
  return low + (1 - low) * gone ** 1.15;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function clamp(value: number, least: number, most: number): number {
  const capped = Math.min(most, value);
  return Math.max(least, capped);
}
