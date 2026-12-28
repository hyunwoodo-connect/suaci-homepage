import { describe, expect, it } from "vitest";

import type { Dab, Grid, Reading, Target } from "./grade";
import {
  SPILL_LIMIT,
  forgive,
  isApplied,
  newLedger,
  pour,
  read,
  roundScore,
  stepScore,
  wipe,
} from "./grade";

// 20×10 칸(한 칸 10px). 제자리는 왼쪽 볼(2~5열, 3~6행)과 오른쪽 볼(14~17열, 3~6행), 둘레는 한 칸 더
const GRID: Grid = { w: 20, h: 10, cell: 10 };

function cheeks(): Target {
  const cells = new Uint8Array(200),
    near = new Uint8Array(200);
  for (let row = 2; row <= 7; row += 1) {
    for (let column = 0; column < 20; column += 1) {
      const isLeft = column >= 1 && column <= 6,
        isRight = column >= 13 && column <= 18,
        isCore =
          row >= 3 && row <= 6 && ((column >= 2 && column <= 5) || (column >= 14 && column <= 17));
      if (isLeft || isRight) near[row * 20 + column] = 1;
      if (isCore) cells[row * 20 + column] = 1;
    }
  }
  return { cells, near, isSided: true };
}

const NEED = { share: 0.5 },
  ENOUGH = 0.3;

function dab(x: number, y: number, amount = 0.1): Dab {
  return { x, y, radius: 22, amount, isToned: true };
}

// 볼 하나를 여러 번 쓸어 넉넉히 바른다
function sweep(target: Target, ledger = newLedger(GRID), fromX = 20, toX = 60) {
  for (let pass = 0; pass < 4; pass += 1) {
    for (let y = 30; y <= 70; y += 8) {
      for (let x = fromX; x <= toX; x += 6) pour(ledger, GRID, target, dab(x, y));
    }
  }
  return ledger;
}

