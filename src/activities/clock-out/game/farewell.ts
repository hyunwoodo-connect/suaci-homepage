/** 끝 화면의 시각 한 줄: 지금이 몇 시냐에 따라 다른 퇴근이다(예: "오후 6:04 칼퇴") */
export function farewell(now: Date): string {
  const hour = now.getHours(),
    minute = now.getMinutes();
  const half = hour < 12 ? "오전" : "오후",
    shown = hour % 12 === 0 ? 12 : hour % 12,
    padded = String(minute).padStart(2, "0");
  return `${half} ${shown}:${padded} ${kindOf(hour, minute, now.getDay())}`;
}

/* ─── 내부 ─────────────────────────── */

const FRIDAY = 5;

function kindOf(hour: number, minute: number, day: number): string {
  if (hour < 6) return "이건 출근인가 퇴근인가";
  if (hour < 18) return "마음만은 퇴근";
  if (day === FRIDAY) return "금요일 퇴근";
  if (hour === 18 && minute <= 10) return "칼퇴";
  return hour < 20 ? "퇴근" : "야근 탈출";
}
