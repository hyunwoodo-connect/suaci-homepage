import { describe, expect, it } from "vitest";

import { demoAt } from "./demo";
import { buildRoom, isOpen, stepFrom } from "./room";

const room = buildRoom(0, false);

describe("첫 화면의 시연", () => {
  it("손이 움직이기 전에는 밀지 않았다", () => {
    const demo = demoAt(room, 0.1);
    expect(demo.slide).toBe(0);
    expect(demo.isPushing).toBe(false);
  });

  it("한 번 미는 사이에 손이 끝까지 간다", () => {
    expect(demoAt(room, 0.3).isPushing).toBe(true);
    expect(demoAt(room, 0.8).slide).toBe(1);
  });

  it("서 있는 칸에서 열린 쪽만 돌아가며 민다", () => {
    const shown = new Set(Array.from({ length: 8 }, (_, k) => demoAt(room, k * 1.1 + 0.5).pushed));
    expect(shown.size).toBeGreaterThan(1);
    for (const dir of shown) expect(isOpen(room, stepFrom(room.start, dir))).toBe(true);
  });
});
