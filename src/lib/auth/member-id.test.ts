import { describe, expect, it } from "vitest";

import { memberIdOf } from "./member-id";

describe("memberIdOf", () => {
  it("토큰의 회원 번호를 읽는다 — base64url 로 적힌 것도", () => {
    const claims = btoa(JSON.stringify({ sub: "m-1", note: "??>>~~" }));
    const body = claims.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    expect(memberIdOf(`head.${body}.sign`)).toBe("m-1");
  });

  it.each(["", "t", "a.b.c", `a.${btoa("{}")}.c`])("읽을 수 없는 토큰(%s) → null", (token) => {
    expect(memberIdOf(token)).toBeNull();
  });
});
