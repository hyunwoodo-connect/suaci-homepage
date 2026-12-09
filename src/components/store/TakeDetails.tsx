import { hasLocale, useLocale, useTranslations } from "next-intl";

import { CHECKOUT_PRICING } from "@/constants/checkout";
import { allergenLine, ingredientLine } from "@/constants/ingredients";
import { productNoticeRows, usageText } from "@/constants/product-notice";
import { routing } from "@/i18n/routing";
import { formatKRW } from "@/lib/format";

/** 접이 칸과 고시의 제목 — 한 모양 */
const DETAIL_TITLE =
  "text-[20px] font-medium leading-[1.2] tracking-[-0.02em] lowercase md:text-[22px]";
/** 접이 칸 본문 글 — 전성분처럼 긴 글도 읽히게 */
const DETAIL_BODY = "m-0 text-[15px] font-normal leading-[1.7]";

/**
 * 제품 화면 오른쪽, 사진 아래 — 한 줄 소개, 사용법·전성분·배송과 반품(접이 칸), 상품정보제공 고시(접지 않는다 — 고시 Ⅳ.1, 계약 전에 보여야 한다).
 * 왼쪽은 스크롤되지 않으니 긴 글은 모두 여기 둔다. 고시 표는 늘 펼쳐 있어서 칸마다 선을 긋지 않고 간격으로만 나눈다(조용하게).
 */
export default function TakeDetails() {
  const tp = useTranslations("store.product");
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

  return (
    <div className="store-take-details @container px-[20px] pb-[64px] max-md:border-t max-md:border-ink md:px-[32px] md:pb-[88px]">
      {/* 한 줄 소개 — 긴 내용의 첫 줄 */}
      <p className="m-0 border-b border-ink py-[24px] text-[17px] font-normal leading-[1.55] md:py-[28px] md:text-[18px]">
        <span className="block max-w-[34em] text-balance">{tp("note")}</span>
      </p>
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
      {/* 상품정보제공 고시(화장품) — 값은 constants/product-notice 한 곳. 계약 전에 보여야 해서 접지 않는다 */}
      <section aria-labelledby="take-notice">
        <h2
          id="take-notice"
          className={`m-0 flex min-h-[68px] items-center border-b border-ink ${DETAIL_TITLE}`}
        >
          {tp("notice.title")}
        </h2>
        <dl className="m-0 py-[14px]">
          {noticeRows.map((row) => (
            <div
              key={row.key}
              className="grid gap-[2px] py-[8px] @lg:grid-cols-[minmax(0,12em)_1fr] @lg:gap-[20px]"
            >
              <dt className="text-[13px] font-normal leading-[1.6] text-grey">
                {tp(`notice.${row.key}`)}
              </dt>
              <dd
                className={`m-0 whitespace-pre-line text-[15px] font-normal leading-[1.65] ${row.isPending ? "text-grey" : ""}`}
              >
                {row.text}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      {/* 제품컷은 만든 이미지다(패키지 최종 정리 2026-12-09) — 실물과 다를 수 있는 것을 숨기지 않는다 */}
      <p className="m-0 mt-[24px] max-w-[62ch] text-[13px] font-normal leading-[1.6] text-grey">
        {tp("imageNote")}
      </p>
    </div>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

interface DetailProps {
  title: string;
  children: React.ReactNode;
}

/** 접이 칸 — 제목 줄을 누르면 열린다. + 의 세로 획이 접혀 − 가 된다 */
function Detail({ title, children }: DetailProps) {
  return (
    <details className="store-details border-b border-ink">
      <summary
        className={`group flex min-h-[68px] items-center justify-between gap-[16px] ${DETAIL_TITLE}`}
      >
        <span className="decoration-2 underline-offset-[5px] group-hover:underline">{title}</span>
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          className="size-[16px] shrink-0"
        >
          <path d="M1 8h14" />
          <path className="store-details__bar" d="M8 1v14" />
        </svg>
      </summary>
      <div className="max-w-[62ch] pb-[26px] [&>p+p]:mt-[10px]">{children}</div>
    </details>
  );
}
