import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import ko from "@/messages/ko.json";

import TakeDetails from "./TakeDetails";
import TakeMid from "./TakeMid";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
// 구매 버튼과 작은 사진은 각자 테스트에서 — 여기서는 계약 전에 보여야 하는 글만 본다
vi.mock("./BuyButton", () => ({ default: () => <button type="button">buy</button> }));
vi.mock("./Thumbs", () => ({ default: () => null }));

function renderTake() {
  return render(
    <NextIntlClientProvider locale="ko" messages={ko}>
      <TakeMid />
    </NextIntlClientProvider>,
  );
}

function renderDetails() {
  return render(
    <NextIntlClientProvider locale="ko" messages={ko}>
      <TakeDetails />
    </NextIntlClientProvider>,
  );
}

describe("제품 화면의 글(왼쪽 TakeMid · 사진 아래 TakeDetails)", () => {
  it("이름·용량과 판매가·배송비가 buy 앞에 보인다", () => {
    renderTake();
    expect(screen.getByRole("heading", { level: 1, name: "take 01" })).toBeTruthy();
    // 향 표기는 이름(…mist)과 떨어뜨려 용량 옆에 — 패키지와 같은 규칙
    expect(screen.getByText("facial serum mist")).toBeTruthy();
    expect(screen.getByText("lime & basil scent · 100 ml")).toBeTruthy();
    expect(screen.getByText("₩19,900")).toBeTruthy();
    expect(screen.getByText("배송비 ₩3,000 (₩50,000 이상 구매 시 무료)")).toBeTruthy();
  });

  it("사진 아래(TakeDetails): 상품정보제공 고시는 접을 수 없게 늘 보이고(계약 전에 보여야 한다), 전성분·배송 안내는 접힌 칸으로 있다", () => {
    const { container } = renderDetails();
    const details = [...container.querySelectorAll("details")];
    const titles = details.map((d) => d.querySelector("summary")?.textContent?.trim());
    expect(titles).toEqual(expect.arrayContaining(["전성분", "배송/교환/반품 안내"]));
    const notice = screen.getByRole("region", { name: "상품 정보 제공 고시" });
    expect(notice.closest("details")).toBeNull();
    // 고시의 소비자상담 전화는 사이트의 대표번호와 같다
    expect(notice.textContent).toContain("0505-007-3757");
  });

  it("왼쪽은 짧다 — 접이 칸 없이 이름·가격·buy 만(긴 글은 오른쪽으로)", () => {
    const { container } = renderTake();
    expect(container.querySelector("details")).toBeNull();
    expect(screen.getByRole("button", { name: "buy" })).toBeTruthy();
  });

  it("뜯거나 쓴 화장품의 반품 제한 고지는 접힌 칸 밖에 늘 보인다", () => {
    const { container } = renderTake();
    const link = screen.getByRole("link", { name: ko.legal.refund });
    expect(link.getAttribute("href")).toBe("/legal/refund");
    expect(link.closest("details")).toBeNull();
    expect(container.textContent).toContain(ko.legal.returnNotice);
  });
});
