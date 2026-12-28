import { describe, expect, it } from "vitest";

import { countPush, NO_PUSHES, topUp } from "./pushes";

describe("밀기 세기", () => {
  it("차를 밀면 한 번", () => {
    expect(countPush(NO_PUSHES, 2, 0, 3).used).toBe(1);
  });

  it("다른 차를 밀면 또 한 번", () => {
    const once = countPush(NO_PUSHES, 2, 0, 3);
    expect(countPush(once, 1, 4, 2).used).toBe(2);
  });

  it("같은 차를 이어서 밀면 그대로 한 번", () => {
    const once = countPush(NO_PUSHES, 2, 0, 1);
    expect(countPush(once, 2, 1, 3).used).toBe(1);
  });

  it("밀었다가 제자리로 돌려놓으면 안 민 것 — 그 차를 또 밀면 다시 센다", () => {
    const once = countPush(NO_PUSHES, 2, 0, 3),
      back = countPush(once, 2, 3, 0);
    expect(back.used).toBe(0);
    expect(countPush(back, 2, 0, 1).used).toBe(1);
  });

  it("사이에 다른 차를 밀었으면 돌려놓아도 한 번 더 센다", () => {
    const first = countPush(NO_PUSHES, 2, 0, 3),
      other = countPush(first, 1, 4, 2);
    expect(countPush(other, 2, 3, 0).used).toBe(3);
  });

  it("남은 밀기가 모자라면 그만큼은 남게 채우고, 넉넉하면 그대로 둔다", () => {
    const spent = { used: 15, car: 3, from: 1 };
    expect(topUp(spent, 16, 6)).toEqual({ used: 10, car: null, from: 0 });
    expect(topUp({ ...spent, used: 4 }, 16, 6).used).toBe(4);
  });

  it("받은 밀기보다 많이 남겨 줄 수는 없다", () => {
    expect(topUp({ used: 3, car: null, from: 0 }, 4, 6).used).toBe(0);
  });
});
