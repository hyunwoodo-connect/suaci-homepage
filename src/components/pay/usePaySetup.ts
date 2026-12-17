"use client";

import { useEffect, useMemo, useState } from "react";

import { useTranslations } from "next-intl";

import { DELIVERY_MEMOS } from "@/constants/checkout";
import { readSavedMemo } from "@/lib/checkout/memo";
import { availableMethods, browserPaymentAdapters, paymentEnv } from "@/lib/payment/providers";
import { isTestClientKey } from "@/lib/payment/toss";
import { useSalesLock } from "@/lib/sales/sales-lock";

/**
 * 결제 화면 둘(주문서·재구매 시트)이 같이 쓰는 준비 — 열린 결제 수단, 판매 막힘, 테스트 결제 알림, 배송 메모.
 * 두 화면의 규칙이 같아야 손님이 어느 쪽에서 사도 같은 일이 일어난다(UX 리뷰 D2). 결제 수단의 처음 값과 결제 시작은 화면마다 다르다.
 */
export function usePaySetup() {
  const t = useTranslations("pay");

  // 어댑터 목록 — 토스 클라이언트 키가 있으면 토스 결제창, 개발·목업이면 목업
  const adapters = useMemo(() => browserPaymentAdapters(), []);
  const methods = useMemo(() => availableMethods(adapters), [adapters]);
  // 출시 전 구매 차단(#286) — 막혀 있으면 결제 버튼을 '출시 예정'(시작 날짜를 알면 그 날짜)으로 막는다(서버도 막는다)
  const salesLock = useSalesLock();
  const ready = adapters.length > 0 && !salesLock.locked;
  const lockedLabel = salesLock.opensOn
    ? t("bar.salesStartsOn", { date: salesLock.opensOn })
    : t("bar.comingSoon");
  const { tossClientKey } = paymentEnv();
  // 카드 심사 동안 운영도 토스 테스트 키로 연다 — 손님이 실제로 산 줄 알지 않게 알린다
  const isTestPayment = isTestClientKey(tossClientKey);

  const [memo, setMemo] = useState<string>(DELIVERY_MEMOS[0]);
  const [isCustomMemo, setIsCustomMemo] = useState(false);
  // 지난번 메모는 마운트 뒤에 읽는다(렌더 중 storage 접근 금지, setState 는 .then 안 — 린트)
  useEffect(() => {
    Promise.resolve().then(() => {
      const saved = readSavedMemo();
      if (saved) {
        setMemo(saved.memo);
        if (saved.isCustom) setIsCustomMemo(true);
      }
    });
  }, []);
  // MemoPicker 에 그대로 넘긴다 — 칩을 고르면 직접 쓰기를 닫고, '직접 쓸게요'면 빈 칸에서 시작
  const memoPicker = {
    memo,
    isCustom: isCustomMemo,
    onPick: (picked: string) => {
      setMemo(picked);
      setIsCustomMemo(false);
    },
    onCustom: () => {
      setIsCustomMemo(true);
      setMemo("");
    },
    onType: setMemo,
  };

  return { adapters, methods, salesLock, ready, lockedLabel, isTestPayment, memo, memoPicker };
}
