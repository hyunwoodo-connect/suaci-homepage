import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ko from "@/messages/ko.json";
import { AuthProvider } from "@/lib/auth/auth-context";
import { tokenStore } from "@/lib/auth/token-store";

const { login, confirm, resendCode, getMe, push, replace, searchParams } = vi.hoisted(() => ({
  login: vi.fn(),
  confirm: vi.fn(),
  resendCode: vi.fn(),
  getMe: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  searchParams: { value: new URLSearchParams() },
}));
vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, api: { login, confirm, resendCode, getMe, logout: vi.fn() } };
});
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ push, replace }),
  usePathname: () => "/login",
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={typeof href === "string" ? href : "#"}>{children}</a>
  ),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => searchParams.value,
}));

import { ApiClientError } from "@/lib/api";

import LoginPage from "./page";

async function renderPage() {
  await act(async () => {
    render(
      <NextIntlClientProvider locale="ko" messages={ko}>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </NextIntlClientProvider>,
    );
  });
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

async function press(name: string) {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
}

/** 이메일 폼을 열고 로그인을 누른다 */
async function submitEmailLogin() {
  searchParams.value = new URLSearchParams("email=1&next=%2Fcheckout%3Fqty%3D2");
  await renderPage();
  fill("이메일", "jiwoo@example.com");
  fill("비밀번호", "abcd1234");
  await press("로그인");
}

describe("로그인 페이지", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    tokenStore.clear();
    searchParams.value = new URLSearchParams();
  });

  it("소셜 둘 + 가입·로그인 둘 다에 맞는 안내, google/apple/line 은 없다", async () => {
    await renderPage();
    expect(screen.getByRole("button", { name: "카카오 로그인" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "네이버 로그인" })).toBeTruthy();
    expect(screen.getByText("카카오·네이버 계정으로 간편하게 시작해요.")).toBeTruthy();
    expect(screen.queryByText(/google|apple|line/)).toBeNull();
  });

  it("이메일 폼은 접혀 있고 '이메일로 로그인'을 누르면 보인다", async () => {
    await renderPage();
    expect(screen.queryByLabelText("이메일")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "이메일로 로그인" }));
    expect(screen.getByLabelText("이메일")).toBeTruthy();
    expect(screen.getByLabelText("비밀번호")).toBeTruthy();
  });

  it("빈 칸·이메일 오타로 보내면 → 브라우저 말풍선 대신 칸 아래 우리 문구, 로그인 요청은 안 간다", async () => {
    const { api } = await import("@/lib/api");
    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "이메일로 로그인" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "로그인" }));
    });
    expect(screen.getByText("이메일을 입력해 주세요.")).toBeTruthy();
    expect(screen.getByText("비밀번호를 입력해 주세요.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("이메일"), { target: { value: "mina@mail" } });
    expect(screen.queryByText("이메일을 입력해 주세요.")).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "로그인" }));
    });
    expect(screen.getByText("이메일 주소를 확인해 주세요.")).toBeTruthy();
    expect(api.login).not.toHaveBeenCalled();
  });

  it("비밀번호 칸의 '비밀번호 보기' → 글자가 보이고 단추 이름이 '비밀번호 숨기기'로", async () => {
    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "이메일로 로그인" }));
    const input = screen.getByLabelText("비밀번호");
    expect(input.getAttribute("type")).toBe("password");
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 보기" }));
    expect(input.getAttribute("type")).toBe("text");
    expect(
      screen.getByRole("button", { name: "비밀번호 숨기기" }).getAttribute("aria-pressed"),
    ).toBe("true");
    // 로그인에는 확인 칸·규칙 안내가 없다
    expect(screen.queryByLabelText("비밀번호 확인")).toBeNull();
    expect(screen.queryByText("8자 이상 입력해 주세요.")).toBeNull();
  });

  it("지난번에 카카오로 들어왔으면 → 그 버튼을 알려 준다(다른 버튼이면 계정이 하나 더 생긴다)", async () => {
    localStorage.setItem("suaci.auth.lastProvider", "kakao");
    await renderPage();
    await waitFor(() => expect(screen.getByText("최근에 카카오로 로그인했어요.")).toBeTruthy());
  });

  it("비밀번호를 바꾸고 오면(?reset=1) → 안내 + 이메일 폼이 열려 있다", async () => {
    searchParams.value = new URLSearchParams({ reset: "1" });
    await renderPage();
    expect(screen.getByRole("status").textContent).toBe(
      "비밀번호를 변경했어요. 새 비밀번호로 로그인해 주세요. 다른 기기에서는 로그아웃돼요.",
    );
    expect(screen.getByLabelText("이메일")).toBeTruthy();
  });

  it("이미 로그인했어도 next 가 다른 사이트로 새는 값(/\\evil.com)이면 → 내 계정으로", async () => {
    tokenStore.save({ idToken: "i", accessToken: "a", refreshToken: "r", expiresIn: 60 });
    getMe.mockResolvedValue({ userId: "u1", name: "미나" });
    searchParams.value = new URLSearchParams({ next: "/\\evil.com" });
    await renderPage();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/account"));
    expect(replace).not.toHaveBeenCalledWith("/\\evil.com");
    tokenStore.clear();
  });

  it("이미 로그인한 회원 → 로그인 화면 대신 next 로", async () => {
    tokenStore.save({ idToken: "i", accessToken: "a", refreshToken: "r", expiresIn: 60 });
    getMe.mockResolvedValue({ userId: "u1", name: "미나" });
    searchParams.value = new URLSearchParams({ next: "/account/addresses" });
    await renderPage();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/account/addresses"));
    tokenStore.clear();
  });
});

