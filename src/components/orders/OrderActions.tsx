"use client";

import { useState } from "react";

import { useTranslations } from "next-intl";

import Button from "@/components/ui/Button";
import { BUSINESS } from "@/constants/site";
import { api, ApiClientError } from "@/lib/api";
import { canRequestAfterDelivery, canRequestCancel, isShippedPaid } from "@/lib/claims/rules";
import type { Claim, ClaimFormType, Order } from "@/types";

import CancelRequestForm from "./CancelRequestForm";
import { claimErrorKey } from "./claimError";
import ExchangeRequestForm from "./ExchangeRequestForm";
import { ORDER_BOX, ORDER_SECTION_TITLE } from "./orderLayout";
import ReturnRequestForm from "./ReturnRequestForm";
import { useClaimKeys } from "./useClaimKeys";
import { useSubmitLock } from "./useSubmitLock";

/** 결제 대기 주문 취소가 막힌 이유 중 그 버튼의 말로 알리는 서버 코드 — 메시지 `orders.cancelError.{code}` */
const PENDING_CANCEL_ERRORS: readonly string[] = [
  "PAYMENT_GATEWAY_UNAVAILABLE",
  "PAYMENT_IN_PROGRESS",
];

/**
 * 주문 관리 — 결제 전 취소, 결제 뒤 취소 요청, 받은 뒤 반품·교환 신청. 신청 폼은 한 번에 하나만 펼친다.
 * 발송된 결제 주문은 취소 대신 이유와 다음 길(반품·교환, 안 되면 메일)을 보인다.
 */
interface OrderActionsProps {
  order: Order;
  claims: Claim[];
  /** 주문·내역을 다시 읽어 화면에 반영하고 돌려준다(못 받으면 null) */
  reload: () => Promise<{ claims: Claim[] } | null>;
}

