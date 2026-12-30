import type { GoalStyle } from "./round";

// 통 위에 튀는 판정. 어느 언어에서나 읽는 게임 용어로만 적는다

/** 골이 들어갔을 때. 연속 셋부터는 그 수를 보인다 */
export function goalWord(style: GoalStyle, combo: number): string {
  if (style === "bank") return "BANK SHOT!";
  if (style === "rim") return "RIM IN!";
  return combo >= 3 ? `COMBO ×${combo}` : "NICE!";
}

/** 빗나갔을 때 */
export function missWord(isNear: boolean): string {
  return isNear ? "SO CLOSE!" : "MISS";
}
