import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";

// 누르는 자리는 44px(폰) — 넓은 화면은 한 줄 글자 높이 그대로
const FOOT_LINK =
  "flex min-h-[36px] items-center md:min-h-0 hover:underline underline-offset-[4px]";

/**
 * 스토어 왼쪽 아래 링크 줄 — 소개·주문 조회·고객센터·배송과 반품·개인정보처리방침.
 * 폰에서는 화면 맨 아래에 목록으로 선다. 사업자 정보와 이용약관은 `StoreLegal` 에 있다.
 */
export default function StoreFoot() {
  const t = useTranslations("store.foot");
  const tLegal = useTranslations("store.legal");
  return (
    <nav
      aria-label={t("label")}
      className="store-foot flex flex-wrap gap-x-[16px] text-[13px] md:justify-between md:gap-[12px]"
    >
      <Link href="/story" className={FOOT_LINK}>
        {t("about")}
      </Link>
      <Link href="/orders" className={FOOT_LINK}>
        {t("orderLookup")}
      </Link>
      <Link href="/legal/business" className={FOOT_LINK}>
        {t("contact")}
      </Link>
      <Link href="/legal/refund" className={FOOT_LINK}>
        {t("shipping")}
      </Link>
      {/* 개인정보처리방침은 다른 링크와 구분되게(개인정보 보호법 표시 기준) */}
      <Link href="/legal/privacy" className={`${FOOT_LINK} font-semibold`}>
        {t("privacy")}
      </Link>
      {/* 폰에서는 링크를 이 한 줄에 모은다(넓은 화면은 오른쪽 아래 법적 표시 줄에 있다) */}
      <Link href="/legal/terms" className={`${FOOT_LINK} md:hidden`}>
        {tLegal("terms")}
      </Link>
      <a
        href="https://www.instagram.com/suaci_/"
        target="_blank"
        rel="noopener noreferrer"
        className={`${FOOT_LINK} gap-[4px] md:hidden`}
      >
        {tLegal("instagram")}
        <span aria-hidden="true">↗</span>
      </a>
    </nav>
  );
}
