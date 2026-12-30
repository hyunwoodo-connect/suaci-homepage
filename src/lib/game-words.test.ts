import { afterEach, describe, expect, it } from "vitest";

import { asLocale, say } from "./game-words";

const TAP = { ko: "{n}번 톡", en: "Tap {n}", ja: "{n}回タップ" };

describe("game-words", () => {
  afterEach(() => {
    document.documentElement.lang = "";
  });

  it("say: 페이지 언어의 말을 고르고 자리에 값을 넣는다", () => {
    document.documentElement.lang = "ja";
    expect(say(TAP, { n: 3 })).toBe("3回タップ");
  });

  it("asLocale: 모르는 언어 → 한국어", () => {
    expect(asLocale("fr")).toBe("ko");
  });
});