describe("로그인 페이지 — 이메일 인증을 안 마친 계정", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    tokenStore.clear();
    login.mockRejectedValueOnce(new ApiClientError("AUTH_NOT_CONFIRMED", "x", 403));
    resendCode.mockResolvedValue({ sent: true });
  });

  it("같은 화면에서 코드 걸음 → 새 코드를 한 번 보내고, 확인되면 넣은 비밀번호로 로그인해 가던 곳으로", async () => {
    await submitEmailLogin();
    expect(resendCode).toHaveBeenCalledTimes(1);
    expect(resendCode).toHaveBeenCalledWith({ email: "jiwoo@example.com", locale: "ko" });
    expect(screen.getByText(/방금 보낸 6자리 코드/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "카카오 로그인" })).toBeNull();

    confirm.mockResolvedValue({ confirmed: true });
    login.mockResolvedValue({ accessToken: "a", idToken: "i", refreshToken: "r", expiresIn: 3600 });
    getMe.mockResolvedValue({ userId: "u1", email: "jiwoo@example.com", name: "지우" });
    fill("인증 코드", "123456");
    await press("인증하고 가입 완료");
    expect(confirm).toHaveBeenCalledWith({
      email: "jiwoo@example.com",
      code: "123456",
      password: "abcd1234",
    });
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/checkout?qty=2"));
  });

  it("코드를 못 보냈으면 → '방금 보낸'이라고 하지 않고 이유와 다시 받기를 보인다", async () => {
    resendCode.mockRejectedValue(new ApiClientError("AUTH_RATE_LIMITED", "x", 429));
    await submitEmailLogin();
    expect(screen.getByText(/코드를 다시 받아 넣어 주세요/)).toBeTruthy();
    expect(screen.queryByText(/방금 보낸/)).toBeNull();
    expect(screen.getByRole("alert").textContent).toMatch(/요청이 많아요/);
    expect(screen.getByRole("button", { name: "코드 다시 받기" })).toBeTruthy();
  });

  it("비밀번호가 바뀐 가입(401) → 가던 곳을 붙여 가입 화면으로", async () => {
    await submitEmailLogin();
    confirm.mockRejectedValue(new ApiClientError("AUTH_INVALID_CREDENTIALS", "x", 401));
    fill("인증 코드", "123456");
    await press("인증하고 가입 완료");
    await press("처음부터 다시 가입하기");
    expect(push).toHaveBeenCalledWith({ pathname: "/signup", query: { next: "/checkout?qty=2" } });
  });

  it("로그인으로 돌아가기 → 이메일 폼이 그대로 있다", async () => {
    await submitEmailLogin();
    await press("로그인으로 돌아가기");
    expect(screen.getByLabelText<HTMLInputElement>("이메일").value).toBe("jiwoo@example.com");
  });
});

describe("로그인 페이지 — 로그인하지 못한 이유", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    tokenStore.clear();
  });

  it.each([
    ["AUTH_INVALID_CREDENTIALS", 401, "이메일 또는 비밀번호를 확인해 주세요."],
    ["AUTH_RATE_LIMITED", 429, "요청이 많아요. 잠시 뒤 다시 해 주세요."],
  ])("%s → 그 문구", async (code, status, message) => {
    login.mockRejectedValueOnce(new ApiClientError(code, "x", status));
    await submitEmailLogin();
    expect(screen.getByRole("alert").textContent).toBe(message);
    expect(resendCode).not.toHaveBeenCalled();
  });
});
