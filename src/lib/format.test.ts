import { describe, it, expect } from "vitest";
import { formatKRW, formatDateKST, itemName, formatDateTimeKST } from "./format";

describe("format", () => {
  it("formatKRW: 천단위 콤마 + ₩", () => {
    expect(formatKRW(38000)).toBe("₩38,000");
  });
  it("formatDateKST: ms → YYYY.MM.DD", () => {
    // 2026-07-20T00:00:00+09:00 = 1784041200000
    expect(formatDateKST(1784041200000)).toMatch(/^2026\.07\.\d{2}$/);
  });
});

describe("itemName", () => {
  const item = {
    productName: "take 01 facial relief serum mist",
    productNameKo: "테이크 01 페이셜 릴리프 세럼 미스트",
  };
  it("한국어 화면 → 한국어 이름, 없으면(옛 주문) 원래 이름", () => {
    expect(itemName(item, "ko")).toBe("테이크 01 페이셜 릴리프 세럼 미스트");
    expect(itemName({ productName: "mist" }, "ko")).toBe("mist");
  });
  it("영어·일본어 화면 → 원래(영문) 이름", () => {
    expect(itemName(item, "en")).toBe("take 01 facial relief serum mist");
    expect(itemName(item, "ja")).toBe("take 01 facial relief serum mist");
  });
});

describe("formatDateTimeKST", () => {
  it("UTC 15:05 → KST 다음 날 00:05(24시간)", () => {
    expect(formatDateTimeKST(Date.parse("2026-11-09T15:05:00Z"))).toBe("2026.11.10 00:05");
  });
});
