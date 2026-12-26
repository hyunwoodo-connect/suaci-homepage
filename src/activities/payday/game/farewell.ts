/** 한 판의 뒷이야기: 고지서를 맞은 수·가장 길게 이어 받은 수 */
export interface Payday {
  hits: number;
  best: number;
}

/** 끝 화면의 한 줄: 어떻게 모았든 결국 텅 빈 통장(텅장)이다 — 얼마나 애써 모았는지에 따라 말이 다르다.
 * 걸린 시간은 그 아래 큰 글씨가 말하므로 여기서는 말하지 않는다(좁은 화면에서도 한 줄에 들게 짧게) */
export function farewell({ hits, best }: Payday): string {
  if (hits === 0) return "한 장도 안 맞았는데, 텅장";
  if (hits >= 6) return `고지서 ${hits}장을 맞고 모았는데, 텅장`;
  if (best >= 60) return `${best}개를 내리 받았는데, 텅장`;
  return "월급은 스쳐 갈 뿐, 텅장";
}
