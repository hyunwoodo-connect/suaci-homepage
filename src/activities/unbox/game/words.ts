import { say } from "@/lib/game-words";

import { CAT_BOX, FRAGILE_FROM, LAST } from "./tapes";

// 게임 안의 말. 판정은 게임 용어로, 할 일만 한 줄로 알린다

/** 조작 안내 한 줄 */
export const TIP = say({
  ko: "손 표시에서 깃발까지 쭉 그어요",
  en: "Slice from the hand to the flag",
  ja: "手のマークから旗まで切る",
});
/** 파손주의 스티커를 그었거나 "살살" 구간(빗금)을 빨리 그었을 때 */
export const STICKER_SLIP = say({
    ko: "스티커는 피해요!",
    en: "Not the sticker!",
    ja: "シールはよけて！",
  }),
  RUSH_SLIP = say({ ko: "빗금은 천천히!", en: "Slow on the stripes!", ja: "しま模様はゆっくり！" });
/** 스티커 앞의 고리에 못 미쳐 손을 뗐을 때 */
export const RING_TIP = say({ ko: "동그라미까지!", en: "Reach the ring!", ja: "丸まで！" });
/** 엉뚱한 데서 그었을 때 처음 자리에 뜨는 말 */
export const HERE = "START";
/** 고양이에 막혔을 때 아바타가 하는 말 */
export const CAT_WORD = say({ ko: "비켜 줘!", en: "Move, please!", ja: "どいて！" });
/** 삐끗했을 때 */
export const SLIP_WORD = "MISS";

/** 새 상자가 놓일 때의 한 줄(index: 그 상자의 차례, 0부터). 판이 바뀌는 상자에서만 알린다 */
export function boxWord(index: number): string | null {
  if (index === CAT_BOX)
    return say({ ko: "고양이 조심!", en: "Look out, a cat!", ja: "猫に注意！" });
  if (index === FRAGILE_FROM)
    return say({ ko: "빗금은 천천히!", en: "Slow on the stripes!", ja: "しま模様はゆっくり！" });
  if (index === LAST)
    return say({
      ko: "스티커 앞에서 손을 떼고 넘어가요",
      en: "Lift off to skip the sticker",
      ja: "シールの前で指を離して越える",
    });
  return null;
}
