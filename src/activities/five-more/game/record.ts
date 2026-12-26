import { GAME_LABELS, fillLabel, recordText } from "@/lib/game-labels";

// 내 기록: 끝 화면에 이번에 걸린 시간과 이 기기의 최고 기록을 같이 보여 준다. 랭킹은 서버가 따로 재고, 여기 것은 내 화면에만 쓴다

/** 이 기기에 남기는 최고 기록(초, 소수 한 자리) */
const BEST_KEY = "suaci.five-more.best";

/** 이 기기의 최고 기록(초). 없거나 읽지 못하면 null */
export function readBest(): number | null {
  try {
    const text = localStorage.getItem(BEST_KEY),
      seconds = Number(text);
    return text !== null && Number.isFinite(seconds) && seconds > 0 ? seconds : null;
  } catch {
    // 저장을 막아 둔 브라우저 — 최고 기록 없이 논다
    return null;
  }
}

/** 이번 기록이 더 빠르면 남긴다 */
export function keepBest(seconds: number, best: number | null) {
  if (!isBest(seconds, best)) return;
  try {
    const text = seconds.toFixed(1);
    localStorage.setItem(BEST_KEY, text);
  } catch {
    // 저장을 막아 둔 브라우저 — 남기지 못해도 게임은 그대로 간다
  }
}

/** 이번 기록이 이 기기의 최고인가(처음 깬 것도 최고다) */
export function isBest(seconds: number, best: number | null): boolean {
  return best === null || seconds <= best;
}

/** 끝 화면의 기록 한 줄: 이번 기록 · 최고를 세웠거나 넘지 못한 내 최고 */
export function recordLine(seconds: number, best: number | null): string {
  const time = recordText(seconds);
  if (isBest(seconds, best)) return `${time} · ${GAME_LABELS.newBest}`;
  const top = recordText(best ?? seconds),
    mine = fillLabel(GAME_LABELS.best, { record: top });
  return `${time} · ${mine}`;
}
