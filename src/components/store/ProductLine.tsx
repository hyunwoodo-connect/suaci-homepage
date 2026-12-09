import { useTranslations } from "next-intl";

import { PRODUCT } from "@/constants/product";
import { formatKRW } from "@/lib/format";

/**
 * 제품 이름과 그 아래 향·용량·가격 한 줄(홈·제품 화면이 같이 쓴다). 가격은 판매가 하나(`constants/checkout`).
 * 향 표기(lime & basil scent)는 이름(…mist)과 같은 줄에 붙이지 않는다 — 용기·단상자와 같은 규칙(패키지 최종 정리 2026-12-09).
 */
export default function ProductLine() {
  const t = useTranslations("store");
  const price = formatKRW(PRODUCT.price);
  return (
    <p className="store-lead group-data-[view=home]/shell:max-md:mt-[6px]! group-data-[view=home]/shell:max-md:text-[14px]!">
      {t("productName")}
      <br />
      <span className="num">
        {t("scent")} · {t("sizeAndPrice", { price })}
      </span>
    </p>
  );
}
