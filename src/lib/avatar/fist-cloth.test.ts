import { describe, expect, it } from "vitest";

import type { SkinPixels } from "./fist-cloth";
import { isClothAt, isClothTriangle, isTopCloth, pickFistPoints } from "./fist-cloth";

const LIME = [150, 220, 40],
  PINK = [230, 60, 120],
  SKIN = [240, 190, 160];

// 한 변 size 의 그림: 칸마다 색을 고른다
function picture(size: number, colorAt: (x: number, y: number) => number[]): SkinPixels {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) data.set([...colorAt(x, y), 255], (y * size + x) * 4);
  return { data, size, isFlipped: false };
}

describe("isTopCloth", () => {
  it("스웨터의 라임·분홍은 옷이다", () => {
    expect(isTopCloth(LIME[0], LIME[1], LIME[2])).toBe(true);
    expect(isTopCloth(PINK[0], PINK[1], PINK[2])).toBe(true);
  });

  it("살색은 그늘져도 옷이 아니다", () => {
    expect(isTopCloth(SKIN[0], SKIN[1], SKIN[2])).toBe(false);
    expect(isTopCloth(160, 110, 95)).toBe(false);
  });

  it("흰색·검정은 옷이 아니다", () => {
    expect(isTopCloth(250, 250, 250)).toBe(false);
    expect(isTopCloth(0, 0, 0)).toBe(false);
  });
});

describe("isClothAt", () => {
  const top = picture(2, (_, y) => (y === 0 ? LIME : SKIN));

  it("그 자리의 칸을 읽는다", () => {
    expect(isClothAt(top, 0.1, 0.1)).toBe(true);
    expect(isClothAt(top, 0.9, 0.9)).toBe(false);
  });

  it("뒤집혀 담긴 그림은 위아래를 바꿔 읽는다", () => {
    const flipped = { ...top, isFlipped: true };
    expect(isClothAt(flipped, 0.1, 0.1)).toBe(false);
    expect(isClothAt(flipped, 0.1, 0.9)).toBe(true);
  });

  it("그림 밖의 자리는 가장자리 칸으로 읽는다", () => {
    expect(isClothAt(top, -3, -3)).toBe(true);
    expect(isClothAt(top, 4, 4)).toBe(false);
  });
});

describe("isClothTriangle", () => {
  it("꼭짓점이 모두 살이어도 한가운데에 옷이 걸쳤으면 걸친 것이다", () => {
    const middle = picture(9, (x, y) => (x === 4 && y === 3 ? LIME : SKIN));
    // 꼭짓점 (0,0)·(1,0)·(0.5,1) → 한가운데 (0.5, 1/3) = 칸 (4, 3)
    expect(isClothTriangle(middle, [0, 0, 1, 0, 0.5, 1])).toBe(true);
  });

  it("변 가운데에 옷이 걸쳐도 걸친 것이다", () => {
    const edge = picture(9, (x, y) => (x === 4 && y === 0 ? LIME : SKIN));
    expect(isClothTriangle(edge, [0, 0, 1, 0, 0.5, 1])).toBe(true);
  });

  it("살뿐인 세모는 걸치지 않았다", () => {
    const bare = picture(9, () => SKIN);
    expect(isClothTriangle(bare, [0, 0, 1, 0, 0.5, 1])).toBe(false);
  });
});

describe("pickFistPoints", () => {
  // 세모 0(점 0·1·2)은 끝동이 걸쳤고 세모 3(점 2·3·4)은 살이다. 손의 살은 1~4
  const corners = [0, 1, 2, 2, 3, 4, 5, 6, 7],
    hand = new Set([1, 2, 3, 4]),
    isCuff = (t: number) => t === 0,
    always = () => true;

  it("옷이 걸친 세모의 점은 손의 살이어도 옮기지 않는다", () => {
    const picked = pickFistPoints(corners, hand, isCuff, always);
    expect([...picked].sort()).toEqual([3, 4]);
  });

  it("옷이 걸친 세모의 점이라도 끝동에서 먼 점은 옮긴다", () => {
    const picked = pickFistPoints(corners, hand, isCuff, (i) => i !== 2);
    expect([...picked].sort()).toEqual([2, 3, 4]);
  });

  it("옷이 없으면 손의 살을 모두 옮긴다", () => {
    const picked = pickFistPoints(corners, hand, () => false, always);
    expect([...picked].sort()).toEqual([1, 2, 3, 4]);
  });

  it("손의 살이 없는 세모는 색을 읽지 않는다", () => {
    const asked: number[] = [];
    pickFistPoints(
      corners,
      hand,
      (t) => {
        asked.push(t);
        return false;
      },
      always,
    );
    expect(asked).toEqual([0, 3]);
  });
});
