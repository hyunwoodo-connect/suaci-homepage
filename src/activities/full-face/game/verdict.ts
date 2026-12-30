import { say } from "@/lib/game-words";

/** 이보다 높으면 잘한 판이다 · 이보다 높으면 무난한 판이다 */
const GOOD_SCORE = 85,
  FINE_SCORE = 65;

/** 완성한 얼굴을 보고 손님이 말풍선으로 하는 말. hasAvoided: 하지 말라는 것을 발랐나 */
export function verdictOf(score: number, hasAvoided: boolean): string {
  if (hasAvoided)
    return say({
      ko: "그건 빼 달라고 했는데요…",
      en: "I asked you to skip that…",
      ja: "なしでってお願いしたのに…",
    });
  if (score >= GOOD_SCORE)
    return say({ ko: "너무 마음에 들어요!", en: "I love it!", ja: "すごく気に入りました！" });
  if (score >= FINE_SCORE)
    return say({ ko: "좋아요, 고마워요!", en: "Nice, thank you!", ja: "いい感じ、ありがとう！" });
  return say({
    ko: "음… 다음엔 더 잘 부탁해요.",
    en: "Hmm… better luck next time.",
    ja: "うーん…次に期待してます。",
  });
}
