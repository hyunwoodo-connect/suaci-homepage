import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ko from "@/messages/ko.json";

import StoreNav from "./StoreNav";

const { authState, pathState, replaceLocale } = vi.hoisted(() => ({
  authState: { value: { status: "anonymous" } as { status: string } },
  pathState: { value: "/take-01" },
  replaceLocale: vi.fn(),
}));

vi.mock("@/i18n/navigation", () => ({
  usePathname: () => pathState.value,
  useRouter: () => ({ replace: replaceLocale }),
  Link: ({
    href,
    locale,
    children,
    onClick,
    ...rest
  }: {
    href: string;
    locale?: string;
    children: React.ReactNode;
    onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  }) => (
    <a
      href={locale ? `/${locale}${href}` : href}
      {...rest}
      onClick={(e) => {
        // 링크가 받는 그대로 누름 사건을 넘긴다. jsdom 은 주소를 옮기지 못한다 — 누른 뒤의 화면 상태만 본다
        onClick?.(e);
        e.preventDefault();
      }}
    >
      {children}
    </a>
  ),
}));
vi.mock("@/lib/auth/auth-context", () => ({ useAuth: () => authState.value }));

function renderNav() {
  return render(
    <NextIntlClientProvider locale="ko" messages={ko}>
      <StoreNav />
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  authState.value = { status: "anonymous" };
  pathState.value = "/take-01";
});

describe("StoreNav", () => {
  it("메뉴는 제품·스토리·이벤트(룩북은 사진이 있을 때만) — 지금 화면에 표시가 붙는다", () => {
    renderNav();
    const menu = screen.getByRole("navigation", { name: "화면" });
    const links = [...menu.querySelectorAll("a")];
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/take-01", "/story", "/refresh"]);
    expect(links.map((a) => a.getAttribute("aria-current"))).toEqual(["page", null, null]);
  });

  it("폰의 언어 고르기 — 지금 언어만 보이는 고르기 하나, 고르면 지금 화면 그대로 그 언어로 간다", () => {
    renderNav();
    const select = screen.getByRole("combobox", { name: "언어" }) as HTMLSelectElement;
    expect(select.value).toBe("ko");
    const names = [...select.options].map((o) => o.textContent);
    expect(names).toEqual(["한국어", "English", "日本語"]);
    fireEvent.change(select, { target: { value: "ja" } });
    expect(replaceLocale).toHaveBeenCalledWith("/take-01", { locale: "ja" });
  });

  it("언어는 세 가지 — 지금 화면 그대로 그 언어로 간다", () => {
    renderNav();
    const group = screen.getByRole("group", { name: "언어" });
    const hrefs = [...group.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["/ko/take-01", "/en/take-01", "/ja/take-01"]);
  });

  it("계정 아이콘 — 로그인 전엔 로그인으로, 로그인해 있으면 계정으로", () => {
    const first = renderNav();
    expect(screen.getByRole("link", { name: "로그인" }).getAttribute("href")).toBe("/login");
    first.unmount();
    authState.value = { status: "authenticated" };
    renderNav();
    expect(screen.getByRole("link", { name: "계정" }).getAttribute("href")).toBe("/account");
  });

  it("폰의 메뉴 버튼 — 누르면 열리고, 화면을 고르면 닫힌다", () => {
    renderNav();
    const toggle = screen.getByRole("button", { name: "메뉴 열기" });
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "메뉴 닫기" }).getAttribute("aria-expanded")).toBe(
      "true",
    );
    fireEvent.click(screen.getByRole("link", { name: "story" }));
    expect(screen.getByRole("button", { name: "메뉴 열기" }).getAttribute("aria-expanded")).toBe(
      "false",
    );
  });
});
