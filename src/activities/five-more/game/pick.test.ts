import { describe, expect, it } from "vitest";

import { isAfterTap, pick, pickToward } from "./pick";

const LEFT = { id: 1, x: 100, y: 100, radius: 20 },
  RIGHT = { id: 2, x: 170, y: 100, radius: 20 },
  LOW = { id: 3, x: 110, y: 300, radius: 20 };
const ALL = [LEFT, RIGHT, LOW];

describe("pick", () => {
  it("작게 보이는 것도 → 44px 안이면 눌린다", () => {
    expect(pick([LEFT], 100, 143)).toBe(LEFT);
    expect(pick([LEFT], 100, 146)).toBeNull();
  });

  it("둘 사이를 누르면 → 가까운 것", () => {
    expect(pick(ALL, 130, 100)).toBe(LEFT);
    expect(pick(ALL, 140, 100)).toBe(RIGHT);
  });

  it("방금 끈 자리를 한 번 더 두드리면 → 봐준다. 조금 지나거나 멀면 봐주지 않는다", () => {
    const ghosts = [{ x: 100, y: 100, at: 5 }];
    expect(isAfterTap(ghosts, 110, 110, 5.3)).toBe(true);
    expect(isAfterTap(ghosts, 110, 110, 5.6)).toBe(false);
    expect(isAfterTap(ghosts, 200, 110, 5.3)).toBe(false);
  });

  it("방향키 → 그 방향의 가장 가까운 것, 없으면 null", () => {
    expect(pickToward(ALL, LEFT, 1, 0)).toBe(RIGHT);
    expect(pickToward(ALL, LEFT, 0, 1)).toBe(LOW);
    expect(pickToward(ALL, LEFT, -1, 0)).toBeNull();
  });
});
