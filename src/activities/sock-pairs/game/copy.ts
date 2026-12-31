import { say } from "@/lib/game-words";

// 게임 안의 말. 판정은 게임 용어로, 아바타가 하는 말은 말풍선으로만 한다

/** 처음 한 줄 안내 */
export const TIP = say({
  ko: "같은 무늬 양말을 잡아당겨요",
  en: "Pull out the matching sock",
  ja: "同じ柄のくつ下を引っぱる",
});
/** 한 짝을 들고 처음 하는 말 */
export const OPENING_WORD = say({
  ko: "한 짝 어디 갔지?",
  en: "Where's the other one?",
  ja: "もう片方どこ？",
});
/** 찾았을 때 */
export const FOUND_WORD = say({ ko: "찾았다!", en: "Found it!", ja: "あった！" });
/** 처음 버틸 때 한 번 */
export const HOLD_WORD = say({
  ko: "PULL!에 확 당기자",
  en: "Yank on PULL!",
  ja: "PULL!で一気に！",
});
/** 저쪽이 힘을 주고 있다(당기면 놓친다) · 풀렸다(지금 당긴다) */
export const WAIT_SIGN = "HOLD",
  PULL_SIGN = "PULL!";
/** 헛당겼을 때: 아직 안 풀렸는데 당겼다 · 풀렸다가 막 다시 붙든 참에 당겼다 */
export const EARLY_WORD = "TOO EARLY",
  LATE_WORD = "TOO LATE";
/** 놓쳤거나 다른 무늬를 꺼냈을 때 */
export const SLIP_WORD = "MISS",
  JUNK_WORD = say({ ko: "이거 아닌데", en: "Not this one", ja: "これじゃない" });
/** 고양이가 서랍에서 한 켤레를 꺼내거나 짝을 물고 버틸 때 */
export const CHASE_WORD = say({ ko: "야, 내놔!", en: "Hey, give it back!", ja: "こら、返して！" });
/** 고양이를 붙잡았을 때 */
export const CAUGHT_WORD = say({ ko: "잡았다!", en: "Got you!", ja: "つかまえた！" });
/** 마지막 한 짝이 어디에도 없을 때 */
export const LOST_WORD = say({ ko: "한 짝이 없네?", en: "One's missing?", ja: "片方ない？" });
/** 내 발에 있었다(잡았을 때), 끝내 벗겼다 */
export const FOOT_WORD = say({
    ko: "내가 신고 있었네!",
    en: "I was wearing it!",
    ja: "はいてた！",
  }),
  OFF_WORD = "CLEAR!";
