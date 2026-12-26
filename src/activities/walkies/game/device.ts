import { REDUCED_MOTION } from "@/lib/game-kit/theme";

// 이 기기에 닿는 것: 내 최고 기록과 손에 오는 떨림

/** 내 최고 기록(초, 소수 한 자리)을 두는 자리 */
const BEST_KEY = "suaci.walkies.best";

/** 이 기기의 최고 기록(초). 없거나 읽지 못하면 null */
export function readBest(): number | null {
  try {
    const kept = localStorage.getItem(BEST_KEY),
      seconds = Number(kept);
    return kept !== null && Number.isFinite(seconds) && seconds > 0 ? seconds : null;
  } catch {
    return null;
  }
}

/** 더 빠르면 최고 기록으로 남긴다(저장을 막아 둔 브라우저에서는 조용히 지나간다) */
export function keepBest(seconds: number) {
  const best = readBest();
  if (best !== null && best <= seconds) return;
  try {
    const text = seconds.toFixed(1);
    localStorage.setItem(BEST_KEY, text);
  } catch {
    // 남기지 못해도 놀이는 이어진다
  }
}

/** 손에 짧게 떨림을 준다(ms) — 되는 기기에서만, 동작 줄이기면 하지 않는다 */
export function buzz(ms: number) {
  if (REDUCED_MOTION || !("vibrate" in navigator)) return;
  navigator.vibrate(ms);
}
