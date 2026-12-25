/** 산책 한 판의 기록 */
export interface WalkRecord {
  seconds: number;
  meters: number;
  /** 부딪혀 넘어진 수 */
  hits: number;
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
