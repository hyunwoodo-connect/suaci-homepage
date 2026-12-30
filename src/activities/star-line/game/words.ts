import { say } from "@/lib/game-words";

// 게임 안의 말. 판정은 게임 용어로, 새로 나오는 것과 할 일만 한 줄로 알린다

/** 시작 전 안내 한 줄 */
export const TIP = say({
  ko: "반짝이는 별부터 이어요",
  en: "Start from the twinkling star",
  ja: "またたく星からつなぐ",
});
/** 처음 끊겼을 때(봐준다) */
export const FIRST_CUT_WORD = say({
  ko: "지나간 다음에 이어요",
  en: "Wait for it to pass",
  ja: "通りすぎてからつなぐ",
});
/** 긋다가 손을 뗐을 때 · 손끝 별이 아닌 데를 눌렀을 때 */
export const DROP_WORD = say({
    ko: "마지막 별부터 다시",
    en: "Pick up from the last star",
    ja: "最後の星からもう一度",
  }),
  TIP_WORD = DROP_WORD;
/** 엉뚱한 별을 건드렸을 때 */
export const SLIP_WORD = "MISS";
/** 배우는 별자리에서 엉뚱한 별을 건드렸을 때 · 첫 별이 아닌 데를 눌렀을 때 */
export const NUDGE_WORD = say({
    ko: "반짝이는 별로!",
    en: "To the twinkling star!",
    ja: "またたく星へ！",
  }),
  FIRST_WORD = TIP;
/** 새것이 나오는 별자리(몇 번째인가)에 하는 말 */
export const STAGE_WORDS: Readonly<Record<number, string>> = {
  2: say({ ko: "고래 조심!", en: "Watch the whale!", ja: "クジラに注意！" }),
  3: say({ ko: "비행기 조심!", en: "Watch the plane!", ja: "飛行機に注意！" }),
  4: say({ ko: "풍선 조심!", en: "Watch the balloon!", ja: "風船に注意！" }),
  5: say({ ko: "별이 움직여요", en: "The stars are moving", ja: "星が動くよ" }),
  6: say({ ko: "고양이 조심!", en: "Watch the cat!", ja: "猫に注意！" }),
  7: say({ ko: "별똥별 조심!", en: "Watch the meteors!", ja: "流れ星に注意！" }),
};
/** 고양이가 별을 쳤을 때 */
export const SWAT_WORD = "!";
/** 게이지가 다 차서 유성이 나갔을 때(한 줄을 그어 준다) */
export const DASH_WORD = "BONUS!";
/** 끊겨서 기록에 붙는 시간(시계 옆에 뜬다) · 같은 별자리에서 여러 번 끊겨 지나가는 것이 느려졌을 때 */
export const PENALTY_WORD = "+5",
  EASE_WORD = "SLOW DOWN";
/** 선이 끊겼을 때 */
export const CUT_WORD = "CUT!";

/** 별자리를 다 그렸을 때: 이름과, 한 번에 그었으면 PERFECT */
export function namedWord(name: string, isClean: boolean): string {
  return isClean ? `${name} · PERFECT!` : name;
}
