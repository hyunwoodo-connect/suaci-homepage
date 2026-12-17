"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";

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
  /** 왼쪽 글의 폭(440px)을 채운다 — 제품 화면. 없으면 글자만큼 */
  isWide?: boolean;
  /** 폰에서 buy 줄이 화면 밖에 있는 동안 아래에 구매 띠를 붙인다 — 제품 화면(넓은 화면은 왼쪽이 늘 보여 필요 없다) */
  hasPhoneBar?: boolean;
}

/**
 * 스토어의 구매 버튼 — 사이트의 구매는 전부 여기서 시작한다. "두 번 클릭이면 구매 끝"(오너 #93):
 * 사기 = (로그인 시트 →) 재구매 시트 → 결제창. 기본 배송지가 없으면 주문서로. 시트와 결제는 전과 같다.
 * 결제를 받기 전(토스 키 전)에도 버튼은 열어 둔다(카드 심사자가 흐름을 본다) — 결제 버튼 자리에서 '결제 준비 중'으로 멈춘다.
 * 판매를 막아 두면(#286) '출시 예정'으로 막고 출시 알림 길만 남긴다.
 */
export default function BuyButton({
  hasQuantity = false,
  isWide = false,
  hasPhoneBar = false,
}: BuyButtonProps) {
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
  // 폰의 아래 구매 띠 — buy 줄이 화면에 없고, 아직 화면 끝(아래 링크)에 닿지 않은 동안만 보인다
  const rowRef = useRef<HTMLDivElement>(null);
  const [isRowSeen, setIsRowSeen] = useState(true);
  const [isEndSeen, setIsEndSeen] = useState(false);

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

  useEffect(() => {
    const row = rowRef.current;
    const end = document.querySelector(".store-foot");
    if (!hasPhoneBar || !row || !end || !("IntersectionObserver" in window)) return;
    const rowWatch = watchSeen(row, setIsRowSeen);
    const endWatch = watchSeen(end, setIsEndSeen);
    return () => {
      rowWatch.disconnect();
      endWatch.disconnect();
    };
  }, [hasPhoneBar]);
  const isBarShown = !isRowSeen && !isEndSeen && sheet === null;

  return (
    <div className={`flex flex-col gap-[10px] ${isWide ? "w-full max-w-[440px]" : "items-start"}`}>
      <WithdrawnNotice />
      <ResumePrompt
        onResume={(resumeQty) => {
          // 아까 하던 주문·담아 둔 수량 그대로 시트를 연다
          void buy(resumeQty);
        }}
      />
      <div ref={rowRef} className="flex items-center gap-[12px]">
        {hasQuantity && <QuantityStepper qty={qty} onChange={setQty} />}
        {salesLock.locked ? (
          // 판매 전 — 누를 수 없는 버튼에 '출시 예정'이나 판매 시작 날짜(서버도 주문·결제 승인을 막는다)
          <button
            type="button"
            disabled
            className={`flex h-[56px] cursor-not-allowed items-center whitespace-nowrap bg-grey px-[26px] text-[17px] font-semibold text-paper ${isWide ? "flex-1 justify-center" : ""}`}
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
            className={`store-puff relative flex h-[56px] cursor-pointer items-center transition-transform duration-150 active:scale-[0.97] whitespace-nowrap bg-ink px-[34px] text-[17px] font-semibold lowercase text-paper group-data-[view=home]/shell:max-md:h-[52px] ${isWide ? "flex-1 justify-center" : ""}`}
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
      {hasPhoneBar && !salesLock.locked && (
        <PhoneBuyBar
          isShown={isBarShown}
          total={total}
          onBuy={() => {
            void buy();
          }}
        />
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

/* ─── 하위 컴포넌트 ─────────────────────────── */

interface QuantityStepperProps {
  qty: number;
  onChange: Dispatch<SetStateAction<number>>;
}

/** 수량 −/+ — 1 개부터 `PRODUCT.maxQuantity` 까지 */
function QuantityStepper({ qty, onChange }: QuantityStepperProps) {
  const t = useTranslations("pay.bar");
  return (
    <div
      role="group"
      aria-label={t("buy")}
      className="flex h-[56px] items-center border border-ink"
    >
      <button
        type="button"
        aria-label={t("decrease")}
        disabled={qty <= 1}
        onClick={() => onChange((q) => Math.max(1, q - 1))}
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
        onClick={() => onChange((q) => Math.min(PRODUCT.maxQuantity, q + 1))}
        className="h-full w-[44px] cursor-pointer text-[19px] disabled:opacity-30"
      >
        +
      </button>
    </div>
  );
}

interface PhoneBuyBarProps {
  /** buy 줄이 화면 밖이고, 화면 끝(아래 링크)에 닿지 않았고, 시트가 닫혀 있을 때만 */
  isShown: boolean;
  /** 지금 수량의 합계(표시용) */
  total: string;
  onBuy: () => void;
}

/** 폰의 아래 구매 띠 — 보이지 않는 동안은 읽히지도 눌리지도 않는다(inert) */
function PhoneBuyBar({ isShown, total, onBuy }: PhoneBuyBarProps) {
  const t = useTranslations("pay.bar");
  const tStore = useTranslations("store");
  return (
    <div
      data-shown={isShown}
      aria-hidden={!isShown}
      inert={!isShown}
      className="store-buy-bar fixed inset-x-0 bottom-0 z-[25] flex items-center gap-[14px] border-t border-ink bg-paper px-[20px] pb-[calc(env(safe-area-inset-bottom,0px)+10px)] pt-[10px] transition-transform duration-300 ease-rise data-[shown=false]:translate-y-full md:hidden"
    >
      <p className="m-0 min-w-0 flex-1 leading-[1.25]">
        <span className="block truncate text-[13px] font-normal">{tStore("take")}</span>
        <span className="num block text-[19px] font-medium tracking-[-0.02em]">{total}</span>
      </p>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={onBuy}
        className="flex h-[48px] cursor-pointer items-center whitespace-nowrap bg-ink px-[30px] text-[16px] font-semibold text-paper transition-transform duration-150 active:scale-[0.97]"
      >
        {t("buy")}
      </button>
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

/** 요소가 화면에 보이는지를 지켜본다 — 바뀔 때마다 알려 준다 */
function watchSeen(el: Element, onChange: (isSeen: boolean) => void): IntersectionObserver {
  const watch = new IntersectionObserver((entries) => {
    const last = entries.at(-1);
    if (last) onChange(last.isIntersecting);
  });
  watch.observe(el);
  return watch;
}

/** 돌아온 주소의 수량 — 1~최대 정수만, 아니면 undefined(지금 고른 수량) */
function parseQty(raw: string | null): number | undefined {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= PRODUCT.maxQuantity ? n : undefined;
}
