// 이 기기에 남기는 내 최고 기록(초, 소수 한 자리). 끝 화면이 이번 기록과 견주는 데 쓴다.
// 저장을 막아 둔 브라우저에서는 조용히 지나간다 — 기록이 없을 뿐 놀이는 그대로다

const KEY = "suaci.till-lime.best";

/** 지난 최고(없거나 읽지 못하면 null) */
export function readBest(): number | null {
  try {
    const text = localStorage.getItem(KEY),
      kept = Number(text);
    return Number.isFinite(kept) && kept > 0 ? kept : null;
  } catch {
    return null;
  }
}

/** 이번 기록이 지난 최고보다 빠르면 남긴다 */
export function keepBest(seconds: number) {
  const before = readBest();
  if (before !== null && before <= seconds) return;
  try {
    const text = seconds.toFixed(1);
    localStorage.setItem(KEY, text);
  } catch {
    // 저장할 수 없는 기기
  }
}
