import { act, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ko from "@/messages/ko.json";
import { AuthProvider } from "@/lib/auth/auth-context";
import { tokenStore } from "@/lib/auth/token-store";

const { signup, confirm, login, resendCode, getMe, push } = vi.hoisted(() => ({
  signup: vi.fn(),
  confirm: vi.fn(),
  login: vi.fn(),
  resendCode: vi.fn(),
  getMe: vi.fn(),
  push: vi.fn(),
}));
vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, api: { signup, confirm, login, resendCode, getMe, logout: vi.fn() } };
});
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
  usePathname: () => "/signup",
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={typeof href === "string" ? href : "#"}>{children}</a>
  ),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));

import { ApiClientError } from "@/lib/api";

import SignupPage from "./page";

async function renderPage() {
  await act(async () => {
    render(
      <NextIntlClientProvider locale="ko" messages={ko}>
        <AuthProvider>
          <SignupPage />
        </AuthProvider>
      </NextIntlClientProvider>,
    );
  });
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function fillForm(password: string, confirm: string) {
  fill("이름", "지우");
  fill("이메일", "jiwoo@example.com");
  fill("비밀번호", password);
  fill("비밀번호 확인", confirm);
  fireEvent.click(screen.getByLabelText("모두 동의"));
}

async function submit() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "가입하기" }));
  });
}

/** 가입 요청을 보내 인증 코드 걸음까지 간다 */
async function reachConfirmStep() {
  signup.mockResolvedValue({ email: "jiwoo@example.com" });
  await renderPage();
  fillForm("abcd1234", "abcd1234");
  await submit();
}

async function press(name: string) {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
}

describe("이메일 회원가입", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tokenStore.clear();
  });

  it("비밀번호 규칙(8자 이상)은 쓰기 전부터 칸 아래에 보인다", async () => {
    await renderPage();
    expect(screen.getByText("8자 이상 입력해 주세요.")).toBeTruthy();
  });

  it("확인 칸이 다르면 → 쓰는 동안 칸 아래 '비밀번호가 일치하지 않아요.', 가입 요청은 안 간다", async () => {
    await renderPage();
    fillForm("abcd1234", "abcd1235");
    expect(screen.getByText("비밀번호가 일치하지 않아요.")).toBeTruthy();
    expect(screen.getByLabelText("비밀번호 확인").getAttribute("aria-invalid")).toBe("true");
    await submit();
    expect(signup).not.toHaveBeenCalled();
  });

  it("8자보다 짧으면 → 규칙 안내 대신 오류, 가입 요청은 안 간다", async () => {
    await renderPage();
    fillForm("abc123", "abc123");
    await submit();
    expect(screen.getByText("비밀번호를 8자 이상 입력해 주세요.")).toBeTruthy();
    expect(signup).not.toHaveBeenCalled();
  });

  it("비밀번호를 짧게 쓰고 칸을 벗어나면 → 보내기 전에 바로 오류", async () => {
    await renderPage();
    fill("비밀번호", "abc");
    fireEvent.blur(screen.getByLabelText("비밀번호"));
    expect(screen.getByText("비밀번호를 8자 이상 입력해 주세요.")).toBeTruthy();
  });

  it("이름·이메일이 비었으면 → 칸 아래 문구, 가입 요청은 안 간다", async () => {
    await renderPage();
    fill("비밀번호", "abcd1234");
    fill("비밀번호 확인", "abcd1234");
    await submit();
    expect(screen.getByText("이름을 입력해 주세요.")).toBeTruthy();
    expect(screen.getByText("이메일을 입력해 주세요.")).toBeTruthy();
    expect(signup).not.toHaveBeenCalled();
  });

  it("두 칸이 같고 8자 이상이면 → 가입 요청", async () => {
    signup.mockResolvedValue({ email: "jiwoo@example.com" });
    await renderPage();
    fillForm("abcd1234", "abcd1234");
    await submit();
    expect(signup).toHaveBeenCalledWith(
      expect.objectContaining({ email: "jiwoo@example.com", password: "abcd1234", locale: "ko" }),
    );
  });

  it("서버가 비밀번호 규칙으로 거절하면 → 칸 아래 길이 안내", async () => {
    signup.mockRejectedValue(new ApiClientError("AUTH_WEAK_PASSWORD", "x", 400));
    await renderPage();
    fillForm("abcd1234", "abcd1234");
    await submit();
    expect(screen.getByText("비밀번호를 8자 이상 입력해 주세요.")).toBeTruthy();
  });

  it("두 비밀번호 칸 모두 '비밀번호 보기' 단추가 있다", async () => {
    await renderPage();
    expect(screen.getAllByRole("button", { name: "비밀번호 보기" })).toHaveLength(2);
  });
});

