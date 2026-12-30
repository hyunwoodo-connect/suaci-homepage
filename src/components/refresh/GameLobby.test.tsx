import { act, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { recordClear } from "@/lib/play-record";
import { resetRefresh } from "@/lib/refresh-state";
import ko from "@/messages/ko.json";
import type { EventSummary } from "@/types";

const { refreshApi, auth, token } = vi.hoisted(() => ({
  refreshApi: { locks: vi.fn(), me: vi.fn() },
  auth: { status: "anonymous" as string },
  token: { value: null as string | null },
}));
vi.mock("@/lib/api/refresh", () => ({ refreshApi }));
vi.mock("@/lib/auth/auth-context", () => ({ useAuth: () => auth }));
vi.mock("@/lib/auth/token-store", () => ({ tokenStore: { getAccessToken: () => token.value } }));

import GameLobby from "./GameLobby";

function game(slug: string, order: number, over: Partial<EventSummary> = {}) {
  const event: EventSummary = {
    eventId: `${slug}01`,
    slug,
    activityId: slug,
    phase: "live",
    startAt: 0,
    startDtm: "",
    card: { title: `게임 ${slug}`, summary: "", order },
    play: { points: 10, boxCount: 3, minSeconds: 30, rank: "seconds" },
    ...over,
  };
  return { event };
}
const GAMES = [game("a", 1), game("b", 2), game("c", 3)];

async function mount() {
  await act(async () => {
    render(
      <NextIntlClientProvider locale="ko" messages={ko}>
        <GameLobby games={GAMES} />
      </NextIntlClientProvider>,
    );
  });
}
const todayLink = () => screen.getByText("DAILY QUEST").closest("a");

beforeEach(() => {
  vi.clearAllMocks();
  resetRefresh();
  auth.status = "anonymous";
  token.value = null;
  refreshApi.locks.mockResolvedValue({ items: [] });
  refreshApi.me.mockResolvedValue({
    points: { balance: 0, earnedTotal: 0, spentTotal: 0 },
    owned: [],
    name: "쉬는 사람",
    clearedToday: ["a01"],
  });
});

describe("GameLobby", () => {
  it("깬 게임이 없으면 → 첫 게임이 DAILY QUEST, 나머지는 그림 칸. 언어 접두사 없는 주소로 간다", async () => {
    await mount();
    expect([
      todayLink()?.getAttribute("href"),
      !!screen.getByRole("heading", { name: "CLEAR 0 / 3" }),
      screen.queryByRole("heading", { name: "CLEARED" }),
      !!within(todayLink() as HTMLElement).getByText("GAME START"),
    ]).toEqual(["/refresh/a", true, null, true]);
  });

  it("깬 게임 → DAILY QUEST에서 빠지고 내 기록이 붙은 스티커가 된다", async () => {
    recordClear({ eventId: "a01", activityId: "a", at: 1, seconds: 47.2 });
    await mount();
    const doneRow = screen.getByText("게임 a").closest("a") as HTMLElement;
    expect([
      todayLink()?.getAttribute("href"),
      !!screen.getByRole("heading", { name: "CLEAR 1 / 3" }),
      doneRow.closest("ul")?.getAttribute("aria-label"),
      doneRow.textContent?.includes("BEST 0:47.2"),
    ]).toEqual(["/refresh/b", true, "CLEARED", true]);
  });

  it("다 깼으면 → 깬 지 가장 오래된 게임을 한 판 더 권한다", async () => {
    recordClear({ eventId: "a01", activityId: "a", at: 30, seconds: 40 });
    recordClear({ eventId: "b01", activityId: "b", at: 10, seconds: 40 });
    recordClear({ eventId: "c01", activityId: "c", at: 20, seconds: 40 });
    await mount();
    expect([
      todayLink()?.getAttribute("href"),
      !!within(todayLink() as HTMLElement).getByText("RETRY"),
    ]).toEqual(["/refresh/b", true]);
  });

  it("회원의 깬 게임 → 오늘 보상이 남은 스티커에만 동전이 붙는다", async () => {
    auth.status = "authenticated";
    token.value = "t";
    recordClear({ eventId: "a01", activityId: "a", at: 1, seconds: 47.2 });
    recordClear({ eventId: "b01", activityId: "b", at: 1, seconds: 30 });
    await mount();
    const hasCoin = (title: string) =>
      !!within(screen.getByText(title).closest("a") as HTMLElement).queryByText(
        ko.refresh.gamesNote,
      );
    expect([hasCoin("게임 a"), hasCoin("게임 b")]).toEqual([false, true]);
  });
});
