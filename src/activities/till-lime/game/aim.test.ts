import { describe, expect, it } from "vitest";

import { aimsAtTwin, openTwins } from "./aim";
import { radiusOf } from "./fruits";
import type { World } from "./physics";
import { addFruit, emptyWorld } from "./physics";

/** 바닥에 놓인 과일 하나 */
function rest(world: World, tier: number, x: number, y = radiusOf(tier)) {
  const body = addFruit(world, tier, x, y);
  body.hasLanded = true;
  return body;
}

describe("openTwins", () => {
  it("같은 과일이 바닥에 드러나 있다 → 짝이다", () => {
    const world = emptyWorld();
    const twin = rest(world, 1, 0.5);
    rest(world, 2, -0.5);
    expect(openTwins(world, 1)).toEqual([twin]);
  });

  it("짝 위에 다른 과일이 얹혀 있다 → 드러난 짝이 아니다", () => {
    const world = emptyWorld();
    const twin = rest(world, 1, 0);
    rest(world, 3, 0, twin.y + twin.r + radiusOf(3));
    expect(openTwins(world, 1)).toEqual([]);
  });

  it("아직 떨어지는 중인 과일 → 짝으로 치지 않는다", () => {
    const world = emptyWorld();
    addFruit(world, 1, 0, 3);
    expect(openTwins(world, 1)).toEqual([]);
  });
});

describe("aimsAtTwin", () => {
  it("짝의 바로 위·살짝 옆에서 놓는다 → 겨눈 것이다", () => {
    const world = emptyWorld();
    rest(world, 2, 0.4);
    expect(aimsAtTwin(world, 2, 0.4)).toBe(true);
    expect(aimsAtTwin(world, 2, 0.4 + radiusOf(2))).toBe(true);
  });

  it("짝에서 멀리 놓는다 → 겨눈 것이 아니다", () => {
    const world = emptyWorld();
    rest(world, 2, 0.4);
    expect(aimsAtTwin(world, 2, -0.8)).toBe(false);
  });
});
