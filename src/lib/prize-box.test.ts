import { beforeEach, describe, expect, it, vi } from "vitest";

import { PRIZES_KEY, keepItems, keepPrizes, readOwnedItems } from "./prize-box";

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("keepPrizes·keepItems", () => {
  it("받은 것 가운데 옷만 이 기기에 남긴다(덤 포인트는 남기지 않는다)", () => {
    const kept = keepPrizes([
      { kind: "item", item: "board" },
      { kind: "points", points: 5 },
    ]);
    expect([kept, [...readOwnedItems()]]).toEqual([true, ["board"]]);
  });

  it("이미 있던 옷에 더한다(같은 옷은 한 번만)", () => {
    keepItems(["board"]);
    keepItems(["board", "bouquet"]);
    expect([...readOwnedItems()].sort()).toEqual(["board", "bouquet"]);
  });

  it("저장을 막아 둔 브라우저 → false", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(keepItems(["board"])).toBe(false);
  });
});

describe("readOwnedItems", () => {
  it.each([
    ["없음", null],
    ["깨진 글", "{"],
    ["모양이 다름", JSON.stringify({ v: 1 })],
    ["목록이 아님", JSON.stringify({ items: "board" })],
  ])("%s → 빈 것", (_name, stored) => {
    if (stored !== null) localStorage.setItem(PRIZES_KEY, stored);
    expect(readOwnedItems().size).toBe(0);
  });

  it("글자가 아닌 칸은 버린다", () => {
    localStorage.setItem(PRIZES_KEY, JSON.stringify({ items: ["board", 3, null] }));
    expect([...readOwnedItems()]).toEqual(["board"]);
  });
});
