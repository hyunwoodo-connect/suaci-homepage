import { describe, expect, it } from "vitest";

import { isTurnedFor, toRoom, toScreen, worldX, worldZ } from "./fit";
import { DIRS } from "./room";

describe("방을 화면에 앉히기", () => {
  it("방의 한가운데 칸은 세계의 한가운데다", () => {
    expect(worldX(4)).toBe(0);
    expect(worldZ(7)).toBe(0);
  });

  it("세운 폰은 민 쪽이 그대로 방의 쪽이다", () => {
    expect(isTurnedFor(390, 844)).toBe(false);
    for (const dir of DIRS) expect(toRoom(dir, false)).toBe(dir);
  });

  it("눕힌 화면은 방을 옆에서 본다: 화면의 위가 방의 오른쪽, 화면의 오른쪽이 방의 아래", () => {
    expect(isTurnedFor(844, 390)).toBe(true);
    expect(toRoom("up", true)).toBe("right");
    expect(toRoom("right", true)).toBe("down");
  });

  it("방의 쪽과 화면의 쪽은 서로 되돌아온다", () => {
    for (const dir of DIRS) {
      const there = toRoom(dir, true);
      expect(toScreen(there, true)).toBe(dir);
    }
  });
});
