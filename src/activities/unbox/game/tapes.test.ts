import { describe, expect, it } from "vitest";

import { UNBOX_GOAL } from "../goal";
import { turnsOf } from "./path";
import { FIELD, GOAL, LAST, layTape, MARGIN, THIN_FROM, WOUND_FROM } from "./tapes";

const SEEDS = Array.from({ length: 60 }, (_, i) => i * 977 + 3);
const BOXES = Array.from({ length: GOAL }, (_, i) => i);

// 선분 둘 사이의 가장 가까운 거리(끝점에서 상대 선분까지 — 평행하거나 직각인 줄에는 이것으로 충분하다)
function apart(a: number[], b: number[]): number {
  const toSegment = (px: number, py: number, s: number[]) => {
    const dx = s[2] - s[0],
      dy = s[3] - s[1],
      t = Math.max(0, Math.min(1, ((px - s[0]) * dx + (py - s[1]) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(px - s[0] - dx * t, py - s[1] - dy * t);
  };
  return Math.min(
    toSegment(a[0], a[1], b),
    toSegment(a[2], a[3], b),
    toSegment(b[0], b[1], a),
    toSegment(b[2], b[3], a),
  );
}

describe("tapes", () => {
  it("상자의 수는 시작 화면이 말하는 목표와 같다", () => {
    expect(GOAL).toBe(UNBOX_GOAL.count);
  });

  it("테이프는 굵기까지 쳐도 상자 밖으로 나가지 않는다", () => {
    for (const seed of SEEDS)
      for (const index of BOXES) {
        const { line, reach } = layTape(index, seed);
        expect(reach).toBeLessThanOrEqual(MARGIN);
        for (const { x, y } of line.points) {
          expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
          expect(Math.max(x, y)).toBeLessThanOrEqual(FIELD);
        }
      }
  });

  it("공정: 어느 판이든 같은 차례의 상자는 길이·꺾는 각·굵기가 같다(운으로 기록이 갈리지 않는다)", () => {
    for (const index of BOXES) {
      const base = layTape(index, SEEDS[0]);
      for (const seed of SEEDS) {
        const tape = layTape(index, seed);
        expect(tape.line.total).toBeCloseTo(base.line.total, 6);
        expect(turnsOf(tape.line)).toEqual(turnsOf(base.line));
        expect(tape.reach).toBe(base.reach);
        expect(tape.isGuided).toBe(base.isGuided);
      }
    }
  });

  it("그래도 판마다 놓인 모양은 다르다(첫 상자만 늘 같다)", () => {
    const shapes = (index: number) =>
      new Set(SEEDS.map((seed) => JSON.stringify(layTape(index, seed).line.points)));
    expect(shapes(0).size).toBe(1);
    for (const index of BOXES.slice(2)) expect(shapes(index).size).toBeGreaterThanOrEqual(4);
  });

  it("같은 씨앗이면 같은 판이다", () => {
    for (const index of BOXES) expect(layTape(index, 42)).toEqual(layTape(index, 42));
  });

  it("굴곡: 처음 둘만 배우는 상자, 뒤로 갈수록 길고, 여섯째부터 얇고, 마지막이 가장 길다", () => {
    const tapes = BOXES.map((index) => layTape(index, 7));
    expect(tapes.map((t) => t.isGuided)).toEqual([true, true, ...Array(GOAL - 2).fill(false)]);
    for (let i = 1; i < THIN_FROM; i += 1)
      expect(tapes[i].line.total).toBeGreaterThan(tapes[i - 1].line.total);
    for (let i = 1; i < GOAL; i += 1)
      expect(tapes[i].reach).toBeLessThanOrEqual(tapes[i - 1].reach);
    expect(tapes[THIN_FROM].reach).toBeLessThan(tapes[THIN_FROM - 1].reach);
    expect(tapes[WOUND_FROM].line.total).toBeGreaterThan(tapes[WOUND_FROM - 1].line.total);
    const longest = Math.max(...tapes.map((t) => t.line.total));
    expect(tapes[LAST].line.total).toBe(longest);
  });

  it("칭칭 감긴 테이프도 옆줄과 겹치지 않는다(줄 사이가 굵기보다 넓다) — 어디가 테이프인지 헷갈리지 않는다", () => {
    for (const index of [WOUND_FROM, LAST]) {
      const { line, reach } = layTape(index, 7),
        segments = line.points
          .slice(1)
          .map((p, i) => [line.points[i].x, line.points[i].y, p.x, p.y]);
      for (let a = 0; a < segments.length; a += 1)
        for (let b = a + 2; b < segments.length; b += 1)
          expect(apart(segments[a], segments[b])).toBeGreaterThanOrEqual(reach * 2 + 16);
    }
  });

  it("열 개를 넘으면(계속 놀기) 뒤의 모양이 되풀이되고 배우는 상자는 다시 나오지 않는다", () => {
    for (let index = GOAL; index < GOAL + 20; index += 1)
      expect(layTape(index, 7).isGuided).toBe(false);
  });
});
