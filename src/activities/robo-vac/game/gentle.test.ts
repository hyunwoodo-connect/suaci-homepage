import { describe, expect, it } from "vitest";

import { gentleTrail } from "./gentle";
import { makeLayout } from "./layout";
import { gap, isOpen } from "./room";
import { WAVE_SIZE } from "./rules";

describe("gentleTrail", () => {
  const { room } = makeLayout(11);

  it("선 자리 옆에서 시작해 한 칸씩 이어지는 열 칸을 깐다", () => {
    const trail = gentleTrail(room, room.start, new Set()) ?? [];
    expect(trail).toHaveLength(WAVE_SIZE);
    expect(new Set(trail).size).toBe(WAVE_SIZE);
    expect(trail).not.toContain(room.start);
    let before = room.start;
    for (const cell of trail) {
      expect(isOpen(room, cell)).toBe(true);
      expect(gap(before, cell)).toBe(1);
      before = cell;
    }
  });

  it("막힌 칸(양말)은 지나지 않는다", () => {
    const open = gentleTrail(room, room.start, new Set()) ?? [],
      blocked = new Set(open.slice(0, 3)),
      trail = gentleTrail(room, room.start, blocked) ?? [];
    expect(trail).toHaveLength(WAVE_SIZE);
    for (const cell of trail) expect(blocked.has(cell)).toBe(false);
  });

  it("되도록 곧게 뻗는다: 꺾이는 곳이 넷을 넘지 않는다", () => {
    const trail = gentleTrail(room, room.start, new Set()) ?? [],
      cells = [room.start, ...trail];
    let turns = 0;
    for (let k = 2; k < cells.length; k += 1) {
      const isStraight = cells[k] - cells[k - 1] === cells[k - 1] - cells[k - 2];
      if (!isStraight) turns += 1;
    }
    expect(turns).toBeLessThanOrEqual(4);
  });
});
