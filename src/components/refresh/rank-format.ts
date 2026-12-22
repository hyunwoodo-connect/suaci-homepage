import type { Ranking } from "@/types";

/** 랭킹 값 표기: 빨리 깬 순서는 `1:23.4`(분:초), 점수는 천 단위 쉼표 */
export function formatRankValue(kind: Ranking["kind"], value: number): string {
  if (kind !== "seconds") return value.toLocaleString("en-US");
  const wholeMinutes = value / 60;
  const minutes = Math.floor(wholeMinutes);
  const rest = value - minutes * 60;
  const seconds = rest.toFixed(1).padStart(4, "0");
  return `${minutes}:${seconds}`;
}
