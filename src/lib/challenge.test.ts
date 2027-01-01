import { describe, expect, it } from "vitest";

import { challengeUrl, judgeDuel, validChallengeCode } from "./challenge";

describe("challenge", () => {
  it.each([
    ["seconds", 40, 43.2, "win"],
    ["seconds", 50, 43.2, "lose"],
    ["seconds", 43.21, 43.2, "tie"],
    ["score", 900, 800, "win"],
    ["score", 700, 800, "lose"],
  ] as const)("%s %s 대 %s → %s", (kind, mine, theirs, verdict) => {
    expect(judgeDuel({ kind, value: mine }, { kind, value: theirs })).toBe(verdict);
  });

  it("초와 점수는 견주지 않는다", () => {
    expect(judgeDuel({ kind: "score", value: 1 }, { kind: "seconds", value: 1 })).toBeNull();
  });

  it("주소에서 온 코드는 모양이 맞을 때만 쓴다", () => {
    const codes = ["abcde12345", "../etc/pass", "", ["abcde12345"], undefined];
    expect(codes.map(validChallengeCode)).toEqual([
      "abcde12345",
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("보낼 주소는 그 게임으로 바로 간다", () => {
    const url = challengeUrl("https://takesuaci.com", "claw", "abcde12345");
    expect(url).toBe("https://takesuaci.com/refresh/claw?vs=abcde12345");
  });
});
