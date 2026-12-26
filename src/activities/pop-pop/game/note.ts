/** 깬 판 */
export interface Recap {
  seconds: number;
  /** 고양이를 건드린 횟수 */
  scolds: number;
  /** 한 판에서 가장 길게 이어서 터뜨린 수(판을 넘기면 다시 센다) */
  best: number;
}

/** 끝 화면의 한 줄(걸린 시간 위에 온다): 어떻게 깼든 결국 택배는 잊었다 */
export function farewell(recap: Recap): string {
  const lead = leadOf(recap);
  return `${lead} 뭐 샀더라?`;
}

/* ─── 내부 ─────────────────────────── */

// 앞말: 고양이를 얼마나 건드렸고, 얼마나 빨랐고, 얼마나 줄줄이 터뜨렸나에 따라 다르다
function leadOf({ seconds, scolds, best }: Recap): string {
  if (scolds >= 3) return `고양이한테 ${scolds}번 혼났다.`;
  if (scolds === 0 && seconds < 50) return "손가락에 불이 났다.";
  if (seconds >= 85) return "하나하나 아껴 터뜨렸다.";
  // 첫 판은 누구나 통째로 잇기 쉽다 — 손이 빠른 사람에게만 그 얘기를 한다
  if (best >= 44 && seconds < 65) return `쉬지 않고 ${best}연속.`;
  if (scolds === 0) return "고양이도 안 깨웠다.";
  return "뽁뽁이는 다 터졌다.";
}
