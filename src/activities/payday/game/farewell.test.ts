import { describe, expect, it } from "vitest";

import { farewell } from "./farewell";

describe("farewell", () => {
  it.each([
    [{ hits: 0, best: 20 }, "한 장도 안 맞았는데, 텅장"],
    [{ hits: 9, best: 14 }, "고지서 9장을 맞고 모았는데, 텅장"],
    [{ hits: 2, best: 61 }, "61개를 내리 받았는데, 텅장"],
    [{ hits: 1, best: 22 }, "월급은 스쳐 갈 뿐, 텅장"],
  ])("%o → %s", (payday, expected) => {
    expect(farewell(payday)).toBe(expected);
  });
});
