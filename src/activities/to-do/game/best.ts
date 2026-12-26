// 내 최고 기록(초)을 이 기기에 적어 둔다. 순위는 서버가 따로 매긴다 — 이것은 끝 화면의 한 줄을 위한 것이다

const KEY = "suaci.to-do.best";

/** 적어 둔 내 최고 기록(초). 없거나 읽을 수 없으면 null */
export function readBest(): number | null {
  try {
    const text = localStorage.getItem(KEY),
      kept = Number(text);
    return Number.isFinite(kept) && kept > 0 ? kept : null;
  } catch {
    return null;
  }
}

/** 더 빠를 때만 적는다 */
export function keepBest(seconds: number) {
  const best = readBest();
  if (best !== null && best <= seconds) return;
  try {
    const text = String(seconds);
    localStorage.setItem(KEY, text);
  } catch {
    // 저장이 막힌 브라우저(사생활 보호 모드)에서는 비교 없이 논다
  }
}
