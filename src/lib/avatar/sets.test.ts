import { describe, expect, it } from "vitest";

import { DEFAULT_LOOK, optionsFor, readLook } from "./outfit";
import { dressAs, ISLE_IDS, isComplete, nextIsle, ownedOf, piecesOf, wornSet } from "./sets";

const lockAll = () =>
  new Map(ISLE_IDS.flatMap((isle) => piecesOf(isle)).map(([, item]) => [item, "게임"]));

describe("sets", () => {
  it("모든 섬 → 다섯 칸이고, 칸마다 옷장에서 고를 수 있는 옷이다", () => {
    for (const isle of ISLE_IDS) {
      expect(piecesOf(isle), isle).toHaveLength(5);
      for (const [tab, item] of piecesOf(isle)) expect(optionsFor(tab), item).toContain(item);
    }
  });

  it("옷 하나는 한 섬에만 든다", () => {
    const items = ISLE_IDS.flatMap((isle) => piecesOf(isle)).map(([, item]) => item);
    expect(new Set(items).size).toBe(items.length);
  });

  it("다음 섬 → 가장 많이 모은 것, 다 모은 섬은 뺀다", () => {
    const locks = lockAll();
    expect(nextIsle(locks)).toBe("holiday");
    for (const [, item] of piecesOf("moonlight").slice(0, 4)) locks.delete(item);
    expect([nextIsle(locks), ownedOf("moonlight", locks)]).toEqual(["moonlight", 4]);
    for (const [, item] of piecesOf("moonlight")) locks.delete(item);
    expect([isComplete("moonlight", locks), nextIsle(locks)]).toEqual([true, "holiday"]);
    expect(nextIsle(new Map())).toBeNull();
  });

  it("한 벌을 입으면 → 그 섬의 한 벌로 읽히고, 저장했다 읽어도 섬이 남는다", () => {
    const look = dressAs({ ...DEFAULT_LOOK, board: "board" }, "candy");
    expect([wornSet(look), look.board, look.bot, look.isle]).toEqual([
      "candy",
      "",
      "ice_cream",
      "candy",
    ]);
    expect(readLook(look)).toEqual(look);
    expect(wornSet({ ...look, hat: "" })).toBeNull();
  });
});
