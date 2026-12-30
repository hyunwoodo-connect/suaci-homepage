import type { Metadata } from "next";

import { routing } from "@/i18n/routing";

/**
 * 검색 엔진에 알리는 그 화면의 제 주소와 다른 언어의 같은 화면. 화면마다 따로 적는다 —
 * 틀(layout)에 두면 적지 않은 화면이 모두 홈의 주소를 물려받아 홈의 사본으로 읽힌다
 */
export function pageAddress(locale: string, path: string): Metadata["alternates"] {
  const languages: Record<string, string> = {};
  for (const other of routing.locales) languages[other] = addressIn(other, path);
  return { canonical: addressIn(locale, path), languages };
}

/* ─── 내부 ─────────────────────────── */

// 기본 언어는 접두사가 없다
function addressIn(locale: string, path: string): string {
  if (locale === routing.defaultLocale) return path;
  return path === "/" ? `/${locale}` : `/${locale}${path}`;
}
