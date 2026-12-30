import { cookies, headers } from "next/headers";

import type { Locale } from "@/i18n/routing";
import { gateLocale } from "@/lib/site-lock";

/**
 * 게임 페이지의 언어. 주소에 언어가 없어(QR·미리보기 링크가 하나) 사이트가 기억한 언어(NEXT_LOCALE), 없으면 브라우저 언어로 고른다
 */
export async function gameLocale(): Promise<Locale> {
  const jar = await cookies(),
    sent = await headers();
  return gateLocale("/", {
    cookie: jar.get("NEXT_LOCALE")?.value,
    acceptLanguage: sent.get("accept-language"),
  });
}
