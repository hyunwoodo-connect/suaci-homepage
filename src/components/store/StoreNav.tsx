"use client";

import { useState } from "react";

import { useLocale, useTranslations } from "next-intl";

import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { IS_REFRESH_MENU_VISIBLE } from "@/constants/site";
import { STORE_MENU } from "@/constants/store";
import { useAuth } from "@/lib/auth/auth-context";

import { HAS_REFERENCE_PHOTOS } from "./scenes";
import StoreLink from "./StoreLink";

/**
 * 왼쪽 위 — 워드마크, 언어, 계정, 그리고 네 화면으로 가는 메뉴. 틀(`StoreFrame`)이 들고 있어 화면을 옮겨도 다시 그려지지 않는다.
 * 폰에서는 얇은 한 줄이고, 메뉴는 접혀 있다가 그 아래로 펼쳐진다(언어는 지금 언어만 보이는 고르기).
 */
export default function StoreNav() {
  const t = useTranslations("store");
  const pathname = usePathname();
  const locale = useLocale();
  const { status } = useAuth();
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  // 결제 결과 화면은 워드마크만 — 언어 링크는 경로만 들고 가 그 주소의 쿼리를 잃는다
  const isBare = pathname.startsWith("/pay/");
  const isSignedIn = status === "authenticated";
  const accountHref = isSignedIn ? "/account" : "/login";
  const accountLabel = isSignedIn ? t("nav.account") : t("nav.signIn");
  const menuLabel = isMenuOpen ? t("nav.closeMenu") : t("nav.openMenu");
  // 룩북은 사진을 불러올 곳이 있을 때만(운영에는 참고용 사진을 내보내지 않는다)
  const menu = STORE_MENU.filter(isMenuItemShown);

  return (
    // 폰: 얇은 한 줄 — 작은 로고 왼쪽, 언어(지금 언어만)·계정·메뉴 오른쪽. 넓은 화면: 큰 로고 왼쪽, 언어·계정 오른쪽, 메뉴는 아래 한 줄
    <div className="store-nav relative flex items-center justify-between md:flex-wrap md:items-start">
      <StoreLink
        href="/"
        aria-label={t("nav.home")}
        className="store-logo font-semibold leading-[0.9] tracking-[0.1em] max-md:inline-flex max-md:min-h-[44px] max-md:items-center"
      >
        suaci
      </StoreLink>
      {!isBare && (
        <>
          <div className="flex items-center text-[15px] tracking-[0.04em] md:gap-[10px] md:pt-[8px]">
            <LocaleSelect label={t("nav.language")} />
            <div
              role="group"
              aria-label={t("nav.language")}
              className="flex items-center max-md:hidden"
            >
              {routing.locales.map((l, i) => (
                <span key={l} className="flex items-center">
                  {i > 0 && (
                    <span aria-hidden="true" className="text-grey">
                      /
                    </span>
                  )}
                  <Link
                    href={pathname}
                    locale={l}
                    aria-current={l === locale ? "true" : undefined}
                    className={`flex h-[44px] items-center px-[6px] lowercase ${l === locale ? "" : "text-grey hover:text-ink"}`}
                  >
                    {l}
                  </Link>
                </span>
              ))}
            </div>
            <Link
              href={accountHref}
              aria-label={accountLabel}
              className="relative flex size-[44px] items-center justify-center md:-mr-[10px]"
            >
              {/* 로그인해 있으면 점 하나 */}
              {isSignedIn && (
                <span
                  aria-hidden="true"
                  className="absolute right-[8px] top-[9px] size-[7px] rounded-full bg-ink"
                />
              )}
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
              </svg>
            </Link>
            <button
              type="button"
              aria-expanded={isMenuOpen}
              aria-controls="store-menu"
              aria-label={menuLabel}
              onClick={() => setIsMenuOpen((isOpen) => !isOpen)}
              className="-mr-[10px] inline-flex size-[44px] cursor-pointer items-center justify-center md:hidden"
            >
              <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                aria-hidden="true"
              >
                {isMenuOpen ? (
                  <path d="M5 5l14 14M19 5L5 19" />
                ) : (
                  <path d="M3 6h18M3 12h18M3 18h18" />
                )}
              </svg>
            </button>
          </div>
          {/* 메뉴 — 폰: 위 줄 바로 아래로 펼치는 막(뒤 화면이 비치지 않게 꽉 찬 바탕). 넓은 화면: 로고 아래 한 줄 */}
          <nav
            id="store-menu"
            aria-label={t("nav.sections")}
            data-open={isMenuOpen}
            className={`${isMenuOpen ? "flex" : "hidden"} absolute inset-x-0 top-full z-10 min-h-dvh flex-col gap-[10px] border-b border-ink bg-paper md:border-b-0 px-[20px] py-[18px] text-[28px] font-semibold md:static md:z-auto md:mt-[26px] md:flex md:min-h-0 md:w-full md:flex-none md:flex-row md:gap-[clamp(18px,5vw,84px)] md:bg-transparent md:p-0 md:text-[17px] md:font-medium`}
          >
            {menu.map((item) => {
              const isCurrent = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <StoreLink
                  key={item.key}
                  href={item.href}
                  aria-current={isCurrent ? "page" : undefined}
                  onNavigate={() => setIsMenuOpen(false)}
                  className="flex min-h-[44px] items-center lowercase md:min-h-0"
                >
                  {/* 지금 화면 — 뒤집은 조합(글씨색 바탕 + 바탕색 글씨). 자리는 그대로 두고 칸만 글자 둘레로 넓힌다 */}
                  <span
                    className={isCurrent ? "-mx-[8px] bg-ink px-[8px] py-[2px] text-paper" : ""}
                  >
                    {t(`menu.${item.key}`)}
                  </span>
                </StoreLink>
              );
            })}
          </nav>
        </>
      )}
    </div>
  );
}

