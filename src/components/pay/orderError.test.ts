import { describe, expect, it } from "vitest";

import ko from "@/messages/ko.json";
import { ApiClientError } from "@/lib/api";

import { isPriceChanged, orderErrorKey } from "./orderError";

describe("orderErrorKey", () => {
  it("아는 코드(품절) → 그 코드의 문구", () => {
    expect(orderErrorKey(new ApiClientError("OUT_OF_STOCK", "", 409))).toBe("error.OUT_OF_STOCK");
  });

  it("모르는 코드 → GENERIC", () => {
    expect(orderErrorKey(new ApiClientError("SOMETHING_ELSE", "", 400))).toBe("error.GENERIC");
  });

  it("회원 정보가 없다(탈퇴를 마친 계정의 남은 로그인) → 일시적인 문제가 아니라 다시 로그인 안내", () => {
    expect(orderErrorKey(new ApiClientError("ACCOUNT_NOT_FOUND", "", 403))).toBe(
      "error.AUTH_REQUIRED",
    );
  });

  it("ApiClientError 가 아닌 실패(네트워크·결제창) → GENERIC", () => {
    expect(orderErrorKey(new TypeError("Failed to fetch"))).toBe("error.GENERIC");
  });

  it("고르는 키는 모두 checkout 메시지에 있다", () => {
    const codes = [
      "ADDRESS_NOT_FOUND",
      "OUT_OF_STOCK",
      "AUTH_REQUIRED",
      "SALES_NOT_OPEN",
      "ORDER_TOTAL_MISMATCH",
      "ITEM_NOT_PURCHASABLE",
      "RATE_LIMITED",
    ];
    for (const code of codes) {
      expect(orderErrorKey(new ApiClientError(code, "", 400))).toBe(`error.${code}`);
      expect(ko.checkout.error).toHaveProperty(code);
    }
  });
});

describe("isPriceChanged", () => {
  it("주문 단계의 금액 다름만 — 새로고침하면 풀린다", () => {
    expect(isPriceChanged(new ApiClientError("ORDER_TOTAL_MISMATCH", "", 409))).toBe(true);
    expect(isPriceChanged(new ApiClientError("OUT_OF_STOCK", "", 409))).toBe(false);
  });
});
