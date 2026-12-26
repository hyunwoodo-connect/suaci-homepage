/** 깬 판 */
export interface Recap {
  seconds: number;
  /** 고양이를 건드린 횟수 */
  scolds: number;
  /** 가장 길게 이어서 터뜨린 수 */
  best: number;
}

/** 끝 화면의 한 줄: 고양이를 얼마나 건드렸고 얼마나 줄줄이 터뜨렸나에 따라 다르다. 큰 글 "뭐 샀더라?" 앞에 온다 */
export function farewell({ seconds, scolds, best }: Recap): string {
  if (scolds >= 4) return `고양이한테 ${scolds}번 혼났는데`;
  if (scolds === 0 && seconds < 50) return "손가락에 불은 났는데";
  if (best >= 40) return `쉬지 않고 ${best}연속. 그런데`;
  if (seconds >= 110) return "아껴 가며 다 터뜨렸는데";
  if (scolds === 0) return "고양이도 안 깨웠는데";
  return "뽁뽁이는 다 터졌는데";
}
