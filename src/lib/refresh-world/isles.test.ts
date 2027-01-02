import { describe, expect, it } from "vitest";

import { ISLE_IDS } from "@/lib/avatar/items";

import { keepsMaps } from "../../../tools/assets/recipe.mjs";
import { ISLES, PLAIN } from "./isles";

describe("isles", () => {
  it("아이템 표의 섬 → 모두 제 모습이 있고, 모습만 있는 섬은 없다", () => {
    const ids = ISLES.map((isle) => isle.id).sort();
    expect(ids).toEqual([...ISLE_IDS].sort());
  });

  it("섬에 세우는 모델 → 모두 제 재질의 그림을 그대로 싣는다(빌드가 빼면 금속처럼 어두워진다)", () => {
    const keys = [PLAIN, ...ISLES].flatMap((isle) => [...isle.things, ...isle.far]);
    expect(keys.map((spot) => spot.key).filter((key) => !keepsMaps(key))).toEqual([]);
  });
});
