import { describe, expect, it } from "vitest";

import type { Reading } from "./grade";
import type { Look } from "./verdict";
import { verdictOf } from "./verdict";

function reading(left: number, right: number, spill = 0): Reading {
  return {
    fills: [left, right],
    parts: [],
    sides: [left, right],
    cover: (left + right) / 2,
    spill,
    stray: spill,
    spillAt: null,
    tone: 1,
    isTouched: true,
    pass: 0.5,
    top: 0.8,
    spare: 0.02,
    half: 0.2,
    mess: 0.45,
  };
}

function look(readings: Look["readings"], more: Partial<Look> = {}): Look {
  return {
    readings,
    lowest: null,
    hasAvoided: false,
    isBrowAsked: false,
    ends: { good: "잘 됐다", fine: "무난했다" },
    score: 60,
    hair: null,
    hasLens: false,
    ...more,
  };
}

describe("verdictOf", () => {
  it("아무것도 안 발랐으면 → 그대로 나갔다", () => {
    expect(verdictOf(look({}))).toContain("그대로 나갔다");
  });

  it("손도 안 댄 제품은 말하지 않는다", () => {
    const untouched: Reading = { ...reading(0, 0), isTouched: false };
    expect(verdictOf(look({ liner: untouched }))).toContain("그대로 나갔다");
  });

  it("빼 달라는 것을 발랐으면 → 그것부터 짚는다", () => {
    const line = verdictOf(look({ base: reading(1, 1) }, { hasAvoided: true }));
    expect(line).toContain("빼 달라는 걸");
  });

  it("한쪽 눈만 했으면 → 한쪽 눈만 출근", () => {
    const line = verdictOf(look({ eye: reading(1, 0.5), brow: reading(1, 1) }, { lowest: "eye" }));
    expect(line).toContain("한쪽 눈만 출근");
  });

  it("아이라인 좌우가 다르면 → 좌우가 다르다", () => {
    const line = verdictOf(
      look({ liner: reading(1, 0.6), brow: reading(1, 1) }, { lowest: "liner" }),
    );
    expect(line).toContain("아이라인 좌우");
  });

  it("블러셔가 볼 밖으로 많이 나갔으면 → 열 있냐", () => {
    const line = verdictOf(
      look({ cheek: reading(1, 1, 0.3), brow: reading(1, 1) }, { lowest: "cheek" }),
    );
    expect(line).toContain("열 있냐");
  });

  it("삐져나간 블러셔가 가장 낮은 칸이 아니면 → 블러셔를 짚지 않는다", () => {
    const readings = { cheek: reading(1, 1, 0.3), brow: reading(0.6, 0.6) };
    expect(verdictOf(look(readings, { lowest: "brow" }))).not.toContain("열 있냐");
  });

  it("주문받은 눈썹을 안 했으면 → 눈썹이 집에 있다", () => {
    const readings = { base: reading(1, 1), stick: reading(1, 1), lash: reading(1, 1) };
    expect(verdictOf(look(readings, { isBrowAsked: true }))).toContain("눈썹이 아직 집에");
  });

  it("눈썹을 주문받지 않았으면 → 눈썹 얘기를 하지 않는다", () => {
    const readings = { base: reading(1, 1), stick: reading(1, 1), lash: reading(1, 1) };
    expect(verdictOf(look(readings))).not.toContain("눈썹");
  });

  it("점수가 높으면 → 그 주문의 잘 된 끝", () => {
    const readings = { base: reading(1, 1), brow: reading(1, 1), stick: reading(1, 1) };
    expect(verdictOf(look(readings, { score: 95 }))).toBe("잘 됐다");
  });

  it("무난한 점수면 → 그 주문의 무난한 끝", () => {
    const readings = { base: reading(1, 1), brow: reading(1, 1), stick: reading(1, 1) };
    expect(verdictOf(look(readings, { score: 70 }))).toBe("무난했다");
  });

  it("평범하게 끝났으면 → 가장 공들인 곳을 짚는다", () => {
    const readings = { brow: reading(0.6, 0.6), stick: reading(1, 1), eye: reading(0.7, 0.7) };
    expect(verdictOf(look(readings))).toContain("립이 다 했다");
  });
});
