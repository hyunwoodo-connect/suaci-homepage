import { useTranslations } from "next-intl";

import { PRODUCT } from "@/constants/product";
import { formatKRW } from "@/lib/format";

/** 제품 이름과 그 아래 용량·가격 한 줄 — 홈과 제품 화면이 같은 글을 쓴다. 가격은 판매가 하나(`constants/checkout`) */
export default function ProductLine() {
  const t = useTranslations("store");
  const price = formatKRW(PRODUCT.price);
  return (
    <p className="m-0 mt-[14px] max-w-[440px] text-[17px] leading-[1.4] group-data-[view=home]/shell:max-md:mt-[6px] group-data-[view=home]/shell:max-md:text-[14px]">
      {t("productName")}
      <br />
      <span className="num">{t("sizeAndPrice", { price })}</span>
    </p>
  );
}
