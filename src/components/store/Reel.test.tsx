import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PhotoTurnProvider } from "./photo-turn";
import Reel from "./Reel";
import Thumbs from "./Thumbs";

vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element -- 테스트용 대역: 사진 자리만 본다
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

const PHOTOS = [
  { src: "/a.webp", alt: "첫째", isReference: false },
  { src: "/b.webp", alt: "둘째", isReference: false },
  { src: "/c.webp", alt: "셋째", isReference: false },
];

/** 사진들의 자리(on·off·wait)를 차례대로 */
function states(container: HTMLElement): string[] {
  return [...container.querySelectorAll("figure")].map((f) => f.dataset.state ?? "");
}

function stubMotion(isReduced: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: isReduced && query.includes("reduce"),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

beforeEach(() => {
  vi.useFakeTimers();
  stubMotion(false);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Reel", () => {
  it("저절로 넘김 → 4.2초마다 다음 사진이 올라오고 지금 사진은 위로 나갔다가 아래 대기 자리로 돌아간다", () => {
    const { container } = render(<Reel photos={PHOTOS} isAuto sizes="50vw" />);
    expect(states(container)).toEqual(["on", "wait", "wait"]);
    act(() => vi.advanceTimersByTime(4200));
    expect(states(container)).toEqual(["off", "on", "wait"]);
    // 넘어가는 0.9초가 지나면 나간 사진은 다시 아래에서 기다린다(다음에 또 아래에서 올라오게)
    act(() => vi.advanceTimersByTime(900));
    expect(states(container)).toEqual(["wait", "on", "wait"]);
  });

  it("'움직임 줄이기'면 저절로 넘기지 않는다", () => {
    stubMotion(true);
    const { container } = render(<Reel photos={PHOTOS} isAuto sizes="50vw" />);
    act(() => vi.advanceTimersByTime(20000));
    expect(states(container)).toEqual(["on", "wait", "wait"]);
  });

  it("작은 사진을 누르면 → 큰 사진이 그 장으로 넘어가고 누른 것이 눌린 상태가 된다", () => {
    const { container } = render(
      <PhotoTurnProvider>
        <Thumbs photos={PHOTOS} label="제품 사진" />
        <Reel photos={PHOTOS} sizes="50vw" />
      </PhotoTurnProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "셋째" }));
    expect(states(container)).toEqual(["off", "wait", "on"]);
    expect(screen.getByRole("button", { name: "셋째" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "첫째" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("묶음 밖의 작은 사진은 그리지 않는다(넘길 큰 사진이 없다)", () => {
    const { container } = render(<Thumbs photos={PHOTOS} label="제품 사진" />);
    expect(container.querySelector("button")).toBeNull();
  });
});
