import { hasLocale, useLocale, useTranslations } from "next-intl";

import ReturnNotice from "@/components/legal/ReturnNotice";
import { CHECKOUT_PRICING } from "@/constants/checkout";
import { allergenLine, ingredientLine } from "@/constants/ingredients";
import { productNoticeRows, usageText } from "@/constants/product-notice";
import { routing } from "@/i18n/routing";
import { formatKRW } from "@/lib/format";

import BuyButton from "./BuyButton";
import ProductLine from "./ProductLine";
import { productPhotos } from "./scenes";
import Thumbs from "./Thumbs";

/** 접이 칸 본문 글 — 전성분처럼 긴 글도 읽히게 */
const DETAIL_BODY = "m-0 pb-[14px] pt-[2px] text-[14px] font-normal leading-[1.7]";

/**
 * 제품 화면 왼쪽 — 시안의 순서 그대로: 이름·가격, 한 줄 소개, 작은 사진, 접이 칸 셋(사용법·전성분·배송과 반품), buy.
 * 그 아래에 시안에 없지만 계약 전에 보여야 하는 것(반품 제한 고지, 상품정보제공 고시 — 펼친 채로)을 둔다.
 */
export default function TakeMid() {
  const t = useTranslations("store");
  const tp = useTranslations("store.product");
  const tb = useTranslations("pay.bar");
  const tPhotos = useTranslations("store.photos");
  const locale = useLocale();

  const fee = formatKRW(CHECKOUT_PRICING.shippingFee);
  const freeOver = formatKRW(CHECKOUT_PRICING.freeShippingOver);
  // 무료 배송으로 받은 단순 변심 반품: 반품 편도 + 처음 배송비(환불 정책 v2)
  const roundTripFee = CHECKOUT_PRICING.shippingFee * 2;
  const roundTrip = formatKRW(roundTripFee);
  const noticeLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  // 고시 표 — 값이 없는 칸은 사유(고시 Ⅱ.3). 사용방법은 '사용법' 칸과 같은 글
  const noticeRows = productNoticeRows(noticeLocale);
  const usage = usageText(noticeLocale);
  const allergens = allergenLine(locale);
  const photos = productPhotos(tPhotos);

  return (
    <>
      <h1 className="m-0 text-[clamp(44px,5vw,72px)] font-medium leading-[0.9] tracking-[-0.04em]">
        {t("take")}
      </h1>
      <ProductLine />
      <p className="num m-0 mt-[4px] text-[13px] font-normal">
        {tb("shipping", { fee, freeOver })}
      </p>
      <p className="m-0 mt-[14px] max-w-[440px] text-[17px] font-normal leading-[1.4]">
        {tp("note")}
      </p>
      <Thumbs photos={photos} label={t("photosLabel")} />

      {/* 시안의 접이 칸 셋 — 사용법·전성분·배송과 반품 */}
      <div className="mt-[20px] max-w-[520px] border-t border-ink">
        {/* 사용법은 표시 문구가 확정될 때까지 메시지를 비워 두고 칸을 숨긴다 */}
        {usage && (
          <Detail title={tp("howToUse")}>
            <p className={DETAIL_BODY}>{usage}</p>
          </Detail>
        )}
        {/* 전성분은 처방 표 한 곳(constants/ingredients)에서. 알레르기 유발 성분은 묻히지 않게 따로 */}
        <Detail title={tp("ingredients")}>
          <p className={DETAIL_BODY}>{ingredientLine(locale)}</p>
          <p className={`${DETAIL_BODY} font-medium!`}>{tp("allergens", { names: allergens })}</p>
        </Detail>
        {/* 배송·교환·환불 안내의 요약. 금액은 주문서와 같은 상수에서 — 바뀌면 정책 문서(관리 툴)도 같이 */}
        <Detail title={tp("shipping")}>
          <p className={DETAIL_BODY}>{tp("shippingBody", { fee, freeOver, roundTrip })}</p>
        </Detail>
      </div>
      <div className="mt-[22px]">
        <BuyButton hasQuantity />
      </div>

      {/* 여기부터는 시안에 없지만 계약 전에 보여야 하는 것 — 시안의 배치를 밀어내지 않게 buy 아래에 둔다.
          반품 제한 고지는 펼치지 않아도 보여야 한다(전자상거래법 제17조제6항) */}
      <ReturnNotice
        className="mt-[18px] max-w-[520px]"
        toneClassName="font-normal"
        linkHoverClassName="hover:opacity-70"
      />
      {/* 상품정보제공 고시(화장품) — 값은 constants/product-notice 한 곳. 펼친 채로(고시 Ⅳ.1) */}
      <div className="mt-[14px] max-w-[520px] border-t border-ink">
        <Detail title={tp("notice.title")} isOpen>
          <dl className="m-0 pb-[14px]">
            {noticeRows.map((row) => (
              <div
                key={row.key}
                className="grid gap-[2px] border-t border-line py-[9px] first:border-t-0 first:pt-0 sm:grid-cols-[minmax(0,11em)_1fr] sm:gap-[16px]"
              >
                <dt className="text-[13px] font-normal leading-[1.6] text-grey">
                  {tp(`notice.${row.key}`)}
                </dt>
                <dd
                  className={`m-0 whitespace-pre-line text-[14px] font-normal leading-[1.65] ${row.isPending ? "text-grey" : ""}`}
                >
                  {row.text}
                </dd>
              </div>
            ))}
          </dl>
        </Detail>
      </div>
    </>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

interface DetailProps {
  title: string;
  children: React.ReactNode;
  /** 처음부터 펼친다(고시처럼 계약 전에 보여야 하는 것) */
  isOpen?: boolean;
}

function Detail({ title, children, isOpen = false }: DetailProps) {
  return (
    <details className="store-details border-b border-ink" open={isOpen}>
      <summary className="flex min-h-[44px] items-center justify-between py-[10px] text-[15px] lowercase">
        {title}
        <span
          aria-hidden="true"
          className="store-details__icon text-[18px] leading-none transition-transform duration-300"
        >
          +
        </span>
      </summary>
      {children}
    </details>
  );
}
