import { describe, expect, it } from "vitest";

import { farewell } from "./farewell";

describe("farewell", () => {
  it.each([
    [{ seconds: 47.3, hits: 0, best: 20 }, "47.3초. 한 장도 안 맞았는데요"],
    [{ seconds: 92, hits: 9, best: 14 }, "92.0초. 고지서 9장을 맞고도요"],
    [{ seconds: 58.2, hits: 2, best: 41 }, "58.2초. 41개를 내리 받았는데요"],
    [{ seconds: 44.9, hits: 1, best: 22 }, "44.9초 모아서 3초 만에 나갔어요"],
    [{ seconds: 71.5, hits: 3, best: 18 }, "모으는 데 71.5초, 나가는 데 3초"],
  ])("%o → %s", (payday, expected) => {
    expect(farewell(payday)).toBe(expected);
  });
});
