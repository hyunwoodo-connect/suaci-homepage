import { describe, expect, it } from "vitest";

import { bestLine, recapLine, recordText } from "./note";

describe("recapLine", () => {
  it("상자를 여러 번 엎었다 → 그 이야기가 먼저다", () => {
    expect(recapLine({ drops: 90, spills: 3, misses: 0, bestChain: 9 })).toBe(
      "상자를 3번 엎긴 했지만",
    );
  });
  it("길게 이어 합쳤다 → 연쇄를 자랑한다", () => {
    expect(recapLine({ drops: 60, spills: 1, misses: 0, bestChain: 7 })).toBe("한 번에 7번 톡톡톡");
  });
  it("적게 떨어뜨렸다 → 알뜰하다고 한다", () => {
    expect(recapLine({ drops: 36, spills: 0, misses: 0, bestChain: 4 })).toBe(
      "과일 36알로 알뜰하게",
    );
  });
  it("한 번 엎었다 → 고양이를 떠올린다", () => {
    expect(recapLine({ drops: 60, spills: 1, misses: 0, bestChain: 4 })).toBe(
      "고양이는 좀 놀랐지만",
    );
  });
  it("별일 없었다 → 떨어뜨린 수를 말한다", () => {
    expect(recapLine({ drops: 60, spills: 0, misses: 0, bestChain: 4 })).toBe(
      "과일 60알을 떨어뜨린 끝에",
    );
  });
  it("여러 번 빗맞혔다 → 튕겨 나간 과일 이야기를 한다", () => {
    const line = recapLine({ drops: 60, spills: 0, misses: 6, bestChain: 4 });
    expect(line).toBe("6알은 고양이 몫이 됐지만");
  });
});

describe("기록", () => {
  it("걸린 시간 → 소수 한 자리 초", () => {
    expect(recordText(49.44)).toBe("49.4초");
  });
  it("처음 깼거나 지난 최고보다 빠르다 → 새 기록이라고 한다", () => {
    expect(bestLine(49.4, null)).toBe("내 최고 기록!");
    expect(bestLine(45, 47.2)).toBe("내 최고 기록!");
  });
  it("지난 최고보다 느리다 → 지난 최고를 보여 준다", () => {
    expect(bestLine(49.4, 47.2)).toBe("내 최고 47.2초");
  });
});
