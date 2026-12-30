import type { Ranking } from "@/types";

/** 랭킹 값 표기: 빨리 깬 순서는 `1:23.4`(분:초), 점수는 천 단위 쉼표 */
export function formatRankValue(kind: Ranking["kind"], value: number): string {
  if (kind !== "seconds") return value.toLocaleString("en-US");
  // 먼저 0.1초로 맞춘 뒤에 나눈다 — 59.96 이 0:60.0 이 되지 않게
  const scaled = value * 10;
  const tenths = Math.round(scaled);
  const inMinute = tenths % 600;
  const minutes = (tenths - inMinute) / 600;
  const rest = inMinute / 10;
  const seconds = rest.toFixed(1).padStart(4, "0");
  return `${minutes}:${seconds}`;
}
