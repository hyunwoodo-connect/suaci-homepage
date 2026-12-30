import { say } from "@/lib/game-words";

import { DAYS_IN_WEEK, WEEKEND } from "./course";

// 달력의 숫자: 이번 주의 진짜 날짜부터 이어진다

const DAY_MS = 86_400_000;
/** 요일의 글자(월요일부터) */
export const WEEKDAYS = [
  say({ ko: "월", en: "MON", ja: "月" }),
  say({ ko: "화", en: "TUE", ja: "火" }),
  say({ ko: "수", en: "WED", ja: "水" }),
  say({ ko: "목", en: "THU", ja: "木" }),
  say({ ko: "금", en: "FRI", ja: "金" }),
  say({ ko: "토", en: "SAT", ja: "土" }),
  say({ ko: "일", en: "SUN", ja: "日" }),
] as const;

/** 달력에 찍히는 날 */
export interface PrintedDate {
  month: number;
  date: number;
}

/** 이번 주 월요일(그 기기의 날짜) */
export function mondayOf(now: Date): Date {
  const sinceMonday = (now.getDay() + 6) % 7,
    date = now.getDate() - sinceMonday;
  const year = now.getFullYear(),
    month = now.getMonth();
  return new Date(year, month, date, 12);
}

/** 첫 월요일에서 week 주·weekday 요일(0 월 … 6 일) 뒤의 날 */
export function dateOn(monday: Date, week: number, weekday: number): PrintedDate {
  const days = week * 7 + weekday,
    time = monday.getTime() + days * DAY_MS;
  const day = new Date(time);
  return { month: day.getMonth() + 1, date: day.getDate() };
}

/** 칸 하나가 며칠어치인가(주말 섬은 토·일 이틀) */
export function daysOn(weekday: number): number {
  return weekday === WEEKEND ? 7 - DAYS_IN_WEEK + 1 : 1;
}
