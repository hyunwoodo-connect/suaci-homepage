import { say } from "@/lib/game-words";

// 게임 안의 말. 판정은 게임 용어로, 아바타가 하는 말은 말풍선으로만 한다

/** 처음 한 줄 안내 */
export const TIP = say({
  ko: "같은 무늬 두 짝을 차례로 눌러요",
  en: "Tap two socks with the same pattern",
  ja: "同じ柄のくつ下を2つタップ",
});
/** 짝이 맞았다 · 이어서 맞았다(뒤에 수가 붙는다) · 틀렸다 */
export const PAIR_WORD = "MATCH!",
  COMBO_WORD = "COMBO ×",
  MISS_WORD = "MISS";
/** 고양이가 서랍에서 한 켤레를 도로 꺼냈을 때 */
export const STEAL_WORD = say({ ko: "야, 내놔!", en: "Hey, give it back!", ja: "こら、返して！" });
/** 마지막 한 짝의 짝이 바닥에 없을 때 */
export const LOST_WORD = say({
  ko: "한 짝 어디 갔지?",
  en: "Where's the other one?",
  ja: "もう片方どこ？",
});
/** 내 발에 있었다 */
export const FOOT_WORD = say({
  ko: "내가 신고 있었네!",
  en: "I was wearing it!",
  ja: "はいてた！",
});
