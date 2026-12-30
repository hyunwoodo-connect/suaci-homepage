import { routing } from "@/i18n/routing";
import type { Locale } from "@/i18n/routing";

// 게임 화면의 말. 게임은 React 밖(캔버스)에서 돌고 주소에 언어가 없어 사이트의 messages 를 못 쓴다 —
// 말이 쓰이는 자리에 세 언어를 나란히 적고, 페이지의 언어(html lang)로 고른다

/** 세 언어로 적은 말 하나 */
export type Words = Readonly<Record<Locale, string>>;

/** 페이지의 언어 — 레이아웃이 html 에 적어 둔 것. 서버에서는 한국어(화면을 그리는 쪽이 언어를 직접 넘긴다) */
export function pageLocale(): Locale {
  if (typeof document === "undefined") return routing.defaultLocale;
  return asLocale(document.documentElement.lang);
}

/** 이 묶음을 읽을 때의 언어 — 게임의 말 상수들은 이 언어로 굳어 있다 */
const LOADED = pageLocale();

/** 게임의 말이 굳은 뒤에 손님이 언어를 바꿨나(그러면 문서를 새로 읽어야 말이 맞는다) */
export function isLanguageStale(): boolean {
  return pageLocale() !== LOADED;
}

/** 지금 페이지의 언어로 고른 말. {이름} 자리에는 values 를 넣는다 */
export function say(words: Words, values: Readonly<Record<string, string | number>> = {}): string {
  const locale = pageLocale();
  return fillWords(words[locale], values);
}

/** 글자 속 {이름} 자리에 값을 넣는다 */
export function fillWords(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (whole, key: string) =>
    Object.hasOwn(values, key) ? String(values[key]) : whole,
  );
}

/** 끝 화면에 돌아볼 한 판의 숫자 */
interface Tally {
  /** 놓치거나 틀린 수 */
  misses?: number;
  /** 가장 길게 이은 수 */
  combo?: number;
}

/** 끝 화면의 짧은 기록 한 줄 — 어느 언어에서나 읽는 게임 용어로만: PERFECT · MISS 3 · COMBO ×5 */
export function tallyLine({ misses, combo = 0 }: Tally): string {
  const missed = misses === undefined ? "" : misses === 0 ? "PERFECT!" : `MISS ${misses}`,
    chained = combo >= 2 ? `COMBO ×${combo}` : "";
  return [missed, chained].filter(Boolean).join(" · ") || "CLEAR!";
}

/** 모르는 언어는 한국어로 */
export function asLocale(value: string | null | undefined): Locale {
  return routing.locales.find((locale) => locale === value) ?? routing.defaultLocale;
}
