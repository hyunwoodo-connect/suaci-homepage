import { describe, expect, it } from "vitest";

import {
  freshFx,
  HOP_SECONDS,
  hopOver,
  regrip,
  restickEnd,
  scratch,
  scratchAlpha,
  stepFx,
  stickBack,
} from "./fx";

describe("fx", () => {
  it("긁힌 자국은 1초쯤 또렷하다가 흐려지고, 2초 안에 사라진다", () => {
    const fx = freshFx();
    scratch(fx, { x: 10, y: 10 }, true);
    stepFx(fx, 0.9);
    expect(scratchAlpha(fx.scratches[0].age)).toBe(1);
    stepFx(fx, 0.5);
    expect(scratchAlpha(fx.scratches[0].age)).toBeGreaterThan(0);
    expect(scratchAlpha(fx.scratches[0].age)).toBeLessThan(1);
    stepFx(fx, 0.5);
    expect(fx.scratches).toHaveLength(0);
  });

  it("삐끗하면 돌아간 자리가 깜빡이기 시작하고, 칼을 다시 쥐면 꺼진다", () => {
    const fx = freshFx();
    expect(fx.back).toBe(0);
    scratch(fx, { x: 0, y: 0 }, false);
    stepFx(fx, 0.3);
    expect(fx.back).toBeGreaterThan(0.3);
    regrip(fx);
    stepFx(fx, 0.3);
    expect(fx.back).toBe(0);
  });

  it("건너뛴 자취는 잠깐만 남는다", () => {
    const fx = freshFx();
    hopOver(fx);
    stepFx(fx, HOP_SECONDS / 2);
    expect(fx.hop).toBeGreaterThan(0);
    stepFx(fx, HOP_SECONDS);
    expect(fx.hop).toBe(0);
  });

  it("손을 떼어 다시 붙는 토막은 뗀 데에서 붙는 데로 0.3초에 줄어들고 사라진다", () => {
    const fx = freshFx();
    stickBack(fx, 80, 100);
    expect(restickEnd(fx.restick ?? { from: 0, to: 0, age: 0 })).toBe(100);
    stepFx(fx, 0.15);
    expect(restickEnd(fx.restick ?? { from: 0, to: 0, age: 0 })).toBeCloseTo(90, 6);
    stepFx(fx, 0.2);
    expect(fx.restick).toBeNull();
  });

  it("다시 붙는 도중에 칼을 쥐면 토막은 바로 사라진다", () => {
    const fx = freshFx();
    stickBack(fx, 80, 100);
    regrip(fx);
    expect(fx.restick).toBeNull();
  });
});
