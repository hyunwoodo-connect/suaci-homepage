/** 깬 판 */
export interface Feast {
  seconds: number;
  /** 흘린 스쿱의 수 */
  spilled: number;
  /** 가장 길게 이어서 딱 맞힌 수 */
  best: number;
}

/** 끝 화면의 한 줄: 얼마나 흘렸고 얼마나 딱 맞혔나에 따라 다르다 */
export function farewell({ seconds, spilled, best }: Feast): string {
  if (spilled === 0) return best >= 8 ? "이 집 사장님이세요?" : "한 방울도 안 흘렸네";
  if (spilled === 1) return "하나는 바닥이 먹었어";
  if (spilled >= 12) return `쌓은 건 20개, 바닥이 먹은 건 ${spilled}개`;
  if (seconds >= 120) return "좀 녹았는데 그게 또 맛이지";
  if (spilled >= 6) return "신발은 이따 닦자";
  return "이 정도면 1인분이지";
}
