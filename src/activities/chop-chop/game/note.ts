// 끝 화면의 한 줄: 이번 판이 어땠는지에 따라 달라진다(기록 숫자는 그 아래 큰 글자가 말한다)

/** 한 줄을 고르는 데 보는 것 */
export interface Recap {
  /** 도끼가 박힌 수·다람쥐에게 뺏긴 수·가장 길게 이어 쪼갠 수 */
  stucks: number;
  stolen: number;
  bestCombo: number;
}

/** 다람쥐에게 이만큼 뺏겼으면·이만큼 박혔으면·이만큼 이어 쪼갰으면 그 이야기를 한다 */
const MANY_STOLEN = 2,
  MANY_STUCKS = 5,
  LONG_COMBO = 20;

/** 끝 화면의 한 줄 */
export function endingNote({ stucks, stolen, bestCombo }: Recap): string {
  if (stucks === 0 && stolen === 0) return "잡생각까지 다 팼다";
  if (stolen >= MANY_STOLEN) return "다람쥐도 월동 준비 끝";
  if (stucks >= MANY_STUCKS) return "도끼가 옹이를 좋아해";
  if (bestCombo >= LONG_COMBO) return "오늘 박자 좀 탔다";
  return "이제 멍만 때리면 됨";
}
