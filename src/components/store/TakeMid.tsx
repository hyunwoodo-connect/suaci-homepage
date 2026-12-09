import { useTranslations } from "next-intl";

import ReturnNotice from "@/components/legal/ReturnNotice";
import { CHECKOUT_PRICING } from "@/constants/checkout";
import { PRODUCT } from "@/constants/product";
import { formatKRW } from "@/lib/format";

import BuyButton from "./BuyButton";
import { productPhotos } from "./scenes";
import Thumbs from "./Thumbs";

/**
 * 제품 화면 왼쪽 — 이름, 가격표(향·용량·값·배송비), 한 줄 소개, 작은 사진, buy(수량), 반품 제한 고지. 다른 화면처럼 제자리에 붙어 있어
 * 오른쪽을 아무리 내려도 buy 가 보인다. 가격표·작은 사진·buy 는 같은 폭(440px)에 맞춘다.
 * 긴 내용(전성분·배송 안내·상품정보제공 고시)은 오른쪽 사진 아래(`TakeDetails`)에 있다.
 */
export default function TakeMid() {
  const t = useTranslations("store");
  const tp = useTranslations("store.product");
  const tb = useTranslations("pay.bar");
  const tPhotos = useTranslations("store.photos");

  const price = formatKRW(PRODUCT.price);
  const fee = formatKRW(CHECKOUT_PRICING.shippingFee);
  const freeOver = formatKRW(CHECKOUT_PRICING.freeShippingOver);
  const photos = productPhotos(tPhotos);

  return (
    <>
      <h1 className="store-title m-0 font-medium leading-[0.9] tracking-[-0.04em]">{t("take")}</h1>
      <p className="store-lead">{t("productName")}</p>
      {/* 가격표 — 용량과 값이 한 줄, 그 아래 배송비 */}
      <div className="mt-[16px] max-w-[440px] border-y border-line py-[10px]">
        <p className="num m-0 flex items-baseline justify-between gap-[16px]">
          <span className="text-[17px]">
            {t("scent")} · {t("size")}
          </span>
          <span className="text-[30px] font-medium leading-[1.1] tracking-[-0.03em]">{price}</span>
        </p>
        <p className="num m-0 mt-[2px] text-[13px] font-normal">
          {tb("shipping", { fee, freeOver })}
        </p>
      </div>
      <p className="store-take-note m-0 mt-[14px] max-w-[440px] text-[16px] font-normal leading-[1.45]">
        {tp("note")}
      </p>
      <Thumbs photos={photos} label={t("photosLabel")} />
      <div className="mt-[16px]">
        <BuyButton hasQuantity isWide hasPhoneBar />
      </div>
      {/* 펼치지 않아도 보여야 한다(전자상거래법 제17조제6항) — buy 바로 아래 */}
      <ReturnNotice className="mt-[12px] max-w-[520px]" />
    </>
  );
}
