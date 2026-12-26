import { describe, expect, it } from "vitest";

import { recordClear } from "@/lib/play-record";
import type { EventSummary } from "@/types";

import { pickNextGame } from "./next-game";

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
