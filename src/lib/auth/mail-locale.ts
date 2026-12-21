import { hasLocale } from "next-intl";

import { routing, type Locale } from "@/i18n/routing";

/** 인증번호 메일의 언어 — 화면 언어가 사이트가 아는 언어일 때만 싣는다(아니면 서버 기본값) */
export function mailLocaleOf(locale: string): Locale | undefined {
  return hasLocale(routing.locales, locale) ? locale : undefined;
}
