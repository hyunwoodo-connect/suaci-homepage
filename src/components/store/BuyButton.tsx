"use client";

import { useCallback, useEffect, useState } from "react";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";

import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { CHECKOUT_PRICING } from "@/constants/checkout";
import { PRODUCT } from "@/constants/product";
import WithdrawnNotice from "@/components/account/WithdrawnNotice";
import LoginSheet from "@/components/pay/LoginSheet";
import ReBuySheet from "@/components/pay/ReBuySheet";
import ResumePrompt from "@/components/pay/ResumePrompt";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth/auth-context";
import { formatKRW } from "@/lib/format";
import { canTakePayment, paymentEnv } from "@/lib/payment/providers";
import { useSalesLock } from "@/lib/sales/sales-lock";
import type { CheckoutDefaults } from "@/types";

/** 버튼에 닿을 때 흩어지는 점의 수 */
const PUFF_DOTS = 14;

interface BuyButtonProps {
  /** true 면 수량 −/+ 를 같이 둔다(제품 화면). 홈은 한 개로 바로 산다 */
  hasQuantity?: boolean;
}

/**
 * 스토어의 구매 버튼 — 사이트의 구매는 전부 여기서 시작한다. "두 번 클릭이면 구매 끝"(오너 #93):
 * 사기 = (로그인 시트 →) 재구매 시트 → 결제창. 기본 배송지가 없으면 주문서로. 시트와 결제는 전과 같다.
 * 결제를 받기 전(토스 키 전)에도 버튼은 열어 둔다(카드 심사자가 흐름을 본다) — 결제 버튼 자리에서 '결제 준비 중'으로 멈춘다.
 * 판매를 막아 두면(#286) '출시 예정'으로 막고 출시 알림 길만 남긴다.
 */
