import { describe, expect, it } from "vitest";

import type { MyRank, Ranking } from "@/types";

import { gapBetween, judgeSelf, judgeStanding, pickTarget } from "./compete";

const base = { eventId: "teum01", week: "2026W52", kind: "seconds" } as const;
const mine = (over: Partial<MyRank> = {}): MyRank => ({ ...base, ...over });
const above = { rank: 4, name: "쉬는중", value: 28.5 };
const below = { rank: 6, name: "라임23", value: 31 };

describe("gapBetween", () => {
  it("초는 0.1초로 맞춘다(소수 오차가 보이지 않게), 점수는 정수", () => {
    expect(gapBetween("seconds", 49.4, 47.2)).toBe(2.2);
    expect(gapBetween("seconds", 47.2, 49.4)).toBe(2.2);
    expect(gapBetween("score", 1200, 1350)).toBe(150);
  });
});

describe("judgeSelf — 나와의 경쟁", () => {
  it("처음 깬 판 → first", () => {
    expect(judgeSelf({ kind: "seconds", value: 49.4 })).toEqual({ is: "first" });
  });

  it("초: 더 빨랐으면 → best 와 줄인 시간", () => {
    expect(judgeSelf({ kind: "seconds", value: 47.2, before: 49.4 })).toEqual({
      is: "best",
      gap: 2.2,
    });
  });

  it("초: 느렸으면 → behind 와 남은 차이·내 최고", () => {
    const verdict = judgeSelf({ kind: "seconds", value: 52, before: 49.4 });
    expect(verdict).toEqual({ is: "behind", gap: 2.6, best: 49.4 });
  });

  it("같으면 → tie", () => {
    expect(judgeSelf({ kind: "seconds", value: 49.4, before: 49.4 })).toEqual({ is: "tie" });
  });

  it("점수: 높아야 best", () => {
    expect(judgeSelf({ kind: "score", value: 1350, before: 1200 })).toEqual({
      is: "best",
      gap: 150,
    });
    const verdict = judgeSelf({ kind: "score", value: 900, before: 1200 });
    expect(verdict).toEqual({ is: "behind", gap: 300, best: 1200 });
  });
});

describe("judgeStanding — 남과의 경쟁", () => {
  it("순위가 없는 판(랭킹 없는 놀거리·기록 없음·가려짐·못 받음) → null", () => {
    expect(judgeStanding(mine(), null)).toBeNull();
    expect(judgeStanding(mine(), mine())).toBeNull();
    expect(judgeStanding(mine(), mine({ kind: "none" }))).toBeNull();
    expect(judgeStanding(mine(), mine({ value: 30, isHidden: true }))).toBeNull();
  });

  it("등수와 바로 위 사람까지의 차이", () => {
    const before = mine({ value: 30, rank: 5, above, below });
    const after = mine({ value: 30, rank: 5, above, below });
    expect(judgeStanding(before, after)).toEqual({
      kind: "seconds",
      value: 30,
      rank: 5,
      above,
      below,
      gap: 1.5,
    });
  });

  it("이번 판으로 등수가 올랐으면 → 지금 바로 뒤 사람을 넘었다", () => {
    const before = mine({ value: 32, rank: 6, above: { ...below, rank: 5 } });
    const after = mine({ value: 30, rank: 5, above, below });
    expect(judgeStanding(before, after)?.passed).toEqual(below);
  });

  it("이번 주 첫 기록인데 뒤에 사람이 있으면 → 넘었다", () => {
    expect(judgeStanding(mine(), mine({ value: 30, rank: 5, above, below }))?.passed).toEqual(
      below,
    );
  });

  it("기록은 줄였지만 등수가 그대로면 → 넘은 사람이 없다", () => {
    const before = mine({ value: 30.5, rank: 5, above, below });
    const after = mine({ value: 30, rank: 5, above, below });
    expect(judgeStanding(before, after)).not.toHaveProperty("passed");
  });

  it("기록이 그대로인데 남이 빠져 등수만 올랐으면 → 넘었다고 하지 않는다", () => {
    const before = mine({ value: 30, rank: 6, above, below });
    const after = mine({ value: 30, rank: 5, above, below });
    expect(judgeStanding(before, after)).not.toHaveProperty("passed");
  });

  it("판 전의 순위를 묻지 못했으면(undefined·null) → 넘었다고 하지 않는다", () => {
    const after = mine({ value: 30, rank: 5, above, below });
    expect(judgeStanding(undefined, after)).not.toHaveProperty("passed");
    expect(judgeStanding(null, after)).not.toHaveProperty("passed");
  });

  it("1,000위 밖 → 등수 없이 내 기록만", () => {
    const after = mine({ value: 300, isBeyond: true });
    expect(judgeStanding(mine(), after)).toEqual({ kind: "seconds", value: 300 });
  });

  it("점수: 위 사람까지의 점수 차이", () => {
    const top = { rank: 1, name: "쉬는중", value: 1500 };
    const after = mine({ kind: "score", value: 1350, rank: 2, above: top });
    expect(judgeStanding(undefined, after)?.gap).toBe(150);
  });
});

describe("pickTarget — 시작 화면의 넘을 기록", () => {
  const ranking: Ranking = {
    ...base,
    rows: [{ rank: 1, name: "일등", value: 20, achievedAt: 1 }],
  };

  it("내 바로 위 사람이 있으면 그 사람", () => {
    const target = pickTarget(mine({ value: 30, rank: 5, above }), ranking);
    expect(target).toEqual({ is: "chase", kind: "seconds", rival: above });
  });

  it("내가 1위면 지키는 중", () => {
    expect(pickTarget(mine({ value: 19, rank: 1 }), ranking)).toEqual({ is: "defend" });
  });

  it("내 순위가 없으면(손님·이번 주 기록 없음) 이번 주 1위", () => {
    const top = { is: "top", kind: "seconds", rival: { rank: 1, name: "일등", value: 20 } };
    expect(pickTarget(undefined, ranking)).toEqual(top);
    expect(pickTarget(mine(), ranking)).toEqual(top);
    expect(pickTarget(mine({ value: 300, isBeyond: true }), ranking)).toEqual(top);
  });

  it("랭킹이 없거나 비었으면 null", () => {
    expect(pickTarget(undefined, null)).toBeNull();
    expect(pickTarget(undefined, { ...ranking, rows: [] })).toBeNull();
    expect(pickTarget(undefined, { ...ranking, kind: "none" })).toBeNull();
  });
});
