"use client";

import { useTranslations } from "next-intl";

import { Link, usePathname } from "@/i18n/navigation";
import { IS_EVENTS_MENU_VISIBLE } from "@/constants/site";
import { useAuth } from "@/lib/auth/auth-context";

import LanguageMenu from "./LanguageMenu";

interface PageHeaderProps {
  /** true면 로고만 — 결제 결과처럼 주소 쿼리가 중요한 화면(언어 링크는 경로만 들고 가 쿼리를 잃는다) */
  isMinimal?: boolean;
}

/**
 * 안쪽 화면(주문서·주문·계정·약관·로그인)의 헤더 — 워드마크 / 이벤트(`IS_EVENTS_MENU_VISIBLE` 일 때만) · 언어 · 계정 아이콘.
 * 스토어 화면(홈·제품·스토리)은 자기 틀(`components/store`)을 쓴다. 구매 버튼은 두지 않는다.
 */
export default function PageHeader({ isMinimal = false }: PageHeaderProps) {
  const t = useTranslations("shell.header");
  const pathname = usePathname();
  const { status } = useAuth();
  const isEventsActive = pathname === "/events" || pathname.startsWith("/events/");
  const accountHref = status === "authenticated" ? "/account" : "/login";

  return (
    // z-30: 펼친 언어 목록이 본문 위에 오게. 시트(z-50)보단 아래
    <header className="relative z-30 px-[16px] py-[6px] md:px-[48px] md:py-[13px]">
      {/* 본문(.sec·홈 섹션)과 같은 최대 폭 — 넓은 화면에서 로고가 본문 왼쪽 선에 맞는다 */}
      <div className="mx-auto flex max-w-[1344px] items-center justify-between">
        {/* 누르는 자리는 모두 44px — 보이는 크기는 그대로 두고 칸만 넓힌다 */}
        <Link
          href="/"
          aria-label="suaci"
          className="flex h-[44px] items-center text-[22px] font-semibold leading-none tracking-[0.1em] md:text-[26px]"
        >
          suaci
        </Link>

        {!isMinimal && (
          <div className="flex items-center gap-[2px] text-[13px] min-[360px]:gap-[4px] md:gap-[12px]">
            {IS_EVENTS_MENU_VISIBLE && (
              <Link
                href="/events"
                aria-current={isEventsActive ? "page" : undefined}
                className={`flex h-[44px] items-center whitespace-nowrap px-[4px] min-[360px]:px-[6px] ${isEventsActive ? "text-ink" : "text-grey hover:text-ink"}`}
              >
                {t("events")}
              </Link>
            )}
            <LanguageMenu />
            <Link
              href={accountHref}
              aria-label={status === "authenticated" ? t("account") : t("signIn")}
              className="relative flex h-[44px] w-[44px] items-center justify-center rounded-full text-ink hover:bg-ink/5"
            >
              {/* 로그인해 있으면 라임 점 하나 — 들어와 있다는 표시 */}
              {status === "authenticated" && (
                <span
                  aria-hidden="true"
                  className="absolute right-[10px] top-[10px] size-[7px] rounded-full bg-lime ring-2 ring-paper"
                />
              )}
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="12" cy="8.5" r="3.75" stroke="currentColor" strokeWidth="1.5" />
                <path
                  d="M4.75 19.5c1.2-3.3 4-5 7.25-5s6.05 1.7 7.25 5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
