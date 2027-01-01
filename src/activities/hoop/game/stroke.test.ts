import { describe, expect, it } from "vitest";

import type { Spot } from "./stroke";
import { aimFlick, Stroke } from "./stroke";

const WAIST: Spot = { slot: "waist", x: 200, y: 400, halfX: 90, halfY: 20, vigor: 0.3 },
  KNEES: Spot = { slot: "knees", x: 200, y: 500, halfX: 70, halfY: 18, vigor: 0.3 },
  ARM: Spot = { slot: "left", x: 90, y: 330, halfX: 22, halfY: 45, vigor: 0.3 };
const SPOTS = [WAIST, KNEES, ARM];

const flick = (x: number, y: number, dx: number, dy: number) => ({ x, y, dx, dy, quick: 1 });

describe("Stroke", () => {
  it("톡 누르거나 살짝 떨리기 → 쓸기가 아니다", () => {
    const stroke = new Stroke(100, 100, 0);
    expect(stroke.move(106, 103, 40)).toBeNull();
  });

  it("길게 한 번 긋는다 → 쓸기 한 번", () => {
    const stroke = new Stroke(100, 100, 0),
      hits = [130, 160, 190, 220].map((x, i) => stroke.move(x, 100, (i + 1) * 16));
    expect(hits.filter(Boolean)).toHaveLength(1);
  });

  it("떼지 않고 되돌아와 다시 긋는다 → 되돌아온 것은 빼고 두 번", () => {
    const stroke = new Stroke(100, 100, 0),
      hits = [140, 180, 140, 100, 140, 180].map((x, i) => stroke.move(x, 100, (i + 1) * 30)),
      real = hits.filter((each) => each !== null);
    expect(real).toHaveLength(2);
    expect(real.every((each) => each.dx > 0)).toBe(true);
  });
});

describe("aimFlick", () => {
  it("옆으로 쓴다 → 가까운 몸통의 후프와 그 방향", () => {
    expect(aimFlick(flick(190, 410, 30, 4), SPOTS)).toEqual({ slot: "waist", way: 1 });
    expect(aimFlick(flick(190, 520, -30, 4), SPOTS)).toEqual({ slot: "knees", way: -1 });
  });

  it("팔 옆에서 위아래로 쓴다 → 팔의 후프, 아래가 1", () => {
    expect(aimFlick(flick(90, 300, 3, 30), SPOTS)).toEqual({ slot: "left", way: 1 });
  });

  it("그 줄로 도는 후프가 없다 → 아무 일도 없다", () => {
    expect(aimFlick(flick(200, 400, 0, 30), [WAIST])).toBeNull();
  });

  it("후프에서 벗어난 데를 쓴다 → 가장 가까운 것이 받아 준다", () => {
    expect(aimFlick(flick(200, 700, 30, 0), SPOTS)).toEqual({ slot: "knees", way: 1 });
  });
});
