import { describe, expect, it } from "vitest";

import { appliedProducts, productsFor } from "./products";
import { verdictOf } from "./verdict";

const look = (amounts: Record<string, number>, hair: string | null = null, hasLens = false) =>
  verdictOf({ amounts, hair, hasLens });

describe("verdictOf", () => {
  it("거의 안 발랐다 → 그대로 나갔다", () => {
    expect(look({ base: 3 })).toContain("그대로 나갔다");
  });

  it("블러셔를 과하게 → 열 있냐는 말", () => {
    expect(look({ cheek: 240, brow: 30 })).toContain("블러셔 과다");
  });

  it("아이라인을 한쪽만 → 좌우가 다르다", () => {
    expect(look({ liner: 60, linerL: 55, linerR: 5, brow: 30 })).toContain("좌우가 다르다");
  });

  it("섀도를 한쪽 눈만 → 한쪽 눈만 출근", () => {
    expect(look({ eye: 80, eyeL: 78, eyeR: 2, brow: 30 })).toContain("한쪽 눈만");
  });

  it("눈썹을 안 그렸다 → 눈썹이 집에 있다", () => {
    expect(look({ base: 60, stick: 80 })).toContain("눈썹");
  });

  it("머리 모양과 렌즈를 다 했다 → 머리 모양의 한 줄", () => {
    expect(look({ base: 60, brow: 30, stick: 80 }, "bob", true)).toContain("앞머리");
  });

  it("입술에 가장 공들였다 → 립이 다 했다", () => {
    expect(look({ base: 60, brow: 30, stick: 400, eye: 50, eyeL: 25, eyeR: 25 })).toContain("립이");
  });

  it("왼쪽·오른쪽을 따로 센 값은 전체에 두 번 더하지 않는다", () => {
    expect(look({ eye: 4, eyeL: 2, eyeR: 2 })).toContain("그대로 나갔다");
  });
});

describe("appliedProducts", () => {
  const products = productsFor([216, 171, 146]);
  const zones = {
    skin: [3000, 3000],
    glow: [3200, 3200],
    any: [3500, 3500],
    brow: [40, 40],
    eye: [120, 120],
    lineZone: [150, 150],
    lash: [30, 30],
    lip: [100, 100],
  } as const;

  it("자리의 넓이를 양쪽 다 채운 제품만 센다", () => {
    const covered = { base: [1300, 1250], stick: [70, 65], brow: [5, 5] } as const;
    expect(appliedProducts(products, covered, zones)).toEqual(["base", "stick"]);
  });

  it("한쪽만 바르면 세지 않는다(한쪽 눈, 한쪽 볼)", () => {
    const covered = { eye: [110, 0], cheek: [600, 10] } as const;
    expect(appliedProducts(products, covered, zones)).toEqual([]);
  });

  it("칸 수로 보는 제품은 양쪽에 반씩", () => {
    const covered = { cheek: [215, 212] } as const;
    expect(appliedProducts(products, covered, zones)).toEqual(["cheek"]);
  });

  it("아무것도 안 발랐으면 비어 있다", () => {
    expect(appliedProducts(products, {}, zones)).toEqual([]);
  });
});
