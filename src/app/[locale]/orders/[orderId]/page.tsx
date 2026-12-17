"use client";

import { Suspense, use, useCallback, useEffect, useState } from "react";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";

import ClaimHistory from "@/components/orders/ClaimHistory";
import OrderActions from "@/components/orders/OrderActions";
import OrderDetailLoading from "@/components/orders/OrderDetailLoading";
import { ORDER_BOX, ORDER_ITEM_ROW, ORDER_SECTION_TITLE } from "@/components/orders/orderLayout";
import ShippingAddressBox from "@/components/orders/ShippingAddressBox";
import TrackingLine from "@/components/orders/TrackingLine";
import WelcomeBand from "@/components/orders/WelcomeBand";
import LoginRequired from "@/components/shell/LoginRequired";
import PageShell from "@/components/shell/PageShell";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import ButtonLink from "@/components/ui/ButtonLink";
import { trackPurchase } from "@/lib/analytics";
import { useAnalyticsConsent } from "@/lib/analytics-consent";
import { api, isAuthRequired, isNotFound } from "@/lib/api";
import { useAuth } from "@/lib/auth/auth-context";
import { canRequestCancel } from "@/lib/claims/rules";
import { methodFromLabel, paymentEnv } from "@/lib/payment/providers";
import { isLiveClientKey } from "@/lib/payment/toss";
import { formatDateTimeKST, formatKRW, itemName } from "@/lib/format";
import type { Claim, Order } from "@/types";

import { isShipDelayed, ORDER_STATE_TONE, ORDER_STEPS, orderStepIndex } from "../orderState";

interface OrderDetailData {
  order: Order;
  claims: Claim[];
  /** 받은 때 기준으로 발송기한이 지났나 — 그리는 중에 시계를 읽지 않게 받을 때 한 번 정한다 */
  isShipDelayed: boolean;
}

/**
 * 주문 상세 — getOrder + listClaims 를 같이 받아 한 번에 그린다(취소 내역이 늦게 튀어나오지 않게).
 * 로그인 토큰이 브라우저에만 있어 서버에서 미리 못 받는다 — 받는 동안은 같은 틀의 뼈대.
 * ?welcome=1(결제 직후) 이면 위에 완료 띠.
 */
