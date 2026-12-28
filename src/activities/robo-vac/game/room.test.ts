import { describe, expect, it } from "vitest";

import { buildRoom, COLS, distancesFrom, pathBetween, PLAN_COUNT, ROWS, stepFrom } from "./room";

const rooms = Array.from({ length: PLAN_COUNT * 2 }, (_, k) => buildRoom(k >> 1, k % 2 === 1));

describe("방", () => {
  it("모든 방: 바닥이 한 덩어리로 이어져 있다(못 가는 구석이 없다)", () => {
    for (const room of rooms) {
      const far = distancesFrom(room, room.start);
      for (let cell = 0; cell < COLS * ROWS; cell += 1) {
        if (!room.blocked[cell]) expect(far[cell]).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("모든 방: 한가운데에서 위아래 세 칸·양옆 두 칸이 비어 있다(첫 묶음의 자리)", () => {
    for (const room of rooms) {
      for (const [dir, count] of [
        ["up", 3],
        ["down", 3],
        ["left", 2],
        ["right", 2],
      ] as const) {
        let cell: number | null = room.start;
        for (let k = 0; k < count; k += 1) {
          cell = stepFrom(cell ?? 0, dir);
          expect(cell !== null && !room.blocked[cell]).toBe(true);
        }
      }
    }
  });

  it("충전대는 막힌 칸이고, 바로 앞 칸은 비어 있어 어디서든 돌아갈 길이 있다", () => {
    for (const room of rooms) {
      expect(room.blocked[room.dock]).toBe(true);
      expect(room.furniture[room.dock]).toBe(false);
      expect(room.blocked[room.door]).toBe(false);
      const path = pathBetween(room, room.start, room.door);
      expect(path.at(-1)).toBe(room.door);
    }
  });

  it("좌우를 뒤집어도 막힌 칸의 수는 같다", () => {
    for (let plan = 0; plan < PLAN_COUNT; plan += 1) {
      const count = (isMirrored: boolean) =>
        buildRoom(plan, isMirrored).blocked.filter(Boolean).length;
      expect(count(true)).toBe(count(false));
    }
  });
});
