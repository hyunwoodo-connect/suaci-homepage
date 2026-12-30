import { describe, expect, it } from "vitest";

import { Drag } from "./drag";

describe("끌기", () => {
  it("짧게 톡톡 끌기를 되풀이 → 첫 손짓이 아니고 몸도 안 움직인다", () => {
    const drag = new Drag(1.5);
    for (let i = 0; i < 100; i += 1) {
      drag.down(1, 100, 0);
      expect(drag.move(1, 106, 100)).toBeNull();
      drag.up(1);
    }
    expect(drag.isOn).toBe(false);
  });

  it("넉넉히 끌면 → 거기서부터 끈 만큼 간다", () => {
    const drag = new Drag(1.5);
    drag.down(1, 100, 0.2);
    expect(drag.move(1, 110, 100)).toBeCloseTo(0.2);
    expect(drag.isOn).toBe(true);
    expect(drag.move(1, 160, 100)).toBeCloseTo(0.7);
  });

  it("벽 끝을 넘겨 밀었다 되돌리면 → 바로 돌아온다", () => {
    const drag = new Drag(1);
    drag.down(1, 0, 0);
    drag.move(1, 10, 100);
    expect(drag.move(1, 500, 100)).toBe(1);
    expect(drag.move(1, 480, 100)).toBeCloseTo(0.8);
  });

  it("바람이 밀면 → 밀린 자리에서 이어 끈다", () => {
    const drag = new Drag(1.5);
    drag.down(1, 0, 0);
    drag.move(1, 10, 100);
    drag.push(0.3);
    expect(drag.move(1, 10, 100)).toBeCloseTo(0.3);
  });

  it("둘째 손가락 → 못 끈다", () => {
    const drag = new Drag(1);
    drag.down(1, 0, 0);
    drag.down(2, 200, 0);
    expect(drag.move(2, 300, 100)).toBeNull();
  });
});
