import { GOAL, LAST, THIN_FROM, WOUND_FROM } from "./tapes";

// 게임 안의 말. 택배 뜯다가 혼잣말로 나올 법한 짧은 말만 쓴다

/** 조작 안내 한 줄 */
export const TIP = "테이프 따라 쭉 그어요";

/** 첫 상자 위의 한마디 — 무슨 일인지(택배가 쌓여 있다)를 말해 준다 */
export const OPENING = `문 앞에 ${GOAL}개 와 있네`;

/** 파손주의 스티커를 그어 버렸을 때의 한마디 */
export const STICKER_SLIP = "파손주의라니까";

const SLIPS: readonly string[] = ["아 삐끗", "앗 박스 긁었다", "아 다시", "손 미끄러짐"];

/** 삐끗했을 때의 한마디(count: 이 판에서 몇 번째 삐끗인가, 1부터) — 같은 말이 연달아 나오지 않게 돌려 쓴다 */
export function slipWord(count: number): string {
  return SLIPS[(count - 1) % SLIPS.length];
}

/** 새 상자가 놓일 때의 한마디(index: 그 상자의 차례, 0부터). 판이 바뀌는 상자에서만 말한다 */
export function boxWord(index: number): string | null {
  if (index === THIN_FROM) return "이건 테이프가 왜 이렇게 얇아";
  if (index === WOUND_FROM) return "누가 이렇게 칭칭 감았어";
  if (index === LAST) return "마지막은 파손주의네, 떼고 넘자";
  return null;
}

/** 끝 화면의 한 줄(slips: 이 판에서 삐끗한 수) */
export function punchline(slips: number): string {
  if (slips === 0) return "한 번도 안 긁음, 손이 칼이네";
  if (slips >= 6) return "박스는 너덜너덜, 물건은 멀쩡";
  return "다 뜯었다, 박스는 내일 버리자";
}
