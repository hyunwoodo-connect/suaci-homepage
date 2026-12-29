import type { SlipCause } from "./round";
import { CAT_BOX, FRAGILE_FROM, GOAL, LAST } from "./tapes";

// 게임 안의 말. 택배 뜯다가 혼잣말로 나올 법한 짧은 말만 쓴다

/** 조작 안내 한 줄 */
export const TIP = "손 그림에서 깃발까지 쭉 그어요";

/** 첫 상자 위의 한마디 — 무슨 일인지(택배가 쌓여 있다)를 말해 준다 */
export const OPENING = `문 앞에 ${GOAL}개 와 있네`;

/** 파손주의 스티커를 그어 버렸을 때의 한마디 */
export const STICKER_SLIP = "파손주의라니까";

/** "살살" 구간(빗금)을 빨리 그어 버렸을 때의 한마디 */
export const RUSH_SLIP = "쨍그랑, 빗금은 살살";

/** 스티커 앞의 고리에 못 미쳐 손을 뗐을 때의 한마디 */
export const RING_TIP = "고리까지 가서 떼";

/** 엉뚱한 데서 그었을 때 처음 자리에 뜨는 말 */
export const HERE = "여기서부터!";
/** 고양이에 막혔을 때의 한마디 */
export const CAT_WORD = "나비야, 좀 비켜 봐";
/** 긋는 도중에 고양이가 다시 뛰어들었을 때의 한마디 */
export const CAT_AGAIN_WORD = "야, 또 너야?";

const SLIPS: readonly string[] = ["선 밖!", "앗 박스 긁었다", "아 삐끗", "손 미끄러짐"];

/** 삐끗했을 때의 한마디(count: 이 판에서 몇 번째 삐끗인가, 1부터) — 같은 말이 연달아 나오지 않게 돌려 쓴다 */
export function slipWord(count: number): string {
  return SLIPS[(count - 1) % SLIPS.length];
}

/** 새 상자가 놓일 때의 한마디(index: 그 상자의 차례, 0부터). 판이 바뀌는 상자에서만 말한다 */
export function boxWord(index: number): string | null {
  if (index === CAT_BOX) return "어, 고양이가 앉았네";
  if (index === FRAGILE_FROM) return "빗금은 유리야, 거긴 살살";
  if (index === LAST) return "마지막은 파손주의네, 손 떼고 넘자";
  return null;
}

const WHERE: Record<SlipCause, string> = { edge: "", rush: ", 빗금에서", sticker: ", 딱지 위에서" };

/** 끝 화면의 한 줄 — 이번 판에 있었던 일을 그대로 말한다(slips: 삐끗한 수 · slipsBy: 상자마다 삐끗한 수 · causesBy: 상자마다 마지막 까닭).
 * "거기만 아니었으면"이 떠오르게 가장 많이 삐끗한 상자를 짚는다 */
export function punchline(
  slips: number,
  slipsBy: readonly number[],
  causesBy: readonly SlipCause[] = [],
): string {
  if (slips === 0) return "한 번도 안 긁음, 손이 칼이네";
  const counts = Object.values(slipsBy),
    most = Math.max(...counts),
    at = slipsBy.indexOf(most),
    box = at + 1,
    where = WHERE[causesBy[at] ?? "edge"];
  if (slips === 1) return `${box}번 상자에서 삐끗 딱 1번${where}`;
  if (most === slips) return `${box}번 상자에서만 삐끗 ${slips}번`;
  return `삐끗 ${slips}번, ${box}번 상자에서 ${most}번`;
}
