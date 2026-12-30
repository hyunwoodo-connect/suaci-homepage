import { describe, expect, it, vi } from "vitest";

import { GameFrame, clockText, preciseClockText, recordSeconds } from "./frame";

describe("frame", () => {
  it("clockText: 초를 분:초로, 초는 두 자리", () => {
    expect(clockText(0)).toBe("0:00");
    expect(clockText(73.9)).toBe("1:13");
    expect(clockText(600)).toBe("10:00");
  });

  it("preciseClockText: 소수 한 자리까지, 올리지 않고 버린다", () => {
    expect(preciseClockText(0)).toBe("0:00.0");
    expect(preciseClockText(73.46)).toBe("1:13.4");
    expect(preciseClockText(59.99)).toBe("0:59.9");
  });

  it("recordSeconds: 밀리초 → 소수 한 자리 초, 버린다", () => {
    expect(recordSeconds(49960)).toBe(49.9);
    expect(recordSeconds(49400)).toBe(49.4);
    expect(recordSeconds(0)).toBe(0);
  });

  it("showEnding 에 extra 를 주면 → 큰 글 아래에 한 줄이 더 보인다", () => {
    // jsdom 에는 번지는 움직임(Element.animate)이 없다
    Element.prototype.animate = vi.fn();
    const frame = new GameFrame(document.body, "안내", false, { onLeave() {}, onMute() {} });
    frame.showEnding("한마디", "49.4초", 42, "내 최고 47.2초");
    expect(frame.root.textContent).toContain("내 최고 47.2초");
    frame.dispose();
  });

  it("clear 하면 기다리던 일을 부르지 않는다", () => {
    vi.useFakeTimers();
    const frame = new GameFrame(document.body, "안내", false, { onLeave() {}, onMute() {} });
    const run = vi.fn();
    frame.after(100, run);
    frame.clear();
    vi.advanceTimersByTime(200);
    expect(run).not.toHaveBeenCalled();
    frame.dispose();
    vi.useRealTimers();
  });

  it("소리 단추를 누르면 끔·켬을 번갈아 알린다", () => {
    const onMute = vi.fn();
    const frame = new GameFrame(document.body, "안내", false, { onLeave() {}, onMute });
    const button = frame.root.querySelector<HTMLButtonElement>('[aria-label="SOUND"]');
    button?.click();
    button?.click();
    expect(onMute.mock.calls).toEqual([[true], [false]]);
    frame.dispose();
  });
});
