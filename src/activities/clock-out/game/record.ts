import { recordText } from "@/lib/game-labels";

// 기록: 이 기기에 남은 내 최고(초, 소수 한 자리)와, 끝 화면에서 그것과 견주는 한 줄. 시간은 결과 화면과 같은 꼴로 적는다("1분 17.3초")

/** 내 최고를 두는 자리 */
const BEST_KEY = "suaci.clock-out.best";

/** 끝 화면의 기록 한 줄. best: 이번 판을 빼고 지금까지의 최고(없으면 null) */
export function recordLine(seconds: number, best: number | null): string {
  if (best === null) return "첫 퇴근 기록";
  const gap = best - seconds;
  if (gap > 0) return `신기록! ${recordText(gap)} 당겼어요`;
  return `내 최고 ${recordText(best)}`;
}

/** 이 기기에 남은 내 최고. 없거나 못 읽으면 null */
export function readBest(): number | null {
  try {
    const text = localStorage.getItem(BEST_KEY),
      kept = Number(text);
    return Number.isFinite(kept) && kept > 0 ? kept : null;
  } catch {
    return null;
  }
}

/** 이번 기록이 더 빠르면 내 최고로 남긴다 */
export function keepBest(seconds: number) {
  const best = readBest();
  if (best !== null && best <= seconds) return;
  try {
    const text = seconds.toFixed(1);
    localStorage.setItem(BEST_KEY, text);
  } catch {
    // 저장이 막힌 브라우저(사생활 보호 모드)에서는 이번 판만 보여 준다
  }
}
