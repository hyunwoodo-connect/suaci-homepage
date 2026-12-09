"use client";

import { useState } from "react";

import { useLocale, useTranslations } from "next-intl";

import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { IS_EVENTS_MENU_VISIBLE } from "@/constants/site";
import { STORE_MENU } from "@/constants/store";
import { useAuth } from "@/lib/auth/auth-context";

import { HAS_REFERENCE_PHOTOS } from "./scenes";
import StoreLink from "./StoreLink";

/**
 * 왼쪽 위 — 워드마크, 언어, 계정, 그리고 네 화면으로 가는 메뉴. 틀(`StoreFrame`)이 들고 있어 화면을 옮겨도 다시 그려지지 않는다.
 * 폰에서는 메뉴가 접혀 있다가 사진 위로 반투명한 막처럼 펼쳐진다(가운데 세로 선 하나).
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
    // 폰: 가운데 로고 한 줄, 그 아래 메뉴 버튼과 언어·계정 한 줄. 넓은 화면: 로고 왼쪽, 언어·계정 오른쪽
    <div className="store-nav relative flex flex-wrap items-center justify-between md:items-start">
      <StoreLink
        href="/"
        aria-label={t("nav.home")}
        className="store-logo mb-[22px] w-full pl-[0.1em] text-center font-semibold leading-[0.9] tracking-[0.1em] md:mb-0 md:w-auto md:pl-0 md:text-left"
      >
        suaci
      </StoreLink>
      {!isBare && (
        <>
          <button
            type="button"
            aria-expanded={isMenuOpen}
            aria-controls="store-menu"
            aria-label={menuLabel}
            onClick={() => setIsMenuOpen((isOpen) => !isOpen)}
            className="-ml-[8px] inline-flex size-[44px] cursor-pointer items-center justify-center md:hidden"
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
          <div className="flex items-center gap-[10px] text-[15px] tracking-[0.04em] md:pt-[8px]">
            <div role="group" aria-label={t("nav.language")} className="flex items-center">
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
              className="relative -mr-[10px] flex size-[44px] items-center justify-center"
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
          </div>
          {/* 메뉴 — 폰: 위 줄 바로 아래로 펼치는 막(뒤 화면이 비치지 않게 꽉 찬 바탕). 넓은 화면: 로고 아래 한 줄 */}
          <nav
            id="store-menu"
            aria-label={t("nav.sections")}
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

/** 메뉴 칸을 지금 보이는가 — 룩북은 사진이 있을 때만, 이벤트는 메뉴를 열어 둔 동안만 */
function isMenuItemShown(item: (typeof STORE_MENU)[number]): boolean {
  if (item.key === "lookbook") return HAS_REFERENCE_PHOTOS;
  if (item.key === "event") return IS_EVENTS_MENU_VISIBLE;
  return true;
}
