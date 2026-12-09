import { act, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ko from "@/messages/ko.json";

import Intro from "./Intro";

vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element -- 테스트용 대역: 사진 자리만 본다
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

function renderIntro() {
  return render(
    <NextIntlClientProvider locale="ko" messages={ko}>
      <Intro />
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Intro", () => {
  it("처음 열면 덮는다 → enter 를 누르면 걷히고, 이 방문에서는 다시 덮지 않는다", () => {
    const first = renderIntro();
    expect(screen.getByRole("dialog", { name: "suaci 들어가기" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /enter/ }));
    // 걷히는 동안은 남아 있다가(막이 올라가는 움직임) 끝나면 치운다
    expect(screen.getByRole("dialog").getAttribute("data-out")).toBe("true");
    act(() => vi.advanceTimersByTime(1150));
    expect(screen.queryByRole("dialog")).toBeNull();
    first.unmount();

    renderIntro();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Esc 로도 들어간다", () => {
    renderIntro();
    fireEvent.keyDown(window, { key: "Escape" });
    act(() => vi.advanceTimersByTime(1150));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("구매를 이어서 하러 돌아온 주소(?buy=1)에서는 덮지 않는다", () => {
    window.history.replaceState(null, "", "/?buy=1&qty=2");
    renderIntro();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("포인터가 있는 칸만 걷힌다", () => {
    const { container } = renderIntro();
    const quarters = [...container.querySelectorAll(".store-intro__q")];
    // jsdom 의 포인터 이벤트는 좌표를 싣지 못해 같은 이름의 마우스 이벤트로 보낸다
    const move = new MouseEvent("pointermove", {
      bubbles: true,
      clientX: window.innerWidth - 10,
      clientY: 10,
    });
    fireEvent(screen.getByRole("dialog"), move);
    expect(quarters.map((q) => q.getAttribute("data-on"))).toEqual([
      "false",
      "true",
      "false",
      "false",
    ]);
  });
});
