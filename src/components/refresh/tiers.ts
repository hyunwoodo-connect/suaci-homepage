import type { Rarity } from "@/lib/avatar/rarity";
import type { LuckyTier } from "@/types";

/** 뽑기의 등급 → 옷의 등급(포인트는 등급 없는 칸의 모습) */
export const TIER_RARITY: Readonly<Record<LuckyTier, Rarity>> = {
  points: "basic",
  rare: "rare",
  epic: "epic",
  legend: "legend",
};

/** 등급의 이름 — 어느 언어에서나 같다 */
export const TIER_NAMES: Readonly<Record<LuckyTier, string>> = {
  points: "POINT",
  rare: "RARE",
  epic: "EPIC",
  legend: "LEGEND",
};

/** 등급의 색(캡슐·딱지) */
export const TIER_COLORS: Readonly<Record<LuckyTier, string>> = {
  points: "linear-gradient(#fff6b8,#ffcf3a)",
  rare: "linear-gradient(#c4eaff,#5cb8fb)",
  epic: "linear-gradient(#e6bdff,#a55cf5)",
  legend: "linear-gradient(120deg,#ffe36b,#ff9fd3 40%,#a996ff 70%,#76ecd0)",
};
