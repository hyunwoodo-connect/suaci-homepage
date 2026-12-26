/** 끝 화면이 돌아볼 한 판의 숫자 */
export interface Recap {
  throws: number;
  misses: number;
  bestCombo: number;
  catHits: number;
}

/** 이만큼 연달아 넣으면 자랑할 만하다 */
const LONG_COMBO = 5;
/** 이만큼 흘리면 바닥이 하얗다 */
const MESSY = 12;

/** 끝 화면의 한 줄: 이 판에서 가장 이야깃거리가 되는 것 하나. 큰 글 '반려를 반려' 앞에 붙는다 */
export function recapLine({ throws, misses, bestCombo, catHits }: Recap): string {
  if (misses === 0) return "한 장도 안 흘리고";
  if (catHits >= 2) return `고양이를 ${catHits}번 맞히긴 했지만`;
  if (bestCombo >= LONG_COMBO) return `${bestCombo}장 연속으로 쏙쏙쏙`;
  if (misses >= MESSY) return `바닥에 ${misses}장 흘리긴 했지만`;
  return `${throws}장 던진 끝에`;
}
