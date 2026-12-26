import { recordText } from "@/lib/game-labels";

// 내 최고 기록: 이 기기에 가장 빨리 깬 시간(초, 소수 한 자리)을 남기고, 끝 화면의 한 줄을 짓는다

/** 기기에 두는 자리 */
export const BEST_KEY = "suaci.one-scoop.best";

/** 남아 있는 최고 기록(초). 없거나 못 읽으면 null */
export function readBest(): number | null {
  try {
    const text = localStorage.getItem(BEST_KEY),
      seconds = Number(text);
    return text !== null && Number.isFinite(seconds) && seconds > 0 ? seconds : null;
  } catch {
    return null;
  }
}

/** 이번 기록이 더 빠르면 남긴다. 저장을 막아 둔 브라우저에서는 조용히 지나간다 */
export function saveBest(seconds: number, before: number | null) {
  if (before !== null && seconds >= before) return;
  try {
    const text = seconds.toFixed(1);
    localStorage.setItem(BEST_KEY, text);
  } catch {
    // 남지 않을 뿐 판은 이어진다
  }
}

/** 끝 화면의 기록 한 줄: 처음인가, 내 최고를 깼나, 못 미쳤나. before: 이번 판 전의 최고(초) */
export function recordLine(seconds: number, before: number | null): string {
  if (before === null) return "첫 기록 · 한 입만?";
  if (seconds < before) {
    const gain = (before - seconds).toFixed(1);
    return `내 최고 기록! ${gain}초 줄였어`;
  }
  const best = recordText(before);
  return `내 최고 ${best} · 한 입만?`;
}