export default function BuyButton({ hasQuantity = false }: BuyButtonProps) {
  const t = useTranslations("pay.bar");
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const { status } = useAuth();

  const [qty, setQty] = useState(1);
  const [sheet, setSheet] = useState<"login" | CheckoutDefaults | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [hasAutoOpened, setHasAutoOpened] = useState(false);
  const [puff, setPuff] = useState<PuffDot[]>([]);

  const env = paymentEnv();
  const paymentsOpen = canTakePayment(env);
  const salesLock = useSalesLock();
  const salesDate = salesLock.opensOn;
  const soonText = salesDate ? t("salesSoon", { date: salesDate }) : t("soon");
  const showNotify = !paymentsOpen || salesLock.locked;
  // 여러 개를 고르면 버튼에 합계를 같이 — 한 개일 때 가격은 바로 위 글에 있다
  const totalPrice = CHECKOUT_PRICING.price * qty;
  const total = formatKRW(totalPrice);
  const buyLabel = qty > 1 ? `${total} · ${t("buy")}` : t("buy");

  const buy = useCallback(
    async (qtyOverride?: number) => {
      if (isBusy) return;
      const q = qtyOverride ?? qty;
      if (qtyOverride) setQty(qtyOverride);
      if (status !== "authenticated") {
        setSheet("login");
        return;
      }
      setIsBusy(true);
      try {
        const defaults = await api.getCheckoutDefaults();
        if (!defaults.address) {
          router.push(`/checkout?qty=${String(q)}`);
          return;
        }
        setSheet(defaults);
      } catch {
        // defaults 를 못 읽어도 구매는 막지 않는다 — 주문서에서 고르면 된다
        router.push(`/checkout?qty=${String(q)}`);
      } finally {
        setIsBusy(false);
      }
    },
    [isBusy, qty, router, status],
  );

  // 로그인에서 ?buy=1&qty=N 으로 돌아오면 고른 수량 그대로 시트를 이어서 연다
  useEffect(() => {
    if (hasAutoOpened || status === "loading" || search.get("buy") !== "1") return;
    setHasAutoOpened(true);
    const qtyParam = search.get("qty");
    const resumedQty = parseQty(qtyParam);
    void buy(resumedQty);
  }, [hasAutoOpened, buy, search, status]);

  function scatter() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const dots = makePuff();
    setPuff(dots);
  }

  return (
    <div className="flex flex-col items-start gap-[10px]">
      <WithdrawnNotice />
      <ResumePrompt
        onResume={(resumeQty) => {
          // 아까 하던 주문·담아 둔 수량 그대로 시트를 연다
          void buy(resumeQty);
        }}
      />
      <div className="flex items-center gap-[12px]">
        {hasQuantity && (
          <div
            role="group"
            aria-label={t("buy")}
            className="flex h-[56px] items-center border border-store-type"
          >
            <button
              type="button"
              aria-label={t("decrease")}
              disabled={qty <= 1}
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              className="h-full w-[44px] cursor-pointer text-[19px] disabled:opacity-30"
            >
              −
            </button>
            <span className="num w-[22px] text-center text-[17px]" aria-live="polite">
              {qty}
            </span>
            <button
              type="button"
              aria-label={t("increase")}
              disabled={qty >= PRODUCT.maxQuantity}
              onClick={() => setQty((q) => Math.min(PRODUCT.maxQuantity, q + 1))}
              className="h-full w-[44px] cursor-pointer text-[19px] disabled:opacity-30"
            >
              +
            </button>
          </div>
        )}
        {salesLock.locked ? (
          // 판매 전 — 누를 수 없는 버튼에 '출시 예정'이나 판매 시작 날짜(서버도 주문·결제 승인을 막는다)
          <button
            type="button"
            disabled
            className="flex h-[56px] cursor-not-allowed items-center whitespace-nowrap bg-store-type/60 px-[26px] text-[17px] font-semibold text-ink"
          >
            {salesDate ? t("salesStartsOn", { date: salesDate }) : t("comingSoon")}
          </button>
        ) : (
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => {
              void buy();
            }}
            onPointerEnter={scatter}
            onFocus={scatter}
            className="store-puff relative flex h-[56px] cursor-pointer items-center whitespace-nowrap bg-store-type px-[34px] text-[17px] font-semibold lowercase text-ink group-data-[view=home]/shell:max-md:h-[46px] group-data-[view=home]/shell:max-md:px-[26px]"
          >
            <span className="num">{buyLabel}</span>
            {puff.map((dot) => (
              <i key={dot.id} aria-hidden="true" style={dot.style} />
            ))}
          </button>
        )}
      </div>
      {showNotify && (
        // 결제를 열기 전에도 사기는 결제 직전까지 간다(카드 심사) — 출시 알림 길은 여기 남긴다
        <Link
          href="/notify"
          className="flex min-h-[44px] items-center gap-[6px] text-[13px] font-normal md:min-h-0"
        >
          {salesLock.locked ? soonText : t("soon")}
          <span className="font-medium underline underline-offset-[3px]">{t("notify")}</span>
        </Link>
      )}
      {sheet === "login" && (
        <LoginSheet
          next={`${pathname}?buy=1&qty=${String(qty)}`}
          onClose={() => {
            setSheet(null);
          }}
        />
      )}
      {sheet !== null && sheet !== "login" && (
        <ReBuySheet
          qty={qty}
          defaults={sheet}
          onClose={() => {
            setSheet(null);
          }}
        />
      )}
    </div>
  );
}

/* ─── 내부 ─────────────────────────── */

/** 흩어지는 점 하나 — 어디로 날아갈지(--x, --y)를 CSS 에 넘긴다 */
interface PuffDot {
  id: string;
  style: React.CSSProperties;
}

/** 버튼 한가운데서 사방으로 흩어질 점들. 부를 때마다 새 묶음이라 같은 움직임이 다시 돈다 */
function makePuff(): PuffDot[] {
  const now = Date.now();
  const burst = String(now);
  return Array.from({ length: PUFF_DOTS }, (_, i) => {
    const angle = Math.random() * Math.PI * 2;
    const reach = 40 + Math.random() * 60;
    const x = Math.cos(angle) * reach;
    const y = Math.sin(angle) * reach;
    return {
      id: `${burst}-${String(i)}`,
      style: { "--x": `${String(x)}px`, "--y": `${String(y)}px` } as React.CSSProperties,
    };
  });
}

/** 돌아온 주소의 수량 — 1~최대 정수만, 아니면 undefined(지금 고른 수량) */
function parseQty(raw: string | null): number | undefined {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= PRODUCT.maxQuantity ? n : undefined;
}
