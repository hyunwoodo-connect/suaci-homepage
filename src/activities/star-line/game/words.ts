import type { Rng } from "./rng";
import { pick } from "./rng";
import type { Slip } from "./round";

// 게임이 하는 말. 옥상 돗자리에 같이 누운 친구가 옆에서 하는 말투로, 그 순간에 붙은 짧은 말만

/** 시작 전 안내 한 줄 */
export const TIP = "숨 쉬는 별부터, 손 떼지 말고 이어 봐";

/** 손을 놓쳤을 때 */
const SLIP_WORDS: Readonly<Record<Slip, readonly string[]>> = {
  star: ["그 별은 아직이야", "어 순서가 아니야", "숨 쉬는 별로 가야지"],
  plane: ["그건 비행기야", "아 비행기 불빛이었네", "깜빡이는 건 비행기야"],
};

/** 긋다가 손을 뗐을 때(한 줄이 풀린다) */
export const DROP_WORD = "손 떼면 한 줄 풀려";
/** 배우는 별자리에서 손을 뗐을 때 */
export const RESUME_WORD = "괜찮아, 손끝 별에서 이어 그어";
/** 배우는 별자리에서 엉뚱한 별을 건드렸을 때 */
export const NUDGE_WORD = "숨 쉬는 별로 가 봐";
/** 첫 별이 아닌 데를 눌렀을 때, 손끝 별이 아닌 데를 눌렀을 때 */
export const FIRST_WORD = "숨 쉬는 별부터 눌러",
  TIP_WORD = "손끝이 걸린 별을 다시 잡아";
/** 굴곡이 바뀔 때: 벌이 생긴다 · 비행기 · 구름 · 흐르는 별 */
export const COST_WORD = "이제 엉뚱한 별 건드리면 한 줄 풀려",
  PLANE_WORD = "깜빡이는 건 비행기야. 피해 가",
  CLOUD_WORD = "구름고래 뒤에도 별은 있어",
  DRIFT_WORD = "밤이 깊어서 별이 흐른다";
/** 별똥별을 잡았을 때 */
export const COMET_WORD = "별똥별! 한 줄 공짜";
/** 연달아 이어 별이 밝아졌을 때 */
export const BRIGHT_WORD = "쭉쭉 간다, 별이 밝아졌어";

/** 손을 놓쳤을 때의 한마디 */
export function slipWord(why: Slip, rng: Rng): string {
  return pick(SLIP_WORDS[why], rng);
}

/** 별자리를 다 그렸을 때의 한마디 */
export function namedWord(name: string, isClean: boolean): string {
  return isClean ? `한 번에! ${name} 떴다` : `${name} 떴다`;
}

/** 수를 세는 말(열까지) */
const COUNTS: readonly string[] = [
  "한",
  "두",
  "세",
  "네",
  "다섯",
  "여섯",
  "일곱",
  "여덟",
  "아홉",
  "열",
];

/** 끝 화면의 한 줄: 이번 판의 사실을 싣는다 — 몇 번 놓쳤나, 한 번도 안 놓쳤으면 기록에 따라 */
export function farewell(seconds: number, slips: number): string {
  if (slips > 0) return `${countWord(slips)} 놓쳤어. 그래도 다 떴다, 이제 눕자`;
  if (seconds < 60) return "한 번도 안 놓쳤어. 별자리 박사네";
  return "한 번도 안 놓쳤어. 이제 눕자";
}

/* ─── 내부 ─────────────────────────── */

function countWord(count: number): string {
  const word = COUNTS[count - 1];
  return word ? `${word} 번` : `${count}번`;
}
