import type { Rng } from "./rng";
import { pick } from "./rng";
import type { PasserKind } from "./sky";

// 게임이 하는 말. 옥상 돗자리에 같이 누운 친구가 옆에서 하는 말투로, 그 순간에 붙은 짧은 말만

/** 시작 전 안내 한 줄 */
export const TIP = "숨 쉬는 별부터 쭉 이어 봐";

/** 엉뚱한 별을 건드렸을 때 */
const SLIP_WORDS: readonly string[] = ["그 별 아니야", "앗, 다른 별이야", "숨 쉬는 별로!"];
/** 지나가는 것들의 이름 */
const PASSER_NAMES: Readonly<Record<PasserKind, string>> = {
  whale: "고래",
  plane: "비행기",
  cloud: "구름",
  balloon: "풍선",
  meteor: "별똥별",
};

/** 처음 끊겼을 때(봐준다) */
export const FIRST_CUT_WORD = "지나가면 긋자";
/** 긋다가 손을 뗐을 때 */
export const DROP_WORD = "괜찮아, 다시 잡아";
/** 배우는 별자리에서 엉뚱한 별을 건드렸을 때 */
export const NUDGE_WORD = "숨 쉬는 별로 가 봐";
/** 첫 별이 아닌 데를 눌렀을 때, 손끝 별이 아닌 데를 눌렀을 때 */
export const FIRST_WORD = "숨 쉬는 별부터",
  TIP_WORD = "끝 별을 다시 잡아";
/** 굴곡이 바뀌는 별자리(몇 번째인가)에 하는 말 */
export const STAGE_WORDS: Readonly<Record<number, string>> = {
  2: "고래가 지나가면 긋자",
  3: "비행기는 더 빨라",
  4: "풍선도 올라온다",
  5: "별이 흐른다",
  6: "고양이가 노린다",
  7: "별똥별이다! 틈에 그어",
};
/** 고양이가 별을 쳤을 때 */
export const SWAT_WORD = "앗, 고양이가 별을 쳤어";
/** 게이지가 다 차서 유성이 나갔을 때 */
export const DASH_WORD = "유성이다! 한 줄 공짜";
/** 끊겨서 기록에 붙는 시간(시계 옆에 뜬다) · 같은 별자리에서 여러 번 끊겨 지나가는 것이 느려졌을 때 */
export const PENALTY_WORD = "+5초",
  EASE_WORD = "천천히 지나갈게, 다시 해 봐";

/** 엉뚱한 별을 건드렸을 때의 한마디 */
export function slipWord(rng: Rng): string {
  return pick(SLIP_WORDS, rng);
}

/** 선이 끊겼을 때의 한마디 */
export function cutWord(by: PasserKind): string {
  return `앗! ${PASSER_NAMES[by]}에 끊겼어`;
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

/** 그 판의 한 줄: 무엇에 가장 많이 끊겼나. 한 번도 안 끊겼으면 반짝한 수 */
export function roundNote(cutsBy: Partial<Record<PasserKind, number>>, sparks: number): string {
  const kinds = Object.keys(cutsBy) as PasserKind[],
    count = (kind: PasserKind) => cutsBy[kind] ?? 0,
    [worst] = kinds.sort((a, b) => count(b) - count(a));
  if (!worst) return `한 번도 안 끊김 · 반짝 ${sparks}번`;
  return `${PASSER_NAMES[worst]}한테 ${count(worst)}번 끊김 · 반짝 ${sparks}번`;
}

/** 누운 장면과 끝 화면의 한 줄: 이번 판의 사실을 싣는다 — 몇 번 놓쳤나, 한 번도 안 놓쳤으면 기록에 따라 */
export function farewell(seconds: number, slips: number): string {
  if (slips > 0) return `${countWord(slips)} 놓쳤어. 그래도 여덟 개 다 떴다`;
  if (seconds < 60) return "한 번도 안 놓쳤어. 별자리 박사네";
  return "한 번도 안 놓쳤어. 천천히 봐도 예쁘네";
}

/** 누운 장면에서 기록 옆에 붙는 말: 몇 번 끊겼나 */
export function cutsNote(cuts: number): string {
  return cuts > 0 ? `끊김 ${cuts}번` : "안 끊김";
}

/* ─── 내부 ─────────────────────────── */

function countWord(count: number): string {
  const word = COUNTS[count - 1];
  return word ? `${word} 번` : `${count}번`;
}