export default function OrderActions({ order, claims, reload }: OrderActionsProps) {
  const t = useTranslations("orders");
  const tc = useTranslations("claims");

  // 결제 전 주문 취소 — 연타의 두 번째가 '취소할 수 없어요'로 뜨지 않게 같은 잠금을 쓴다(키는 쓰지 않는다)
  const { busy, run } = useSubmitLock();
  const [confirmCancel, setConfirmCancel] = useState(false);
  // 신청 폼은 한 번에 하나만 펼친다(취소·반품·교환)
  const [openForm, setOpenForm] = useState<ClaimFormType | null>(null);
  // 신청 종류마다 멱등키 하나 — 폼이 닫혀도 남고, 신청이 됐을 때만 바뀐다
  const keys = useClaimKeys();
  const [error, setError] = useState<string | null>(null);

  // 결제 전 → 바로 취소(한 번 더 묻는다). 결제했고 아직 안 보냄 → 취소 요청(사유 폼이 확인 단계)
  // 서버(결제 전 취소)와 같은 조건 — 멈춘 자동 환불(status pending·결제 refunding)은 결제 전이 아니다
  const canCancel = order.paymentStatus === "pending";
  const canCancelPaid = canRequestCancel(order, claims);
  // 받은 뒤 → 반품·교환 신청(조건이 같다 — 기한·진행 중 신청은 rules 가 본다)
  // 기한은 화면을 연 때 기준(렌더마다 시계를 읽지 않는다)
  const [now] = useState(Date.now);
  const canAfterDelivery = canRequestAfterDelivery(order, claims, now);

  const open = (form: ClaimFormType) => {
    setError(null);
    setOpenForm(form);
  };
  const closeForm = () => setOpenForm(null);
  const formDone = (type: ClaimFormType) => async () => {
    keys.renew(type);
    setOpenForm(null);
    await reload();
  };
  // 실패로 보여도 서버에선 됐을 수 있다(응답만 늦음) — 다시 읽어 그 종류의 새 신청이 생겼으면 된 것으로 본다
  const formFailed = (type: ClaimFormType) => async () => {
    const known = new Set(claims.filter((c) => c.type === type).map((c) => c.claimId));
    const next = await reload();
    if (next?.claims.some((c) => c.type === type && !known.has(c.claimId))) {
      keys.renew(type);
      setOpenForm(null);
    }
  };

  // 발송된 결제 주문은 취소 버튼이 사라진 자리에 이유와 다음 길(반품·교환, 안 되면 메일)을 둔다 — 막다른 화면이 되지 않게
  const isShipped = isShippedPaid(order);
  // '받은 뒤 반품·교환' 안내는 배송 중일 때만 — 받은 뒤엔 버튼이 바로 있거나, 이미 신청이 진행 중이다(그때 상태는 반품·교환 진행 중)
  const showInTransitNote = order.state === "shipping";

  if (!canCancel && !canCancelPaid && !canAfterDelivery && !isShipped) return null;

  const handleCancel = () =>
    run(async () => {
      setError(null);
      try {
        await api.cancelOrder(order.orderId);
        setConfirmCancel(false);
        await reload();
      } catch (err) {
        // 결제 전 취소에서만 나는 막힘(토스를 못 읽음·승인 처리 중)은 이 버튼의 말로 — 취소 요청(환불)의 503 과 뜻이 다르다
        const code = err instanceof ApiClientError ? err.code : "";
        let errorMessage: string;
        if (PENDING_CANCEL_ERRORS.includes(code)) {
          const messageKey = `cancelError.${code}`;
          errorMessage = t(messageKey);
        } else {
          const errorKey = claimErrorKey(err);
          errorMessage = tc(errorKey);
        }
        setError(errorMessage);
        // 토스가 이미 승인해 서버가 결제완료로 확정했다 — 다시 읽어 결제된 주문(취소 요청 버튼)을 보여 준다
        if (err instanceof ApiClientError && err.code === "ORDER_ALREADY_PAID") {
          setConfirmCancel(false);
          await reload();
        }
      }
    });

  return (
    <section className={`mb-[28px] ${ORDER_BOX}`}>
      <h2 className={ORDER_SECTION_TITLE}>{t("manage")}</h2>

      <div className="flex flex-col gap-[16px]">
        {showInTransitNote && (
          <p className="m-0 text-[14px] leading-[1.6] text-ink">{t("shippedNoCancel")}</p>
        )}
        {error && <ErrorNote text={error} />}

        {/* 결제 대기 주문의 취소는 보조 — 주 버튼은 위 '이 주문 결제하기'(UX 리뷰 E3) */}
        {canCancel &&
          (!confirmCancel ? (
            <Button
              variant="secondary"
              size="sm"
              className="self-start"
              disabled={busy}
              onClick={() => {
                setError(null);
                setConfirmCancel(true);
              }}
            >
              {t("cancelOrder")}
            </Button>
          ) : (
            <div className="flex flex-wrap items-center gap-[8px]">
              <span className="w-full text-[15px] text-ink">{t("cancelConfirm")}</span>
              <Button variant="danger" size="sm" disabled={busy} onClick={handleCancel}>
                {busy ? "…" : t("cancelYes")}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => setConfirmCancel(false)}
              >
                {t("cancelNo")}
              </Button>
            </div>
          ))}

        {canCancelPaid &&
          (openForm !== "cancel" ? (
            <Button
              variant="danger"
              size="sm"
              className="self-start"
              disabled={busy}
              onClick={() => open("cancel")}
            >
              {t("requestCancel")}
            </Button>
          ) : (
            <CancelRequestForm
              order={order}
              claims={claims}
              idempotencyKey={keys.keyFor("cancel")}
              onClose={closeForm}
              onDone={formDone("cancel")}
              onFailed={formFailed("cancel")}
            />
          ))}

        {canAfterDelivery && (
          <>
            <div className="flex flex-wrap gap-[8px]">
              {openForm !== "return" && (
                <Button variant="secondary" size="sm" onClick={() => open("return")}>
                  {t("requestReturn")}
                </Button>
              )}
              {openForm !== "exchange" && (
                <Button variant="secondary" size="sm" onClick={() => open("exchange")}>
                  {t("requestExchange")}
                </Button>
              )}
            </div>
            {openForm === "return" && (
              <ReturnRequestForm
                order={order}
                claims={claims}
                idempotencyKey={keys.keyFor("return")}
                onClose={closeForm}
                onDone={formDone("return")}
                onFailed={formFailed("return")}
              />
            )}
            {openForm === "exchange" && (
              <ExchangeRequestForm
                order={order}
                claims={claims}
                idempotencyKey={keys.keyFor("exchange")}
                onClose={closeForm}
                onDone={formDone("exchange")}
                onFailed={formFailed("exchange")}
              />
            )}
          </>
        )}

        {isShipped && <ContactNote />}
      </div>
    </section>
  );
}

/* ─── 하위 컴포넌트 ─────────────────────────── */

/** 화면에서 안 되는 일(기한 지난 반품·진행 중인 일 묻기)의 길 — 고객센터 메일 */
function ContactNote() {
  const t = useTranslations("orders");
  return (
    <p className="m-0 text-[13px] leading-[1.6] text-grey">
      {t.rich("contact", {
        email: BUSINESS.email,
        mail: (chunks) => (
          <a
            href={`mailto:${BUSINESS.email}`}
            className="text-ink underline underline-offset-[3px]"
          >
            {chunks}
          </a>
        ),
      })}
    </p>
  );
}

function ErrorNote({ text }: { text: string }) {
  return (
    <p role="alert" className="m-0 text-[14px] text-alert">
      {text}
    </p>
  );
}
