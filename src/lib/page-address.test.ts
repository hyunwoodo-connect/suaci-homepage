import { describe, expect, it } from "vitest";

import { pageAddress } from "./page-address";

describe("pageAddress", () => {
  it("기본 언어의 스토리 → 접두사 없는 제 주소와 세 언어의 주소", () => {
    expect(pageAddress("ko", "/story")).toEqual({
      canonical: "/story",
      languages: { ko: "/story", en: "/en/story", ja: "/ja/story" },
    });
  });

  it("일본어 홈 → /ja", () => {
    expect(pageAddress("ja", "/")?.canonical).toBe("/ja");
  });
});
