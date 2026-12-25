import type { Round } from "./round";

// 게임이 하는 말. 짧게, 친구가 옆에서 하듯이

/** 떨어졌을 때의 한마디 — 닿으려던 요일마다 다르다(0 월 … 5 주말) */
const FALLS = [
  "월요일에 잠겼다",
  "다시 월요일",
  "수요일은 꿈이었나 봐",
  "목요일인 줄 알았지?",
  "금요일을 놓치다니",
  "주말이 코앞이었는데",
] as const;

/** 끝 화면의 한 줄 — 오늘 요일마다 다르다(0 일 … 6 토) */
const ENDINGS = [
  "내일 얘기는 하지 말자",
  "오늘 월요일인 건 비밀",
  "달력은 아직 화요일이래",
  "오늘 수요일인 건 못 본 걸로",
  "진짜 주말까지 하루만 모른 척",
  "금요일이니까 반은 맞았어",
  "오늘은 진짜로 주말",
] as const;

/** 주말에 닿을 때마다 */
const WEEKENDS = ["주말!", "또 주말!", "주말 하나 더!", "다 모았다!"] as const;

/** 떨어지며 하는 말 */
export function fallLine(weekday: number): string {
  return FALLS[weekday] ?? FALLS[1];
}

/** 끝 화면의 한 줄. 월요일을 하나도 안 밟고 왔으면 그걸 알아준다 */
export function endingNote(now: Date, { skipped, goal }: Pick<Round, "skipped" | "goal">): string {
  if (skipped >= goal - 1) return "월요일 세 번 다 못 본 척했다";
  return ENDINGS[now.getDay()];
}

/** 연달아 한가운데에 닿았을 때 */
export function perfectLine(combo: number): string {
  const length = combo + 1;
  return "딱!".padStart(length, "딱");
}

/** 주말에 닿았을 때(n: 몇 번째) */
export function weekendLine(n: number): string {
  return WEEKENDS[n - 1] ?? "주말 하나 더!";
}
