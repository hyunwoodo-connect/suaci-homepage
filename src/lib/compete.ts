// 경쟁의 판정: 이번 기록을 내 최고와 견주고(나와의 경쟁), 서버가 준 이번 주 순위로 바로 위·아래 사람과 견준다(남과의 경쟁).
// 여기는 판정만 한다 — 말은 lib/game-labels, 그림은 게임 틀(components/game). 순위·이름·남의 기록은 모두 서버가 준 값이고 이 기기에서 지어내지 않는다

import type { MyRank, Ranking } from "@/types";

/** 무엇으로 겨루나: 초(작을수록 위)나 점수(클수록 위) */
export type RecordKind = "seconds" | "score";

/** 이번 판의 기록과, 그 전까지 이 기기에서 가장 좋았던 기록(처음 깼으면 없다) */
export interface PlayRecord {
  kind: RecordKind;
  value: number;
  before?: number;
  /** 게임이 그 판에 있었던 일을 적은 한 줄 */
  note?: string;
}

/** 내 최고와 견준 결과: 처음 · 최고를 깼다(얼마나) · 똑같다 · 못 미쳤다(얼마나) */
export type SelfVerdict =
  | { is: "first" }
  | { is: "best"; gap: number }
  | { is: "tie" }
  | { is: "behind"; gap: number; best: number };

/** 랭킹의 다른 사람 한 줄(서버가 준 이름·기록·등수) */
export interface Rival {
  rank: number;
  name: string;
  value: number;
}

/** 이번 주 내 자리 */
export interface Standing {
  kind: RecordKind;
  /** 이번 주 내 가장 좋은 기록(이번 판의 기록과 다를 수 있다) */
  value: number;
  /** 등수. 1,000위 밖이면 없다 */
  rank?: number;
  above?: Rival;
  below?: Rival;
  /** 이번 판으로 넘은 사람(지금 바로 뒤) */
  passed?: Rival;
  /** 바로 위 사람까지 남은 차이 */
  gap?: number;
}

/** 시작 화면에 걸 "넘을 기록": 바로 위 사람 · 1위를 지키는 중 · (내 순위가 없으면) 이번 주 1위 */
export type Target =
  | { is: "chase"; kind: RecordKind; rival: Rival }
  | { is: "defend" }
  | { is: "top"; kind: RecordKind; rival: Rival };

/** 두 기록의 차이(늘 0 이상). 초는 0.1초로, 점수는 정수로 맞춘다 — 49.4 − 47.2 가 2.1999… 로 보이지 않게 */
export function gapBetween(kind: RecordKind, a: number, b: number): number {
  const signed = a - b;
  const diff = Math.abs(signed);
  if (kind === "score") return Math.round(diff);
  const tenths = diff * 10;
  return Math.round(tenths) / 10;
}

/** 이번 기록을 내 최고와 견준다 */
export function judgeSelf({ kind, value, before }: PlayRecord): SelfVerdict {
  if (before === undefined) return { is: "first" };
  const gap = gapBetween(kind, value, before);
  if (gap === 0) return { is: "tie" };
  return isBetter(kind, value, before) ? { is: "best", gap } : { is: "behind", gap, best: before };
}

/**
 * 판 전의 내 순위(before)와 판 뒤의 내 순위(after)로 이번 주 내 자리를 읽는다.
 * before 가 undefined 면 묻지 못한 것이라 "넘었다"고 말하지 않는다. 순위가 없는 판(랭킹 없는 놀거리·가려진 기록·기록 없음)은 null
 */
export function judgeStanding(
  before: MyRank | null | undefined,
  after: MyRank | null,
): Standing | null {
  if (!after || after.kind === "none" || after.value === undefined || after.isHidden) return null;
  const { kind, value, rank, above, below } = after;
  const standing: Standing = { kind, value };
  if (rank === undefined) return standing;
  standing.rank = rank;
  if (above) {
    standing.above = above;
    standing.gap = gapBetween(kind, value, above.value);
  }
  if (below) standing.below = below;
  if (below && hasClimbed(before, after)) standing.passed = below;
  return standing;
}

/** 시작 화면의 넘을 기록. 랭킹이 없는 놀거리거나 아직 아무도 없으면 null */
export function pickTarget(
  mine: MyRank | null | undefined,
  ranking: Ranking | null,
): Target | null {
  if (mine && mine.kind !== "none" && mine.rank !== undefined && !mine.isHidden) {
    if (mine.above) return { is: "chase", kind: mine.kind, rival: mine.above };
    if (mine.rank === 1) return { is: "defend" };
  }
  if (!ranking || ranking.kind === "none" || ranking.rows.length === 0) return null;
  const [top] = ranking.rows;
  const rival = { rank: top.rank, name: top.name, value: top.value };
  return { is: "top", kind: ranking.kind, rival };
}

/* ─── 내부 ─────────────────────────── */

// a 가 b 보다 좋은 기록인가
function isBetter(kind: RecordKind, a: number, b: number): boolean {
  return kind === "score" ? a > b : a < b;
}

// 이번 판으로 올라섰나: 판 전에는 기록이 없었거나(1,000위 밖 포함) 등수가 더 뒤였고, 기록도 좋아졌다
function hasClimbed(before: MyRank | null | undefined, after: MyRank): boolean {
  if (!before || before.kind === "none" || after.kind === "none") return false;
  if (after.rank === undefined || after.value === undefined) return false;
  if (before.value === undefined) return true;
  if (!isBetter(after.kind, after.value, before.value)) return false;
  return before.rank === undefined || after.rank < before.rank;
}
