/** 한 판의 뒷이야기: 걸린 시간(초)·고지서를 맞은 수·가장 길게 이어 받은 수 */
export interface Payday {
  seconds: number;
  hits: number;
  best: number;
}

/** 끝 화면의 한 줄: 어떻게 모았든 결국 빠져나간다 — 얼마나 애써 모았는지에 따라 말이 다르다(좁은 화면에서도 한 줄에 들게 짧게) */
export function farewell({ seconds, hits, best }: Payday): string {
  const took = `${seconds.toFixed(1)}초`;
  if (hits === 0) return `${took}. 한 장도 안 맞았는데요`;
  if (hits >= 8) return `${took}. 고지서 ${hits}장을 맞고도요`;
  if (best >= 40) return `${took}. ${best}개를 내리 받았는데요`;
  if (seconds < 50) return `${took} 모아서 3초 만에 나갔어요`;
  return `모으는 데 ${took}, 나가는 데 3초`;
}
