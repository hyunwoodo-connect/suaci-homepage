import { say } from "@/lib/game-words";
import type { Words } from "@/lib/game-words";

/** 넘어졌을 때 강아지가 말풍선으로 하는 말 */
const WAITING_LINES: readonly Words[] = [
  { ko: "멍!", en: "Woof!", ja: "ワン！" },
  { ko: "빨리 와!", en: "Come on!", ja: "はやく！" },
  { ko: "가자!", en: "Let's go!", ja: "行こう！" },
];

/** hits 번째로 넘어졌을 때 강아지의 한마디 */
export function waitingLine(hits: number): string {
  const before = hits - 1,
    at = Math.max(0, before) % WAITING_LINES.length;
  return say(WAITING_LINES[at]);
}
