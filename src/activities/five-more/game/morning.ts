// 이야기의 시각: 알람 하나를 끌 때마다 5분씩 더 잔다. 방의 디지털시계와 끝 화면의 한 줄

/** 첫 알람이 울리는 시각(분) */
const FIRST_MINUTE = 6 * 60 + 55;
/** 알람 하나에 더 자는 시간(분) — 게임의 이름 */
const NAP_MINUTES = 5;
const DAY_MINUTES = 24 * 60;

/** 알람을 count 개 끈 뒤 방의 시계(6:55, 7:00 …) */
export function clockFace(count: number): string {
  const total = (FIRST_MINUTE + count * NAP_MINUTES) % DAY_MINUTES;
  const minute = total % 60,
    hour = (total - minute) / 60,
    padded = String(minute).padStart(2, "0");
  return `${hour}:${padded}`;
}

/** 끝 화면의 한 줄: 노는 지금이 언제냐에 따라 다르다 */
export function goodMorning(now: Date): string {
  const hour = now.getHours();
  if (now.getDay() === SUNDAY && hour >= 5 && hour < 21) return "심지어 진짜로";
  if (hour < 5) return "지금은 새벽, 5분 말고 5시간 자";
  if (hour < 10) return "진짜 알람은 껐고?";
  if (hour < 14) return "알람 서른 개를 껐는데";
  if (hour < 18) return "낮잠도 5분만";
  if (hour < 22) return "내일 알람도 서른 개";
  return "이제 진짜로 자";
}

/* ─── 내부 ─────────────────────────── */

const SUNDAY = 0;
