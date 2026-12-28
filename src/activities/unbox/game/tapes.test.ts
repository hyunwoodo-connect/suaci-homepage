import { describe, expect, it } from "vitest";

import { UNBOX_GOAL } from "../goal";
import { turnsOf } from "./path";
import { HOLD } from "./round";
import {
  CAT_AGAIN,
  CAT_BOX,
  FIELD,
  FRAGILE_FROM,
  GENTLE_MOST,
  GOAL,
  LAND,
  LAST,
  layTape,
  MARGIN,
  reversed,
  shapeCount,
  STICKER,
  THIN_FROM,
} from "./tapes";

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

// 뒤집고 돌려도 같은 모양이면 같은 이름: 줄의 길이들과, 첫 꺾임을 기준으로 본 꺾는 쪽들(긋는 쪽을 뒤집은 것과 견주어 앞선 것)
function shapeKey(points: readonly { x: number; y: number }[]): string {
  const name = (path: readonly { x: number; y: number }[]) => {
    const runs = path
        .slice(1)
        .map((p, i) => Math.round(Math.hypot(p.x - path[i].x, p.y - path[i].y))),
      sides = path.slice(2).map((p, i) => {
        const a = path[i],
          b = path[i + 1];
        return Math.sign((b.x - a.x) * (p.y - b.y) - (b.y - a.y) * (p.x - b.x));
      }),
      first = sides[0] ?? 1;
    return `${runs.join(",")}|${sides.map((side) => side * first).join(",")}`;
  };
  return [name(points), name([...points].reverse())].sort()[0];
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

  it("칸에 놓일 수 있는 모양은 판에 따라 다 나온다", () => {
    for (const index of BOXES) {
      const seen = new Set(SEEDS.map((seed) => shapeKey(layTape(index, seed).line.points)));
      expect(seen.size).toBe(shapeCount(index));
    }
  });

  it("굴곡: 처음 둘만 배우는 상자, 꺾임은 둘까지, 넷째까지는 길어지고, 여섯째부터 얇고, 마지막이 가장 얇다", () => {
    const tapes = BOXES.map((index) => layTape(index, 7));
    expect(tapes.map((t) => t.isGuided)).toEqual([true, true, ...Array(GOAL - 2).fill(false)]);
    for (const tape of tapes) expect(tape.line.points.length).toBeLessThanOrEqual(4);
    for (let i = 1; i <= THIN_FROM; i += 1)
      expect(tapes[i].line.total).toBeGreaterThan(tapes[i - 1].line.total);
    for (const tape of tapes.slice(THIN_FROM))
      expect(tape.line.total).toBeGreaterThan(tapes[THIN_FROM - 1].line.total);
    // 끝으로 갈수록 굵어지는 데가 없다 — 마지막이 가장 얇다
    for (let i = 1; i < GOAL; i += 1)
      expect(tapes[i].reach).toBeLessThanOrEqual(tapes[i - 1].reach);
    expect(tapes[THIN_FROM].reach).toBeLessThan(tapes[THIN_FROM - 1].reach);
    expect(tapes[LAST].reach).toBeLessThan(tapes[LAST - 1].reach);
  });

  it("긴 숙제가 없다: 폰(390폭)에서 가장 긴 테이프도 1,200px 을 넘지 않는다", () => {
    const scale = 362 / (FIELD + MARGIN * 2);
    for (const index of BOXES) expect(layTape(index, 7).line.total * scale).toBeLessThan(1200);
  });

  it("꺾인 테이프는 어느 모양이든 옆줄과 겹치지 않는다(줄 사이가 굵기보다 넓다) — 어디가 테이프인지 헷갈리지 않는다", () => {
    for (const seed of SEEDS)
      for (const index of BOXES.slice(2)) {
        const { line, reach } = layTape(index, seed),
          segments = line.points
            .slice(1)
            .map((p, i) => [line.points[i].x, line.points[i].y, p.x, p.y]);
        for (let a = 0; a < segments.length; a += 1)
          for (let b = a + 2; b < segments.length; b += 1)
            expect(apart(segments[a], segments[b])).toBeGreaterThanOrEqual(reach * 2 + 16);
      }
  });

  it("파손주의 스티커는 마지막 상자에만 둘, 어느 모양이든 같은 길이로 같은 데에 붙는다", () => {
    for (const seed of SEEDS)
      for (const index of BOXES) {
        const { stickers } = layTape(index, seed);
        if (index !== LAST) expect(stickers).toEqual([]);
        else expect(stickers).toEqual(layTape(LAST, 7).stickers);
      }
    const [first, second] = layTape(LAST, 7).stickers;
    expect(first.to - first.from).toBe(STICKER);
    expect(second.to - second.from).toBe(STICKER);
    expect(second.from).toBeGreaterThan(first.to);
  });

  it("스티커와 그 앞의 건너뛰는 자리는 곧은 한 줄 위에 있다 — 모서리에서 떨어져 있어 멈출 틈이 있다", () => {
    for (const seed of SEEDS) {
      const { line, stickers } = layTape(LAST, seed);
      for (const { from, to } of stickers) {
        const before = Math.max(...line.marks.filter((mark) => mark <= from)),
          after = Math.min(...line.marks.filter((mark) => mark >= to));
        expect(from - LAND - before).toBeGreaterThanOrEqual(HOLD);
        expect(after - to).toBeGreaterThanOrEqual(HOLD);
      }
    }
  });

  it("살살 구간은 넷째부터, 하나가 220칸을 넘지 않고, 구간 사이에는 쭉 긋는 길이 100칸 넘게 있다", () => {
    for (const seed of SEEDS)
      for (const index of BOXES) {
        const { gentles, line } = layTape(index, seed);
        if (index < FRAGILE_FROM) expect(gentles).toEqual([]);
        else expect(gentles.length).toBeGreaterThanOrEqual(1);
        gentles.forEach((span, nth) => {
          const before = nth === 0 ? -Infinity : gentles[nth - 1].to;
          expect(span.to - span.from).toBeLessThanOrEqual(GENTLE_MOST);
          expect(span.from).toBeGreaterThanOrEqual(0);
          expect(span.to).toBeLessThanOrEqual(line.total);
          expect(span.from - before).toBeGreaterThan(100);
        });
      }
  });

  it("박자: 여섯째부터는 한 상자에 살살 구간이 둘이다(살살 — 쭉 — 살살)", () => {
    for (const index of BOXES.slice(THIN_FROM)) expect(layTape(index, 7).gentles).toHaveLength(2);
  });

  it("공정: 살살 구간의 길이는 어느 판이든 같다", () => {
    for (const index of BOXES.slice(FRAGILE_FROM)) {
      const lengths = SEEDS.map((seed) => {
        const spans = layTape(index, seed).gentles.map((span) => span.to - span.from);
        return spans.reduce((sum, long) => sum + long, 0);
      });
      expect(new Set(lengths).size).toBe(1);
      expect(lengths[0]).toBeGreaterThan(0);
    }
  });

  it("고양이는 셋째 상자에 앉고 여덟째에 다시 온다 — 처음과 끝에서 떨어진 곧은 줄 위, 살살 구간 밖에", () => {
    for (const seed of SEEDS)
      for (const index of BOXES) {
        const { paw, line, gentles } = layTape(index, seed),
          at = paw ?? 0;
        if (index !== CAT_BOX && index !== CAT_AGAIN) expect(paw).toBeNull();
        else {
          expect(at).toBeGreaterThan(60);
          expect(at).toBeLessThan(line.total - 60);
          expect(gentles.some((span) => at >= span.from && at <= span.to)).toBe(false);
        }
      }
  });

  it("뒤집은 테이프는 같은 길이를 반대쪽 끝에서 긋는다(두 번 뒤집으면 처음 그대로)", () => {
    const tape = layTape(LAST, 7),
      back = reversed(tape),
      [first] = tape.stickers,
      [, mirrored] = back.stickers;
    expect(back.line.total).toBe(tape.line.total);
    expect(back.line.points[0]).toEqual(tape.line.points[tape.line.points.length - 1]);
    expect(mirrored).toEqual({
      from: tape.line.total - first.to,
      to: tape.line.total - first.from,
    });
    expect(reversed(back).line.points).toEqual(tape.line.points);
    expect(reversed(back).gentles).toEqual(tape.gentles);
    expect(back.gentles[0].from).toBeLessThan(back.gentles[1].from);
  });

  it("열 개를 넘으면(계속 놀기) 뒤의 모양이 되풀이되고 배우는 상자는 다시 나오지 않는다", () => {
    for (let index = GOAL; index < GOAL + 20; index += 1)
      expect(layTape(index, 7).isGuided).toBe(false);
  });
});
