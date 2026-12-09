import { describe, expect, it } from "vitest";

import {
  PRODUCT_NOTICE,
  PRODUCT_NOTICE_KEYS,
  productNoticeRows,
  usageText,
} from "./product-notice";

describe("product-notice", () => {
  it("고시 11칸이 원문 순서로, 칸마다 값 또는 사유가 세 언어 모두 있다", () => {
    expect(PRODUCT_NOTICE_KEYS).toHaveLength(11);
    for (const locale of ["ko", "en", "ja"] as const) {
      const rows = productNoticeRows(locale);
      expect(rows.map((r) => r.key)).toEqual([...PRODUCT_NOTICE_KEYS]);
      expect(rows.every((r) => r.text.length > 0)).toBe(true);
    }
  });

  it("값이 없는 칸은 사유를 보이고 isPending — 값과 사유를 같이 두지 않는다", () => {
    const expiry = productNoticeRows("ko").find((r) => r.key === "expiry");
    expect(expiry).toEqual({ key: "expiry", text: "상품 입고 후 표시 예정", isPending: true });
    for (const row of Object.values(PRODUCT_NOTICE)) {
      expect(row.value === null).toBe(row.pending !== undefined);
    }
  });

  it("포장의 확정 문구를 그대로 쓴다 — 사용방법·제조업자·제조국은 값이 있고, 남은 빈칸은 사용기한뿐", () => {
    expect(usageText("ko")).toBe(
      "두 층으로 나뉜 제형이에요. 사용 전 가볍게 흔들고, 눈을 감은 채 얼굴에서 20~30cm 떨어져 2~3회 뿌려 주세요.",
    );
    const rows = productNoticeRows("ko");
    const pending = rows.filter((row) => row.isPending).map((row) => row.key);
    expect(pending).toEqual(["expiry"]);
    const maker = rows.find((row) => row.key === "maker")?.text ?? "";
    expect(maker).toContain(
      "화장품제조업자: (주)에스엘씨, 대구광역시 달성군 논공읍 비슬로262길 59-9",
    );
    expect(rows.find((row) => row.key === "origin")?.text).toBe("대한민국");
  });
});
