import { ApiClientError, isAuthRequired } from "@/lib/api";

/** 주문을 만들다 실패한 이유 중 손님에게 따로 알리는 코드 — 메시지 `checkout.error.{code}` */
const KNOWN_ORDER_ERRORS = [
  "ADDRESS_NOT_FOUND",
  "OUT_OF_STOCK",
  "AUTH_REQUIRED",
  "SALES_NOT_OPEN",
  "ORDER_TOTAL_MISMATCH",
  "ITEM_NOT_PURCHASABLE",
  "RATE_LIMITED",
] as const;

/**
 * 결제 시작(주문 만들기·결제창 열기) 실패 → `checkout` 메시지 키. 주문서와 재구매 시트가 같은 문구를 쓴다.
 * 모르는 코드·네트워크 오류·결제창 오류는 '일시적인 문제'(GENERIC). 로그인이 풀린 것으로 다루는 실패(탈퇴한 계정의 남은 로그인 포함)는
 * 다시 로그인 안내 — '잠시 후 다시'라고 하면 손님이 같은 버튼만 다시 누른다
 */
export function orderErrorKey(err: unknown): string {
  if (isAuthRequired(err)) return "error.AUTH_REQUIRED";
  return err instanceof ApiClientError &&
    (KNOWN_ORDER_ERRORS as readonly string[]).includes(err.code)
    ? `error.${err.code}`
    : "error.GENERIC";
}

/** 화면의 가격이 옛 것이라 주문이 막혔나 — 새로고침해야 풀린다(`ReloadPriceButton`) */
export function isPriceChanged(err: unknown): boolean {
  return err instanceof ApiClientError && err.code === "ORDER_TOTAL_MISMATCH";
}
