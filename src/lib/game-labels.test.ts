import { describe, expect, it } from "vitest";

import { recordLine, recordText, selfLine, standingLine, targetLine } from "./game-labels";

describe("game-labels", () => {
  it("recordText: 소수 한 자리, 올리지 않고 버린다(시계와 같은 쪽)", () => {
    expect(recordText(49.4)).toBe("49.4초");
    expect(recordText(49.96)).toBe("49.9초");
    expect(recordText(72.3)).toBe("1분 12.3초");
  });

  it("recordLine: 처음 깬 판 → 견줄 줄이 없다", () => {
    expect(recordLine(49.4, undefined)).toBeNull();
  });

  it("recordLine: 더 빨랐으면 → NEW RECORD! 과 얼마나 줄였는지", () => {
    expect(recordLine(47.2, 49.4)).toBe("NEW RECORD! -2.2초");
  });

  it("recordLine: 느렸으면 → 내 최고까지 얼마 남았는지, 같으면 → 똑같다고", () => {
    expect(recordLine(52, 49.4)).toBe("BEST 49.4초 (+2.6초)");
    expect(recordLine(49.4, 49.4)).toBe("BEST 타이 기록");
  });

  it("selfLine: 처음이면 첫 기록, 점수는 올렸다고", () => {
    expect(selfLine({ kind: "seconds", value: 49.4 })).toEqual({ text: "FIRST CLEAR!" });
    expect(selfLine({ kind: "score", value: 1350, before: 1200 })).toEqual({
      stamp: "NEW RECORD!",
      text: "+150점",
    });
    const behind = selfLine({ kind: "score", value: 900, before: 1200 });
    expect(behind).toEqual({ text: "BEST 1,200점 (-300점)" });
  });

  it("standingLine: 넘었으면 그 사람, 아니면 위 사람까지, 맨 위면 1위", () => {
    const above = { rank: 4, name: "쉬는중", value: 28.5 };
    const below = { rank: 6, name: "라임23", value: 31 };
    const mine = { kind: "seconds", value: 30, rank: 5, above, below, gap: 1.5 } as const;
    expect(standingLine({ ...mine, passed: below })).toBe("라임23 추월!");
    expect(standingLine(mine)).toBe("▲ 쉬는중 1.5초");
    expect(standingLine({ ...mine, gap: 0 })).toBe("▲ 쉬는중 동점 · 먼저 깬 쪽이 위");
    expect(standingLine({ kind: "seconds", value: 20, rank: 1 })).toBe("NO.1!");
    expect(standingLine({ kind: "seconds", value: 300 })).toBe("#1,000+");
  });

  it("targetLine: 넘을 사람 · 지키는 중 · 이번 주 1위", () => {
    const rival = { rank: 4, name: "쉬는중", value: 28.5 };
    expect(targetLine({ is: "chase", kind: "seconds", rival })).toBe("TARGET · 쉬는중 28.5초");
    expect(targetLine({ is: "defend" })).toBe("NO.1 방어전");
    const top = { rank: 1, name: "일등", value: 1500 };
    expect(targetLine({ is: "top", kind: "score", rival: top })).toBe("NO.1 · 일등 1,500점");
  });
});