export default function OrderDetailPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = use(params);
  return (
    <Suspense fallback={<OrderDetailLoading />}>
      <OrderDetail orderId={orderId} />
    </Suspense>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

function OrderDetail({ orderId }: { orderId: string }) {
  const t = useTranslations("orders");
  const tc = useTranslations("common");
  const tPay = useTranslations("pay");
  const locale = useLocale();
  const { status, recheckSession } = useAuth();
  const searchParams = useSearchParams();
  const welcome = searchParams.get("welcome") === "1";

  const [data, setData] = useState<OrderDetailData | null>(null);
  // 못 불러오면 뼈대에 멈추지 않고 이유와 다시 시도할 길을 보여 준다. 없는 주문(남의 주문 포함)은 다시 해도 같아 시도 버튼이 없다
  const [loadFailed, setLoadFailed] = useState<"notFound" | "error" | null>(null);

  // 취소 내역을 못 받아도 주문은 보여 준다(내역만 비운다)
  const fetchDetail = useCallback(async (): Promise<OrderDetailData> => {
    const [order, claims] = await Promise.all([
      api.getOrder(orderId),
      api.listClaims(orderId).catch(() => [] as Claim[]),
    ]);
    const now = Date.now();
    return { order, claims, isShipDelayed: isShipDelayed(order, now) };
  }, [orderId]);

  const load = useCallback(
    () =>
      fetchDetail()
        .then(setData)
        .catch((err: unknown) => {
          if (isAuthRequired(err)) {
            void recheckSession();
            return;
          }
          const failure = isNotFound(err) ? "notFound" : "error";
          setLoadFailed(failure);
        }),
    [fetchDetail, recheckSession],
  );

  useEffect(() => {
    if (status === "authenticated") void load();
  }, [status, load]);

  // 결제 직후 완료 화면에서 구매를 한 번 센다 — 실결제 키일 때만(테스트 키 결제는 돈이 움직이지 않아 매출이 아니다)
  // 완료 화면에서 처음 '허용'을 눌러도 센다 — 도구 대기열은 허용 직후 만들어지므로 다음 틱에 보낸다
  const paidOrder = data?.order.paymentStatus === "paid" ? data.order : null;
  const consent = useAnalyticsConsent();
  useEffect(() => {
    if (!welcome || !paidOrder || consent !== "granted" || !isLivePayment()) return;
    const quantity = paidOrder.items.reduce((sum, item) => sum + item.quantity, 0);
    const purchase = { orderNo: paidOrder.orderNo, value: paidOrder.totals.grandTotal, quantity };
    const timer = setTimeout(() => {
      trackPurchase(purchase);
    }, 0);
    return () => {
      clearTimeout(timer);
    };
  }, [welcome, paidOrder, consent]);

  // 신청·철회·배송지 변경 뒤 다시 읽기 — 못 받으면 보던 화면을 그대로 두고 null(던지지 않는다: 이미 된 일을 실패로 보이지 않게)
  const reload = useCallback(async (): Promise<OrderDetailData | null> => {
    try {
      const next = await fetchDetail();
      setData(next);
      return next;
    } catch (err) {
      if (isAuthRequired(err)) void recheckSession();
      return null;
    }
  }, [fetchDetail, recheckSession]);

  if (status === "anonymous") {
    return (
      <LoginRequired
        title={t("detailTitle")}
        needLogin={t("needLogin")}
        cta={t("goLogin")}
        // 결제 직후(?welcome=1) 로그인이 풀렸어도 다시 들어오면 완료 띠까지 그대로
        next={`/orders/${orderId}${searchParams.size ? `?${searchParams}` : ""}`}
      />
    );
  }

  if (loadFailed) {
    const failedMessageKey = loadFailed === "notFound" ? "notFound" : "detailLoadError";
    return (
      <PageShell title={t("detailTitle")}>
        <div className="flex max-w-[400px] flex-col items-start gap-[16px]">
          <p role="alert" className="m-0 text-[15px] text-ink">
            {t(failedMessageKey)}
          </p>
          {loadFailed === "error" && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setLoadFailed(null);
                void load();
              }}
            >
              {tc("retry")}
            </Button>
          )}
          <ButtonLink href="/orders" variant="text" size="sm">
            ← {t("backToList")}
          </ButtonLink>
        </div>
      </PageShell>
    );
  }

  if (!data) {
    return <OrderDetailLoading welcome={welcome} />;
  }

  const { order, claims, isShipDelayed: shipDelayed } = data;
  const step = orderStepIndex(order);
  const totalQty = order.items.reduce((sum, i) => sum + i.quantity, 0);
  const methodId = methodFromLabel(order.paymentMethod ?? null);
  const methodName = methodId ? tPay(`method.${methodId}`) : order.paymentMethod;

  return (
    <PageShell title={t("detailTitle")} meta={order.orderNo}>
      <div className="max-w-[860px]">
        {welcome && <WelcomeBand orderNo={order.orderNo} />}

        {/* 상태 — 서버가 정한 이름 하나 */}
        <div className="mb-[24px] flex flex-col items-start gap-[8px]">
          <Badge tone={ORDER_STATE_TONE[order.state]}>{t(`state.${order.state}`)}</Badge>
          {/* 결제 대기 — 결제를 이어 갈 길이 주 버튼(UX 리뷰 E3). 주문서가 이 브라우저의 보류 주문을 이어 쓴다 */}
          {order.state === "awaitingPayment" && (
            <>
              <p className="m-0 text-[13px] text-grey">
                {t("payWithin")} <PayDeadline dueAt={order.paymentDueAt} />
              </p>
              <ButtonLink href={`/checkout?qty=${String(totalQty)}`} size="sm">
                {t("payNow")}
              </ButtonLink>
            </>
          )}
          {/* 진행 단계 — 상태 칩이 반품·환불을 말할 때도 배송이 어디까지 왔는지 보인다(UX 리뷰 E5) */}
          {step !== null && <OrderSteps current={step} />}
          {/* 안내가 '아래 주문 취소 요청'을 가리키므로 그 버튼이 있을 때만(남은 수량이 모두 취소 중이면 없다) */}
          {shipDelayed && canRequestCancel(order, claims) && (
            <p className="m-0 max-w-[560px] text-[13px] leading-[1.6] text-ink-soft">
              {t("shipDelayed")}
            </p>
          )}
          {order.carrier && order.trackingNumber && (
            <TrackingLine
              carrier={order.carrier}
              trackingNumber={order.trackingNumber}
              trackingUrl={order.trackingUrl}
            />
          )}
        </div>

        {/* 품목 */}
        <ul className="m-0 mb-[24px] list-none border-y border-line p-0">
          {order.items.map((item) => (
            <li key={item.lineId} className={ORDER_ITEM_ROW}>
              <div className="min-w-0 flex-1">
                <b className="block text-[15px] font-medium leading-[24px]">
                  {itemName(item, locale)}
                </b>
                <span className="num block text-[13px] leading-[20px] text-grey">
                  {item.optionName} × {item.quantity}
                </span>
              </div>
              <b className="num shrink-0 text-[15px] font-medium">{formatKRW(item.lineSubtotal)}</b>
            </li>
          ))}
        </ul>

        {/* 결제 정보 + 배송지 */}
        <div className="mb-[28px] grid grid-cols-2 gap-[20px] max-sm:grid-cols-1">
          <div className={ORDER_BOX}>
            <h2 className={ORDER_SECTION_TITLE}>{t("payment")}</h2>
            <TotalRow label={t("subtotal")} value={formatKRW(order.totals.itemsSubtotal)} />
            <TotalRow
              label={t("shipping")}
              value={
                order.totals.shippingFee === 0 ? t("free") : formatKRW(order.totals.shippingFee)
              }
            />
            {order.totals.discountTotal > 0 && (
              <TotalRow label={t("discount")} value={`−${formatKRW(order.totals.discountTotal)}`} />
            )}
            <div className="mt-[10px] flex items-baseline justify-between border-t border-line pt-[10px]">
              <span className="text-[15px] font-medium leading-[32px]">{t("grandTotal")}</span>
              <b className="num text-[20px] font-medium leading-[32px]">
                {formatKRW(order.totals.grandTotal)}
              </b>
            </div>
            {/* 결제수단·결제일시·영수증 — 결제한 주문만 */}
            {methodName && <TotalRow label={t("paymentMethod")} value={methodName} />}
            {order.paidAt !== undefined && (
              <TotalRow label={t("paidAt")} value={formatDateTimeKST(order.paidAt)} />
            )}
            {order.receiptUrl && (
              <a
                href={order.receiptUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-[4px] inline-flex min-h-[44px] items-center text-[14px] text-ink underline underline-offset-[3px]"
              >
                {t("receipt")}
              </a>
            )}
          </div>
          <ShippingAddressBox
            order={order}
            onChanged={(next) => setData((prev) => (prev ? { ...prev, order: next } : prev))}
            onFailed={async () => {
              await reload();
            }}
          />
        </div>

        <OrderActions order={order} claims={claims} reload={reload} />

        <ClaimHistory
          claims={claims}
          items={order.items}
          onChanged={async () => {
            await reload();
          }}
        />

        <ButtonLink href="/orders" variant="text" size="sm">
          ← {t("title")}
        </ButtonLink>
      </div>
    </PageShell>
  );
}

