import { describe, expect, it } from "vitest";

import { ApiClientError } from "@/lib/api";
import ko from "@/messages/ko.json";

import { authErrorKey, confirmErrorKey, isNotConfirmed, needsNewSignup } from "./auth-errors";

const failure = (code: string) => new ApiClientError(code, "", 400);

describe("authErrorKey", () => {
  it.each([
    "AUTH_EMAIL_EXISTS",
    "AUTH_SIGNUP_PENDING",
    "AUTH_SIGNUP_INCOMPLETE",
    "AUTH_CODE_INVALID",
    "AUTH_RATE_LIMITED",
  ])("%s → 그 코드의 문구(카탈로그에 있다)", (code) => {
    expect(authErrorKey(failure(code))).toBe(`errors.${code}`);
    expect(ko.auth.errors).toHaveProperty(code);
  });

  it("모르는 코드·네트워크 오류 → 입력을 다시 확인하라는 문구", () => {
    expect(authErrorKey(failure("SOMETHING"))).toBe("error");
    expect(authErrorKey(new TypeError("Failed to fetch"))).toBe("error");
  });
});

describe("confirmErrorKey", () => {
  it("비밀번호가 다르다(401) → 다른 가입이 진행 중, 처음부터 다시", () => {
    const key = confirmErrorKey(failure("AUTH_INVALID_CREDENTIALS"));
    expect(key).toBe("errors.confirmOtherSignup");
    expect(needsNewSignup(key)).toBe(true);
  });

  it("끝까지 저장되지 않은 가입 → 처음부터 다시, 코드가 틀림 → 다시 받으면 된다", () => {
    expect(needsNewSignup(confirmErrorKey(failure("AUTH_SIGNUP_INCOMPLETE")))).toBe(true);
    expect(needsNewSignup(confirmErrorKey(failure("AUTH_CODE_INVALID")))).toBe(false);
    expect(needsNewSignup(null)).toBe(false);
  });
});

describe("isNotConfirmed", () => {
  it("AUTH_NOT_CONFIRMED 만", () => {
    expect(isNotConfirmed(failure("AUTH_NOT_CONFIRMED"))).toBe(true);
    expect(isNotConfirmed(failure("AUTH_INVALID_CREDENTIALS"))).toBe(false);
  });
});