describe("이메일 회원가입 — 서버가 막은 이유", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tokenStore.clear();
  });

  it.each([
    ["AUTH_EMAIL_EXISTS", 409, /이미 가입된 이메일/],
    ["AUTH_SIGNUP_PENDING", 409, /15분 뒤에 다시 가입/],
    ["AUTH_RATE_LIMITED", 429, /요청이 많아요/],
  ])("%s → 그 이유를 말하고 가입 칸을 그대로 둔다", async (code, status, message) => {
    signup.mockRejectedValue(new ApiClientError(code, "x", status));
    await renderPage();
    fillForm("abcd1234", "abcd1234");
    await submit();
    expect(screen.getByRole("alert").textContent).toMatch(message);
    expect(screen.getByRole("button", { name: "가입하기" })).toBeTruthy();
  });
});

describe("이메일 회원가입 — 인증 코드 걸음", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tokenStore.clear();
  });

  it("코드를 넣기 전에는 꺼져 있고, 넣으면 가입한 비밀번호를 같이 보내 확인한 뒤 바로 로그인해 보낸다", async () => {
    confirm.mockResolvedValue({ confirmed: true });
    login.mockResolvedValue({ accessToken: "a", idToken: "i", refreshToken: "r", expiresIn: 3600 });
    getMe.mockResolvedValue({ userId: "u1", email: "jiwoo@example.com", name: "지우" });
    await reachConfirmStep();
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "인증하고 가입 완료" }).disabled,
    ).toBe(true);
    fill("인증 코드", " 123456 ");
    await press("인증하고 가입 완료");
    expect(confirm).toHaveBeenCalledWith({
      email: "jiwoo@example.com",
      code: "123456",
      password: "abcd1234",
    });
    expect(login).toHaveBeenCalledWith({ email: "jiwoo@example.com", password: "abcd1234" });
    expect(push).toHaveBeenCalledWith("/account");
  });

  it("코드가 틀림 → 이유를 말하고, 코드 다시 받기는 화면 언어로 보낸다", async () => {
    confirm.mockRejectedValue(new ApiClientError("AUTH_CODE_INVALID", "x", 400));
    resendCode.mockResolvedValue({ sent: true });
    await reachConfirmStep();
    fill("인증 코드", "000000");
    await press("인증하고 가입 완료");
    expect(screen.getByRole("alert").textContent).toMatch(/맞지 않거나 시간이 지났어요/);
    expect(login).not.toHaveBeenCalled();
    await press("코드 다시 받기");
    expect(resendCode).toHaveBeenCalledWith({ email: "jiwoo@example.com", locale: "ko" });
    expect(screen.getByRole("status").textContent).toMatch(/다시 보냈어요/);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("그사이 다른 사람이 같은 이메일로 가입함(401) → 코드를 더 받게 하지 않고 처음부터 다시", async () => {
    confirm.mockRejectedValue(new ApiClientError("AUTH_INVALID_CREDENTIALS", "x", 401));
    await reachConfirmStep();
    fill("인증 코드", "123456");
    await press("인증하고 가입 완료");
    expect(screen.getByRole("alert").textContent).toMatch(/다른 가입이 진행 중/);
    expect(screen.queryByRole("button", { name: "코드 다시 받기" })).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>("인증 코드").disabled).toBe(true);
    await press("처음부터 다시 가입하기");
    expect(screen.getByRole("button", { name: "가입하기" })).toBeTruthy();
  });
});
