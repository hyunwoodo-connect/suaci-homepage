// 내 최고 기록: 이 기기에 초(소수 한 자리)로 둔다. 끝 화면이 이번 기록과 견주어 보여 준다

/** 기기에 두는 자리 */
const BEST_KEY = "suaci.skip-monday.best";

/** 끝 화면의 기록: 이번 시간과 곁들이는 말 */
export interface RecordLine {
  time: string;
  remark: string;
  /** 지난 최고를 깼나 */
  isNewBest: boolean;
}

/** 이 기기의 최고 기록(초). 없거나 읽지 못하면 null */
export function readBest(): number | null {
  try {
    const text = localStorage.getItem(BEST_KEY),
      best = Number(text);
    return text !== null && Number.isFinite(best) && best > 0 ? best : null;
  } catch {
    return null;
  }
}

/** 이번 기록이 더 빠르면 남긴다 */
export function keepBest(seconds: number, before: number | null) {
  if (before !== null && before <= seconds) return;
  try {
    const text = seconds.toFixed(1);
    localStorage.setItem(BEST_KEY, text);
  } catch {
    // 저장을 막아 둔 브라우저 — 다음 판에 견줄 기록이 없을 뿐이다
  }
}

/** 끝 화면에 적을 기록. before: 이 판 전의 최고(없으면 null) */
export function recordLine(seconds: number, before: number | null): RecordLine {
  const time = `${seconds.toFixed(1)}초`;
  if (before === null) return { time, remark: "첫 기록", isNewBest: false };
  if (seconds < before) {
    const gained = (before - seconds).toFixed(1);
    return { time, remark: `신기록! ${gained}초 당겼다`, isNewBest: true };
  }
  return { time, remark: `내 최고 ${before.toFixed(1)}초`, isNewBest: false };
}