/* ─── 작은 조각 ─────────────────────────────── */

/** 진행 단계 막대 — 결제완료 → 상품준비중 → 배송중 → 배송완료, 지금 단계까지 먹색 */
function OrderSteps({ current }: { current: number }) {
  const t = useTranslations("orders");
  return (
    <ol
      aria-label={t("progressLabel")}
      className="m-0 mt-[4px] flex w-full max-w-[560px] list-none gap-[4px] p-0"
    >
      {ORDER_STEPS.map((s, i) => {
        const isDone = i <= current;
        return (
          <li
            key={s}
            aria-current={i === current ? "step" : undefined}
            className="flex flex-1 flex-col gap-[6px]"
          >
            <span
              aria-hidden="true"
              className={`h-[3px] rounded-full ${isDone ? "bg-ink" : "bg-line"}`}
            />
            <span className={`text-[12px] leading-[16px] ${isDone ? "text-ink" : "text-grey"}`}>
              {t(`state.${s}`)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** 결제 마감까지 남은 분 — 처음 그릴 때 한 번 센다 */
function PayDeadline({ dueAt }: { dueAt?: number }) {
  const t = useTranslations("orders");
  const [now] = useState(Date.now);
  if (dueAt === undefined) return null;
  const leftMs = dueAt - now;
  const leftMinutes = leftMs / 60_000;
  const minutes = Math.ceil(leftMinutes);
  return <>{minutes > 0 ? t("payLeft", { minutes }) : t("payExpiredSoon")}</>;
}

function TotalRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex h-[32px] items-center justify-between gap-[12px]">
      <span className="text-[14px] text-grey">{label}</span>
      <span className="num shrink-0 text-[14px]">{value}</span>
    </div>
  );
}

/* ─── 내부 ─────────────────────────── */

/** 이 빌드가 실결제 키(`live_`)로 결제를 받는가 */
function isLivePayment(): boolean {
  const { tossClientKey } = paymentEnv();
  return isLiveClientKey(tossClientKey);
}