describe("grade", () => {
  it("양 볼을 고르게 쓸면 → 발랐다", () => {
    const target = cheeks(),
      ledger = sweep(target);
    sweep(target, ledger, 140, 180);
    const reading = read(ledger, GRID, target, NEED, ENOUGH);
    expect(isApplied(reading)).toBe(true);
  });

  it("한쪽 볼만 바르면 → 아직이다", () => {
    const target = cheeks(),
      reading = read(sweep(target), GRID, target, NEED, ENOUGH);
    expect(reading.sides[0]).toBeGreaterThanOrEqual(1);
    expect(reading.sides[1]).toBe(0);
    expect(isApplied(reading)).toBe(false);
  });

  it("양 볼을 한 번씩 톡 → 양이 안 쌓여 아직이다", () => {
    const target = cheeks(),
      ledger = newLedger(GRID);
    pour(ledger, GRID, target, dab(40, 50));
    pour(ledger, GRID, target, dab(160, 50));
    const reading = read(ledger, GRID, target, NEED, ENOUGH);
    expect(isApplied(reading)).toBe(false);
  });

  it("한 점만 계속 두드리면 → 넓이가 모자라 아직이다", () => {
    const target = cheeks(),
      ledger = newLedger(GRID);
    for (let i = 0; i < 60; i += 1) {
      pour(ledger, GRID, target, { ...dab(35, 45), radius: 10 });
      pour(ledger, GRID, target, { ...dab(155, 45), radius: 10 });
    }
    const reading = read(ledger, GRID, target, NEED, ENOUGH);
    expect(isApplied(reading)).toBe(false);
  });

  it("얼굴 전체를 휘저으면 → 엉뚱한 데가 많아 아직이다", () => {
    const target = cheeks(),
      ledger = newLedger(GRID);
    for (let pass = 0; pass < 6; pass += 1) {
      for (let y = 5; y < 100; y += 8) {
        for (let x = 5; x < 200; x += 6) pour(ledger, GRID, target, dab(x, y));
      }
    }
    const reading = read(ledger, GRID, target, NEED, ENOUGH);
    expect(reading.sides[0]).toBeGreaterThanOrEqual(1);
    expect(reading.off).toBeGreaterThan(0.55);
    expect(isApplied(reading)).toBe(false);
  });

  it("지우면 → 채운 것이 줄어든다", () => {
    const target = cheeks(),
      ledger = sweep(target);
    wipe(ledger, GRID, target, { x: 40, y: 50, radius: 60 });
    const reading = read(ledger, GRID, target, NEED, ENOUGH);
    expect(reading.sides[0]).toBe(0);
  });

  it("새 획마다 엉뚱한 데 댄 것을 조금만 잊는다", () => {
    const ledger = newLedger(GRID);
    ledger.misses = 9;
    ledger.stray = 8;
    forgive(ledger);
    expect(ledger.misses).toBe(6);
    expect(ledger.stray).toBe(6);
  });

  it("제자리 둘레 밖을 문질러 흘린 양이 많으면 → 다 덮어도 발랐다고 치지 않는다", () => {
    const target = cheeks(),
      ledger = sweep(target);
    sweep(target, ledger, 140, 180);
    const before = read(ledger, GRID, target, NEED, ENOUGH);
    expect(isApplied(before)).toBe(true);
    // 두 볼 사이(둘레 밖)를 한참 문지른다
    for (let count = 0; count < 400; count += 1) pour(ledger, GRID, target, dab(100, 50));
    const reading = read(ledger, GRID, target, NEED, ENOUGH);
    expect(reading.spill).toBeGreaterThan(SPILL_LIMIT);
    expect(isApplied(reading)).toBe(false);
  });

  const made = (more: Partial<Reading>): Reading => ({
    sides: [1.5, 1.5],
    off: 0,
    tone: 1,
    isTouched: true,
    depth: 1,
    spill: 0,
    ...more,
  });

  it("좌우가 다르거나 삐져나가면 → 점수가 낮다", () => {
    const even = stepScore(made({}), false),
      lopsided = stepScore(made({ sides: [1.5, 1] }), false),
      messy = stepScore(made({ off: 0.4 }), false),
      spilt = stepScore(made({ spill: 0.6 }), false);
    expect(even).toBe(100);
    expect(lopsided).toBeLessThan(even);
    expect(messy).toBeLessThan(even);
    expect(spilt).toBeLessThan(even);
  });

  it("발랐다고 치는 최소만 채우면 → 모양 점수가 없어 절반에 그친다", () => {
    expect(stepScore(made({ sides: [1, 1], depth: 0 }), false)).toBe(50);
  });

  it("제자리 한가운데 한 줄만 그어 채우면 → 모양을 다 덮은 손보다 한참 낮다", () => {
    const target = cheeks(),
      line = newLedger(GRID);
    for (let pass = 0; pass < 12; pass += 1) {
      for (let x = 20; x <= 180; x += 5) pour(line, GRID, target, { ...dab(x, 50), radius: 14 });
    }
    const full = sweep(target, sweep(target), 140, 180),
      lineReading = read(line, GRID, target, NEED, ENOUGH),
      lineScore = stepScore(lineReading, false),
      fullScore = stepScore(read(full, GRID, target, NEED, ENOUGH), false);
    expect(fullScore - lineScore).toBeGreaterThan(25);
  });

  it("주문한 색이 아니면 → 색 몫만큼 깎인다", () => {
    const right = stepScore(made({ tone: 0.9 }), true),
      wrong = stepScore(made({ tone: 0 }), true);
    expect(right).toBe(100);
    expect(wrong).toBe(85);
  });

  it("roundScore: 평균의 9할 + 막판 몫 10 − 하지 말라는 것 8씩, 0~100", () => {
    expect(roundScore([100, 100], 1, 0)).toBe(100);
    expect(roundScore([100, 100], 0, 0)).toBe(90);
    expect(roundScore([80, 60], 0.5, 1)).toBe(60);
    expect(roundScore([10], 0, 3)).toBe(0);
    expect(roundScore([], 1, 0)).toBe(0);
  });
});
