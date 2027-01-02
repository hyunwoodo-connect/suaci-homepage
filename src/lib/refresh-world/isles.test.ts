import { describe, expect, it } from "vitest";

import { ISLE_IDS } from "@/lib/avatar/items";

import { ISLES } from "./isles";

describe("isles", () => {
  it("아이템 표의 섬 → 모두 제 모습이 있고, 모습만 있는 섬은 없다", () => {
    const ids = ISLES.map((isle) => isle.id).sort();
    expect(ids).toEqual([...ISLE_IDS].sort());
  });
});
