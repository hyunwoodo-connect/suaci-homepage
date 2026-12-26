/** 끝 화면이 돌아볼 한 판의 숫자 */
export interface Recap {
  mistakes: number;
  /** 고양이째 버리려 한 수 */
  scares: number;
  bestCombo: number;
  sorted: number;
}

/** 이만큼 이어 맞히면 자랑할 만하다 */
const LONG_COMBO = 20;
/** 이만큼 틀리면 통이 고생했다 */
const MANY_MISTAKES = 6;

/** 끝 화면의 한 줄: 이 판에서 가장 이야깃거리가 되는 것 하나. 어느 줄이든 택배는 또 온다 */
export function recapLine({ mistakes, scares, bestCombo, sorted }: Recap): string {
  if (scares >= 2) return `고양이를 ${scares}번 버릴 뻔했지만, 다 비웠다`;
  if (mistakes === 0) return "하나도 안 틀렸다. 근데 택배가 또 왔다";
  if (scares === 1) return "고양이는 재활용이 아니었다";
  if (mistakes >= MANY_MISTAKES) return `통이 ${mistakes}번 뱉었지만, 다 비웠다`;
  if (bestCombo >= LONG_COMBO) return `${bestCombo}개를 연달아 휙휙. 근데 택배가 또 왔다`;
  return `${sorted}개 다 비웠다. 근데 택배가 또 왔다`;
}
