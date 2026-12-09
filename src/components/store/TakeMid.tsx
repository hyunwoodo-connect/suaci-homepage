import { useTranslations } from "next-intl";

import ReturnNotice from "@/components/legal/ReturnNotice";
import { CHECKOUT_PRICING } from "@/constants/checkout";
import { formatKRW } from "@/lib/format";

import BuyButton from "./BuyButton";
import ProductLine from "./ProductLine";

/**
 * 제품 화면 왼쪽 — 홈과 같은 글(이름, 향·용량·값, 배송비)에 수량이 붙은 buy 와 반품 제한 고지만 둔다
 * (오너 2026-12-09: 더 간결하게). 다른 화면처럼 제자리에 붙어 있어 오른쪽을 아무리 내려도 buy 가 보인다.
 * 작은 사진은 큰 사진에 붙어 있고(`Thumbs`), 한 줄 소개와 긴 내용(전성분·배송 안내·상품정보제공 고시)은
 * 사진 아래(`TakeDetails`)에 있다.
 */
export default function TakeMid() {
  const t = useTranslations("store");
  const tb = useTranslations("pay.bar");
  const fee = formatKRW(CHECKOUT_PRICING.shippingFee);
  const freeOver = formatKRW(CHECKOUT_PRICING.freeShippingOver);

  return (
    <>
      <h1 className="store-title m-0 font-medium leading-[0.9] tracking-[-0.04em]">{t("take")}</h1>
      <ProductLine />
      <p className="num m-0 mt-[4px] text-[13px] font-normal">
        {tb("shipping", { fee, freeOver })}
      </p>
      <div className="mt-[14px] md:mt-[16px]">
        <BuyButton hasQuantity isWide hasPhoneBar />
      </div>
      {/* 펼치지 않아도 보여야 한다(전자상거래법 제17조제6항) — buy 바로 아래 */}
      <ReturnNotice className="mt-[12px] max-w-[520px]" />
    </>
  );
}
