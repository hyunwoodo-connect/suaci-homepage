import { useTranslations } from "next-intl";

import { CHECKOUT_PRICING } from "@/constants/checkout";
import { formatKRW } from "@/lib/format";

import BuyButton from "./BuyButton";
import ProductLine from "./ProductLine";
import StoreLink from "./StoreLink";

/**
 * 홈 왼쪽 가운데 — 큰 'take 01', 제품 이름과 가격, 그리고 buy. 사이트에 들어와 바로 살 수 있게.
 * buy 가 여기서 바로 구매를 열기 때문에 배송비와 제품 정보(상품정보제공 고시·전성분)로 가는 길을 가격 아래에 둔다.
 */
export default function HomeMid() {
  const t = useTranslations("store");
  const tb = useTranslations("pay.bar");
  const fee = formatKRW(CHECKOUT_PRICING.shippingFee);
  const freeOver = formatKRW(CHECKOUT_PRICING.freeShippingOver);
  return (
    <div className="flex flex-wrap items-end justify-between gap-[20px]">
      <div>
        <h1 className="m-0 text-[30px] font-medium leading-[0.9] tracking-[-0.04em] md:text-[clamp(44px,5vw,72px)]">
          {t("take")}
        </h1>
        <ProductLine />
        <p className="m-0 mt-[4px] flex flex-wrap items-center gap-x-[10px] text-[13px] font-normal">
          <span className="num">{tb("shipping", { fee, freeOver })}</span>
          <StoreLink
            href="/take-01"
            className="inline-flex min-h-[44px] items-center font-medium underline underline-offset-[3px] md:min-h-0"
          >
            {t("details")}
          </StoreLink>
        </p>
      </div>
      <BuyButton />
    </div>
  );
}
