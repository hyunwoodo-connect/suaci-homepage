import { pageLocale } from "@/lib/game-words";

/** 끝 화면의 퇴근 시각(예: "오후 6:04" · "6:04 PM" · "18:04") */
export function farewell(now: Date): string {
  const locale = pageLocale();
  return now.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
}
