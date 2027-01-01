import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RoundClock } from "./round-clock";

function setUp(best?: number) {
  const host = { best: vi.fn(() => best), onRound: vi.fn() },
    frame = { setClock: vi.fn() };
  return { host, frame, clock: new RoundClock(host, frame) };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["performance"] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("RoundClock", () => {
  it("켜면 틀에 알리고, 멈추면 걸린 시간을 0.1초에서 버려 준다", () => {
    const { host, frame, clock } = setUp();
    clock.start();
    vi.advanceTimersByTime(12_345);
    const record = clock.stop();
    expect(host.onRound).toHaveBeenCalledOnce();
    expect(record).toMatchObject({ seconds: 12.3, before: undefined, extra: "" });
    expect(frame.setClock).toHaveBeenLastCalledWith(12.3);
    expect(clock.isRunning).toBe(false);
  });

  it("목표 없이 노는 판은 틀에 알리지 않는다", () => {
    const { host, clock } = setUp();
    clock.start(false);
    expect(host.onRound).not.toHaveBeenCalled();
    expect(clock.isRunning).toBe(true);
  });

  it("전의 최고가 있으면 견준 글을 같이 준다", () => {
    const { clock } = setUp(20);
    clock.start();
    vi.advanceTimersByTime(15_000);
    const { before, extra } = clock.stop();
    expect(before).toBe(20);
    expect(extra).not.toBe("");
  });

  it("벌은 기록에 더해진다", () => {
    const { clock } = setUp();
    clock.start();
    vi.advanceTimersByTime(1000);
    clock.fine(3000);
    expect(clock.stop().seconds).toBe(4);
  });

  it("꺼져 있으면 화면의 시계를 건드리지 않고, 벌도 받지 않는다", () => {
    const { frame, clock } = setUp();
    clock.fine(3000);
    clock.show();
    expect(frame.setClock).not.toHaveBeenCalled();
    expect(clock.seconds).toBeNull();
  });
});