interface LocaleSelectProps {
  /** 읽어 주는 이름(언어) */
  label: string;
}

/** 언어의 제 이름 — 고르기 창에 보인다 */
const LOCALE_NAMES: Record<Locale, string> = { ko: "한국어", en: "English", ja: "日本語" };

/**
 * 폰의 언어 고르기 — 자리를 아끼게 지금 언어만 보이고, 누르면 기기의 고르기 창이 뜬다
 * (진짜 select 를 투명하게 덮어 둔다 — 읽어 주는 기기·키보드도 그대로 쓴다).
 */
function LocaleSelect({ label }: LocaleSelectProps) {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const pick = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const next = e.target.value as Locale;
    router.replace(pathname, { locale: next });
  };
  return (
    <span className="relative inline-flex h-[44px] items-center md:hidden">
      <select
        aria-label={label}
        value={locale}
        onChange={pick}
        className="peer absolute inset-0 size-full cursor-pointer text-[16px] opacity-0"
      >
        {routing.locales.map((l) => (
          <option key={l} value={l}>
            {LOCALE_NAMES[l]}
          </option>
        ))}
      </select>
      <span
        aria-hidden="true"
        className="pointer-events-none inline-flex items-center gap-[5px] px-[8px] lowercase peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink"
      >
        {locale}
        <svg
          width="10"
          height="10"
          viewBox="0 0 10 10"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <path d="M1.5 3.5 5 7l3.5-3.5" />
        </svg>
      </span>
    </span>
  );
}

/** 메뉴 칸을 지금 보이는가 — 룩북은 사진이 있을 때만, 이벤트는 메뉴를 열어 둔 동안만 */
function isMenuItemShown(item: (typeof STORE_MENU)[number]): boolean {
  if (item.key === "lookbook") return HAS_REFERENCE_PHOTOS;
  if (item.key === "refresh") return IS_REFRESH_MENU_VISIBLE;
  return true;
}
