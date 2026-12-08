import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";

// 누르는 자리는 44px(폰) — 넓은 화면은 한 줄 글자 높이 그대로
const FOOT_LINK =
  "flex min-h-[44px] items-center md:min-h-0 hover:underline underline-offset-[4px]";

/**
 * 스토어 왼쪽 아래 링크 줄 — 소개·주문 조회·고객센터·배송과 반품·개인정보처리방침.
 * 폰에서는 화면 맨 아래에 목록으로 선다. 사업자 정보와 이용약관은 `StoreLegal` 에 있다.
 */
export default function StoreFoot() {
  const t = useTranslations("store.foot");
  return (
    <nav
      aria-label={t("label")}
      className="order-9 flex flex-col border-t border-store-type px-[20px] pb-[8px] pt-[8px] text-[15px] md:flex-row md:flex-wrap md:justify-between md:gap-[12px] md:border-t-0 md:p-0 md:text-[13px]"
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
    </nav>
  );
}
