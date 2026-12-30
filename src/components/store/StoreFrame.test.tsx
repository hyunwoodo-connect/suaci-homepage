import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import StoreFrame from "./StoreFrame";
import StoreLink from "./StoreLink";

const { push, pathState } = vi.hoisted(() => ({ push: vi.fn(), pathState: { value: "/" } }));

vi.mock("@/i18n/navigation", () => ({
  usePathname: () => pathState.value,
  useRouter: () => ({ push }),
  Link: ({
    href,
    children,
    onClick,
  }: {
    href: string;
    children: React.ReactNode;
    onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  }) => (
    <a href={href} onClick={onClick}>
      {children}
    </a>
  ),
}));

// 틀에 선 조각은 여기서 보지 않는다
vi.mock("./Ticker", () => ({ default: () => null }));
vi.mock("./StoreNav", () => ({ default: () => <nav className="store-nav" /> }));
vi.mock("./StoreFoot", () => ({ default: () => <nav className="store-foot" /> }));

function stubScreen({ isWide = true, isStill = false } = {}) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduce") ? isStill : isWide,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

function frame() {
  return (
    <StoreFrame>
      <StoreLink href="/story">story</StoreLink>
      <StoreLink href="/">home</StoreLink>
    </StoreFrame>
  );
}

/** 틀의 바깥 칸 — 나가는 중(data-swap)·옮겨 왔음(data-moved)을 여기서 본다 */
function root(container: HTMLElement): HTMLElement {
  return container.querySelector(".store") as HTMLElement;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  pathState.value = "/";
  stubScreen();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("StoreFrame · StoreLink(화면 전환)", () => {
  it("다른 화면으로 → 먼저 나가는 표시, 0.42초 뒤에 주소를 옮기고, 도착하면 표시를 거둔다", () => {
    const { container, rerender } = render(frame());
    expect(root(container).dataset.view).toBeUndefined();
    expect(container.querySelector(".store-shell")?.getAttribute("data-view")).toBe("home");

    fireEvent.click(screen.getByRole("link", { name: "story" }));
    expect(root(container).dataset.swap).toBe("true");
    expect(push).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(420));
    expect(push).toHaveBeenCalledWith("/story");

    pathState.value = "/story";
    rerender(frame());
    expect(root(container).dataset.swap).toBe("false");
    expect(root(container).dataset.moved).toBe("true");
    expect(container.querySelector(".store-shell")?.getAttribute("data-view")).toBe("story");
  });

  it("지금 화면으로 가는 링크 → 나가는 표시 없이 바로(내용이 사라진 채 남지 않는다)", () => {
    const { container } = render(frame());
    fireEvent.click(screen.getByRole("link", { name: "home" }));
    expect(root(container).dataset.swap).toBe("false");
    expect(push).toHaveBeenCalledWith("/");
  });

  it("나가는 동안 뒤로 가기로 주소가 바뀌면 → 기다리던 이동을 거둔다(떠나려던 곳으로 다시 밀려가지 않는다)", () => {
    pathState.value = "/refresh";
    const { rerender } = render(frame());
    fireEvent.click(screen.getByRole("link", { name: "story" }));
    pathState.value = "/";
    rerender(frame());
    act(() => vi.advanceTimersByTime(1000));
    expect(push).not.toHaveBeenCalled();
  });

  it("폰이거나 '움직임 줄이기'면 → 나가는 움직임 없이 바로 옮긴다", () => {
    stubScreen({ isWide: false });
    const { container } = render(frame());
    fireEvent.click(screen.getByRole("link", { name: "story" }));
    expect(root(container).dataset.swap).toBe("false");
    expect(push).toHaveBeenCalledWith("/story");
  });

  it("새 탭으로 열기(⌘ 클릭) → 틀이 끼어들지 않는다", () => {
    const { container } = render(frame());
    const link = screen.getByRole("link", { name: "story" });
    // jsdom 이 주소를 옮기려다 내는 오류를 막는다
    link.addEventListener("click", (e) => e.preventDefault());
    fireEvent.click(link, { metaKey: true });
    expect(root(container).dataset.swap).toBe("false");
    act(() => vi.advanceTimersByTime(1000));
    expect(push).not.toHaveBeenCalled();
  });
});
