import { describe, expect, it } from "vitest";

import { isAfterTap, isOnHint, pick, pickToward } from "./pick";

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

  it("방금 끈 자리의 연타를 봐주는 시간은 → 줄여서 물을 수 있다(고양이가 그 옆에 왔을 때)", () => {
    const ghosts = [{ x: 100, y: 100, at: 10 }];
    expect(isAfterTap(ghosts, 110, 105, 10.2, 0.3)).toBe(true);
    expect(isAfterTap(ghosts, 110, 105, 10.4, 0.3)).toBe(false);
  });

  it("곧 솟을 자리를 미리 누르면 → 빈 곳을 누른 것이 아니다", () => {
    const hints = [{ x: 200, y: 400 }];
    expect(isOnHint(hints, 230, 430)).toBe(true);
    expect(isOnHint(hints, 300, 400)).toBe(false);
    expect(isOnHint([], 200, 400)).toBe(false);
  });
});
