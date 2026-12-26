import { describe, expect, it } from "vitest";

import { keepBest, readBest } from "./best";

describe("to-do best", () => {
  it("적은 적이 없다 → null", () => {
    expect(readBest()).toBeNull();
  });

  it("처음 깬 기록 → 적힌다", () => {
    keepBest(52.3);
    expect(readBest()).toBe(52.3);
    expect(localStorage.getItem("suaci.to-do.best")).toBe("52.3");
  });

  it("더 빠른 기록 → 바뀐다", () => {
    keepBest(52.3);
    keepBest(44.1);
    expect(readBest()).toBe(44.1);
  });

  it("더 느린 기록 → 그대로다", () => {
    keepBest(44.1);
    keepBest(60);
    expect(readBest()).toBe(44.1);
  });

  it("엉뚱한 값이 적혀 있다 → 없는 것으로 친다", () => {
    localStorage.setItem("suaci.to-do.best", "abc");
    expect(readBest()).toBeNull();
  });
});
