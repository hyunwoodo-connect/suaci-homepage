import type { GoalStyle } from "./round";

// 통 위에 튀는 한마디. 짧게, 옆자리 동료가 하듯이

const NEAR = ["아깝!", "아 거의!", "한 뼘만 더"] as const;
const FAR = ["어디 가", "바닥 결재", "청소는 내일"] as const;

/** 골이 들어갔을 때. 연속 셋부터는 그 수를 외친다 */
export function goalWord(style: GoalStyle, combo: number): string {
  if (style === "bank") return "벽 맞고 쏙?!";
  if (style === "rim") return "림 맞고 쏙";
  if (combo >= 3) return `${combo}연속!`;
  return "쏙!";
}

/** 빗나갔을 때. nth: 이 판에서 몇 번째 빗나감인가(말이 돌아가며 나온다). 바람에 밀려 아깝게 놓치면 바람 탓 */
export function missWord(isNear: boolean, isWindy: boolean, nth: number): string {
  if (isNear && isWindy && nth % 2 === 0) return "바람 탓";
  const lines = isNear ? NEAR : FAR;
  return lines[nth % lines.length];
}
