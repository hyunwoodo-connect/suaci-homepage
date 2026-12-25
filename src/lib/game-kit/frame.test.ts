import { describe, expect, it, vi } from "vitest";

import { GameFrame, clockText } from "./frame";

describe("frame", () => {
  it("clockText: 초를 분:초로, 초는 두 자리", () => {
    expect(clockText(0)).toBe("0:00");
    expect(clockText(73.9)).toBe("1:13");
    expect(clockText(600)).toBe("10:00");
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
    const button = frame.root.querySelector<HTMLButtonElement>('[aria-label="소리"]');
    button?.click();
    button?.click();
    expect(onMute.mock.calls).toEqual([[true], [false]]);
    frame.dispose();
  });
});
