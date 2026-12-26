/** 산책 한 판의 기록 */
export interface WalkRecord {
  seconds: number;
  meters: number;
  /** 부딪혀 넘어진 수 */
  hits: number;
}

/** 넘어졌을 때 강아지가 하는 말 */
const WAITING_LINES: readonly string[] = [
  "왜 누워 있어?",
  "안 와?",
  "거기 뭐 있어?",
  "벌써 쉬어?",
  "나 아직 멀었는데",
];

/** hits 번째로 넘어졌을 때 강아지의 한마디 */
export function waitingLine(hits: number): string {
  const before = hits - 1,
    at = Math.max(0, before) % WAITING_LINES.length;
  return WAITING_LINES[at];
}

/** 끝 화면의 한 줄: 어떻게 끌려갔느냐에 따라 다르다 */
export function walkNote({ seconds, meters, hits }: WalkRecord): string {
  const walked = `${Math.round(meters / 10) * 10}m`;
  if (hits >= 8) return `${hits}번 넘어짐. 강아지는 신남`;
  if (hits >= 4) return `산책 ${walked}, 누워서 ${hits}번 쉼`;
  if (seconds < 50 && hits === 0) return `산책 ${walked}, 발이 땅에 안 닿음`;
  if (hits === 0) return `산책 ${walked}, 끌려감 ${walked}`;
  if (hits === 1) return `산책 ${walked}, 못 본 척해 준 것 한 번`;
  return `산책 ${walked}, 넘어진 건 비밀`;
}

/** 끝 화면에서 큰 시간 아래에 쓰는 한 줄: 내 최고 기록(best: 이번 판 전의 최고, 없으면 null)과 견주고 한마디 */
export function bestNote(seconds: number, best: number | null): string {
  const isBest = best === null || seconds < best,
    record = isBest ? "최고 기록!" : `내 최고 ${best.toFixed(1)}초`;
  return `${record} · 집엔 언제 가?`;
}
