import { pageLocale, say } from "@/lib/game-words";

/** 끝 화면의 퇴근 시각(예: "퇴근 오후 6:04" · "Out at 6:04 PM" · "退勤 18:04") */
export function farewell(now: Date): string {
  const locale = pageLocale();
  const time = now.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
  return say({ ko: "퇴근 {time}", en: "Out at {time}", ja: "退勤 {time}" }, { time });
}
