import { describe, expect, it } from "vitest";

import { seeded } from "./rng";
import { GOAL } from "./round";
import { SLIP_WORDS, farewell, shuffleNames } from "./words";

describe("게임의 말", () => {
  it("별자리 이름은 한 판에 쓸 만큼 있고 안 겹친다", () => {
    const names = shuffleNames(seeded(1));
    expect(names.length).toBeGreaterThanOrEqual(GOAL);
    expect(new Set(names).size).toBe(names.length);
  });

  it("끝의 한 줄은 기록에 따라 다르다", () => {
    const lines = [30, 80, 120].map((seconds) => farewell(seconds));
    expect(new Set(lines).size).toBe(3);
  });

  it("틀린 까닭마다 할 말이 있다", () => {
    for (const words of Object.values(SLIP_WORDS)) expect(words.length).toBeGreaterThan(0);
  });
});
