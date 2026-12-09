import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";
import ConsentSettingsButton from "@/components/analytics/ConsentSettingsButton";
import BusinessInfo from "@/components/legal/BusinessInfo";
import { hasAnalytics } from "@/lib/analytics";
import { SITE } from "@/constants/site";

const SMALL_LINK =
  "inline-flex min-h-[36px] items-center hover:underline underline-offset-[3px] md:min-h-[44px]";

/**
 * 스토어 화면 끝의 법적 표시 — 사업자 정보(전자상거래법), 이용약관·개인정보처리방침, 인스타그램, 저작권.
 * 시안에는 없지만 첫 화면에서 닿아야 하는 것들이라 모든 스토어 화면의 사진 아래(폰은 맨 아래)에 둔다.
 */
export default function StoreLegal() {
  const t = useTranslations("store.legal");
  const tConsent = useTranslations("consent");
  return (
    <footer className="store-legal text-[12px] font-normal">
      <BusinessInfo />
      <div className="mt-[4px] flex flex-wrap items-center gap-x-[16px] md:mt-[6px] md:gap-x-[20px]">
        <Link href="/legal/terms" className={`${SMALL_LINK} max-md:hidden`}>
          {t("terms")}
        </Link>
        {/* 폰에서는 바로 위 링크 줄에 같은 링크가 있다 */}
        <Link href="/legal/privacy" className={`${SMALL_LINK} font-semibold max-md:hidden`}>
          {t("privacy")}
        </Link>
        <a
          href="https://www.instagram.com/suaci_/"
          target="_blank"
          rel="noopener noreferrer"
          className={`${SMALL_LINK} gap-[4px] max-md:hidden`}
        >
          {t("instagram")}
          <span aria-hidden="true">↗</span>
        </a>
        {/* 분석 도구가 있는 빌드에서만 — 허용·거부를 다시 고르는 길 */}
        {hasAnalytics() && (
          <ConsentSettingsButton label={tConsent("settings")} className={SMALL_LINK} />
        )}
        <span className="max-md:flex max-md:min-h-[32px] max-md:items-center">
          {SITE.copyright}
        </span>
      </div>
    </footer>
  );
}
