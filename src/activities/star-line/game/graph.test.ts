import { describe, expect, it } from "vitest";

import type { Line } from "./graph";
import { farEnd, isOneStroke, luck, nextOnRoute, oddStars, startStars } from "./graph";

const TRIANGLE: Line[] = [
  [0, 1],
  [1, 2],
  [2, 0],
];
/** 네모에 대각선 하나 — 홀수 별은 대각선의 두 끝 */
const ENVELOPE: Line[] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 0],
  [0, 2],
];
/** 네 별을 모두 서로 이은 것 — 홀수 별이 넷이라 한 번에 못 그린다 */
const ALL_FOUR: Line[] = [...ENVELOPE, [1, 3]];

describe("한 번에 그려지는 모양", () => {
  it("세모: 홀수 별이 없다 → 그려지고, 어느 별에서든 시작한다", () => {
    expect(isOneStroke(3, TRIANGLE)).toBe(true);
    expect(startStars(3, TRIANGLE)).toEqual([0, 1, 2]);
  });

  it("네모에 대각선: 홀수 별이 둘 → 그려지고, 그 두 별에서만 시작한다", () => {
    expect(oddStars(4, ENVELOPE)).toEqual([0, 2]);
    expect(isOneStroke(4, ENVELOPE)).toBe(true);
    expect(startStars(4, ENVELOPE)).toEqual([0, 2]);
  });

  it("홀수 별이 넷 → 못 그린다", () => {
    expect(oddStars(4, ALL_FOUR)).toHaveLength(4);
    expect(isOneStroke(4, ALL_FOUR)).toBe(false);
  });

  it("떨어진 덩어리가 있다 → 못 그린다", () => {
    const twoTriangles: Line[] = [...TRIANGLE, [3, 4], [4, 5], [5, 3]];
    expect(isOneStroke(6, twoTriangles)).toBe(false);
  });

  it("선이 안 닿은 별이 있다 → 못 그린다(화면의 별은 모두 그려야 한다)", () => {
    expect(isOneStroke(4, TRIANGLE)).toBe(false);
  });

  it("같은 선이 둘·제자리 선·선 없음 → 못 그린다", () => {
    expect(isOneStroke(3, [...TRIANGLE, [1, 0]])).toBe(false);
    expect(isOneStroke(3, [...TRIANGLE, [1, 1]])).toBe(false);
    expect(isOneStroke(3, [])).toBe(false);
  });
});

describe("운(아무렇게나 그어 끝까지 갈 확률)", () => {
  it("세모·네모에 대각선: 맞는 별에서 시작하면 막힐 수 없다 → 1", () => {
    expect(luck(3, TRIANGLE)).toBe(1);
    expect(luck(4, ENVELOPE)).toBe(1);
  });

  it("세모 둘이 한 별에서 만나고 꼬리가 달린 모양: 꼬리로 먼저 가면 막힌다 → 1 보다 작다", () => {
    // 0-1-2-0, 0-3-4-0, 꼬리 0-5. 홀수 별은 0(5개)과 5(1개)
    const kite: Line[] = [...TRIANGLE, [0, 3], [3, 4], [4, 0], [0, 5]];
    expect(isOneStroke(6, kite)).toBe(true);
    // 5 에서 시작하면 늘 된다. 0 에서 시작하면 첫 다섯 갈래 중 꼬리(1/5)만 아니면 된다… 둘째 갈림에서도 꼬리를 피해야 한다
    const chance = luck(6, kite);
    expect(chance).toBeGreaterThan(0.5);
    expect(chance).toBeLessThan(1);
  });
});

describe("일방통행", () => {
  /** 세모의 첫 선(0→1)만 일방통행 */
  const FIRST_ONLY = [true, false, false];

  it("farEnd: 일방통행은 앞 별에서 뒤 별로만 간다. 안 닿은 별에서는 못 탄다", () => {
    expect(farEnd([0, 1], true, 0)).toBe(1);
    expect(farEnd([0, 1], true, 1)).toBeNull();
    expect(farEnd([0, 1], false, 1)).toBe(0);
    expect(farEnd([0, 1], false, 2)).toBeNull();
  });

  it("일방통행이 낀 외길: 화살표가 나가는 쪽 끝에서만 시작한다", () => {
    const path: Line[] = [
      [0, 1],
      [1, 2],
    ];
    expect(startStars(3, path)).toEqual([0, 2]);
    expect(startStars(3, path, [true, false])).toEqual([0]);
    expect(isOneStroke(3, path, [true, false])).toBe(true);
  });

  it("마주 보는 일방통행 둘뿐인 외길 → 못 그린다", () => {
    const facing: Line[] = [
      [0, 1],
      [2, 1],
    ];
    expect(isOneStroke(3, facing, [true, true])).toBe(false);
    expect(luck(3, facing, [true, true])).toBe(0);
  });

  it("세모에 일방통행 하나: 거스르는 쪽으로 돌면 막힌다 → 운이 1 에서 2/3 로 떨어진다", () => {
    expect(luck(3, TRIANGLE)).toBe(1);
    expect(luck(3, TRIANGLE, FIRST_ONLY)).toBeCloseTo(2 / 3);
  });

  it("nextOnRoute: 끝까지 갈 수 있는 선을 짚는다(막히는 쪽은 안 짚는다). 길이 없으면 null", () => {
    const none = [false, false, false];
    expect(nextOnRoute(TRIANGLE, FIRST_ONLY, none, 0)).toBe(0);
    // 2 에서 1 로 먼저 가면 0→1 을 거슬러야 해서 막힌다 → 0 으로 가는 선(셋째)을 짚는다
    expect(nextOnRoute(TRIANGLE, FIRST_ONLY, none, 2)).toBe(2);
    expect(nextOnRoute(TRIANGLE, FIRST_ONLY, [false, true, false], 1)).toBeNull();
  });
});
