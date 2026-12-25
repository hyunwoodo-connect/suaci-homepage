import { describe, expect, it } from "vitest";

import { moveSwipe, startSwipe } from "./swipe";

/** 지나간 자리들을 차례로 밟으며 나온 것을 모은다 */
function draw(points: [number, number][]) {
  const [first, ...rest] = points;
  const swipe = startSwipe(first[0], first[1]);
  return rest.map(([x, y]) => moveSwipe(swipe, x, y)).filter((move) => move !== null);
}

describe("moveSwipe", () => {
  it("24px 이 안 된다 → 아무것도 아니다", () => {
    expect(draw([[0, 0], [20, 6]])).toEqual([]); // prettier-ignore
  });

  it("손을 떼지 않아도 24px 움직인 순간 → 한 번", () => {
    expect(draw([[0, 0], [12, 0], [25, 3]])).toEqual(["right"]); // prettier-ignore
  });

  it("크게 한 번 민다 → 두 칸이 되지 않는다", () => {
    expect(draw([[0, 0], [30, 2], [60, 4], [100, 5]])).toEqual(["right"]); // prettier-ignore
  });

  it("떼지 않고 꺾는다 → 이어서 여러 번", () => {
    expect(draw([[0, 0], [30, 0], [34, -28], [6, -30], [8, 2]])) // prettier-ignore
      .toEqual(["right", "up", "left", "down"]);
  });
});
