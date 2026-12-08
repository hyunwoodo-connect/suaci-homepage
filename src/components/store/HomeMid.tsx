import { useTranslations } from "next-intl";

import BuyButton from "./BuyButton";
import ProductLine from "./ProductLine";

/** 홈 왼쪽 가운데 — 큰 'take 01', 제품 이름과 가격, 그리고 buy. 사이트에 들어와 바로 살 수 있게 */
export default function HomeMid() {
  const t = useTranslations("store");
  return (
    <div className="flex flex-wrap items-end justify-between gap-[20px]">
      <div>
        <h1 className="m-0 text-[30px] font-medium leading-[0.9] tracking-[-0.04em] md:text-[clamp(44px,5vw,72px)]">
          {t("take")}
        </h1>
        <ProductLine />
      </div>
      <BuyButton />
    </div>
  );
}
