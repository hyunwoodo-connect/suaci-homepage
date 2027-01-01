import { describe, expect, it } from "vitest";

import { DEFAULT_LOOK, optionsFor, readLook } from "./outfit";
import {
  canMoveIn,
  dressAs,
  dressOwned,
  ISLE_IDS,
  isComplete,
  nextIsle,
  ownedOf,
  piecesOf,
  wearsOwned,
  wornSet,
} from "./sets";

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
    expect(nextIsle(locks, "a")).toBe("holiday");
    for (const [, item] of piecesOf("moonlight").slice(0, 4)) locks.delete(item);
    expect([nextIsle(locks, "a"), ownedOf("moonlight", locks)]).toEqual(["moonlight", 4]);
    for (const [, item] of piecesOf("moonlight")) locks.delete(item);
    expect([isComplete("moonlight", locks, "a"), nextIsle(locks, "a")]).toEqual([true, "holiday"]);
    expect(nextIsle(new Map(), "a")).toBeNull();
  });

  it("한 벌을 입으면 → 그 섬의 한 벌로 읽히고, 저장했다 읽어도 섬이 남는다", () => {
    const look = dressAs({ ...DEFAULT_LOOK, board: "board" }, "candy");
    expect([wornSet(look), look.board, look.suit, look.isle]).toEqual([
      "candy",
      "",
      "suit_scoop",
      "candy",
    ]);
    expect(readLook(look)).toEqual(look);
    expect(wornSet({ ...look, hat: "" })).toBeNull();
  });

  it("몸 b 의 한 벌 → 다른 몸의 머리 없이도 다 모으고, 입어도 제 머리를 쓴다", () => {
    const locks = new Map([["hair_holo", "틈"]]),
      look = { ...DEFAULT_LOOK, body: "b", hair: "hair_perm" };
    const dressed = dressAs(look, "moonlight");
    expect([isComplete("moonlight", locks, "b"), isComplete("moonlight", locks, "a")]).toEqual([
      true,
      false,
    ]);
    expect([dressed.hair, wornSet(dressed)]).toEqual(["hair_perm", "moonlight"]);
    expect(dressOwned(look, "moonlight", new Map()).hair).toBe("hair_perm");
  });

  it("망토를 걸친 채 일부만 모은 섬으로 이사하면 → 허리 고리가 남고 망토는 벗는다", () => {
    const look = dressOwned({ ...DEFAULT_LOOK, back: "moon_cape" }, "moonlight", new Map());
    expect([look.waist, look.back]).toEqual(["moon_ring", ""]);
    expect(readLook(look)).toEqual(look);
  });

  it("셋을 모으면 → 이사할 수 있고, 받은 셋만 입는다", () => {
    const locks = lockAll(),
      mine = piecesOf("orbit").slice(0, 3);
    for (const [, item] of mine.slice(0, 2)) locks.delete(item);
    expect(canMoveIn("orbit", locks)).toBe(false);
    locks.delete(mine[2][1]);
    expect(canMoveIn("orbit", locks)).toBe(true);
    const look = dressOwned(DEFAULT_LOOK, "orbit", locks);
    expect([look.suit, look.hat, look.back, look.board, look.pet, look.isle]).toEqual([
      "suit_astro",
      "helmet_astro",
      "jetpack",
      "",
      "",
      "orbit",
    ]);
    expect(wearsOwned(look, "orbit", locks)).toBe(true);
    expect(wearsOwned({ ...look, hat: "" }, "orbit", locks)).toBe(false);
  });
});
