import { describe, expect, it } from "vitest";

import { recordClear } from "@/lib/play-record";
import type { EventSummary } from "@/types";

import { pickNextGame, pickTodayGame } from "./next-game";

function game(slug: string, order: number, over: Partial<EventSummary> = {}): EventSummary {
  return {
    eventId: `${slug}01`,
    slug,
    activityId: slug,
    phase: "live",
    startAt: 0,
    startDtm: "",
    card: { title: slug, summary: "", order },
    play: { points: 10, boxCount: 3, minSeconds: 30, rank: "seconds" },
    ...over,
  };
}
const clear = (slug: string) =>
  recordClear({ eventId: `${slug}01`, activityId: slug, at: 1, seconds: 40 });

describe("pickNextGame", () => {
  const games = [game("c", 3), game("a", 1), game("b", 2)];

  it("목록의 차례로 바로 다음 게임", () => {
    expect(pickNextGame(games, "a")?.slug).toBe("b");
  });

  it("다음 게임을 이미 깼으면 → 아직 안 깬 게임으로 건너뛴다", () => {
    clear("b");
    expect(pickNextGame(games, "a")?.slug).toBe("c");
  });

  it("마지막 게임이면 → 처음으로 돌고, 다 깼어도 다음 것을 권한다", () => {
    clear("a");
    clear("b");
    expect(pickNextGame(games, "c")?.slug).toBe("a");
  });

  it("닫힌 것·게임이 아닌 놀거리는 권하지 않는다. 남는 게 없으면 null", () => {
    const others = [
      game("a", 1),
      game("b", 2, { phase: "ended" }),
      game("c", 3, { play: undefined }),
    ];
    expect(pickNextGame(others, "a")).toBeNull();
  });
});

describe("pickTodayGame", () => {
  const games = [game("c", 3), game("a", 1), game("b", 2), game("soon", 0, { phase: "upcoming" })];

  it("깬 게임이 없으면 → 목록의 첫 열린 게임", () => {
    const cleared = new Set<string>();
    expect(pickTodayGame(games, cleared)?.slug).toBe("a");
  });

  it("깬 게임은 건너뛴다 → 아직 안 깬 첫 게임", () => {
    const cleared = new Set(["a01"]);
    expect(pickTodayGame(games, cleared)?.slug).toBe("b");
  });

  it("다 깼으면 → 깬 지 가장 오래된 게임", () => {
    recordClear({ eventId: "a01", activityId: "a", at: 30, seconds: 40 });
    recordClear({ eventId: "b01", activityId: "b", at: 10, seconds: 40 });
    recordClear({ eventId: "c01", activityId: "c", at: 20, seconds: 40 });
    const cleared = new Set(["a01", "b01", "c01"]);
    expect(pickTodayGame(games, cleared)?.slug).toBe("b");
  });

  it("열린 게임이 없으면 → null", () => {
    const cleared = new Set<string>();
    expect(pickTodayGame([game("soon", 1, { phase: "ended" })], cleared)).toBeNull();
  });
});
