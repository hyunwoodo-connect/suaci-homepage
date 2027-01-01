import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { GameHost, GameModule } from "@/activities/game";
import { keptChallenge } from "@/lib/challenge";
import { readClear, recordClear } from "@/lib/play-record";
import { readOwnedItems } from "@/lib/prize-box";
import { resetRefresh } from "@/lib/refresh-state";

// 진짜 라우터처럼 늘 같은 것을 돌려준다(그릴 때마다 새것이면 틀이 게임을 다시 연다)
const router = vi.hoisted(() => ({ push: vi.fn() }));
const { push } = router;
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/avatar/bundle", () => ({
  loadAvatarManifest: () => new Promise(() => {}),
  avatarAssetUrl: () => null,
}));

/** 가짜 게임: 틀이 건넨 것(host)을 붙잡아 두고, 틀이 시킨 것을 센다 */
const fake = vi.hoisted(() => ({
  host: null as GameHost | null,
  running: { playAgain: vi.fn(), keepPlaying: vi.fn(), stop: vi.fn() },
  game: null as GameModule | null,
}));
vi.mock("@/activities/games", () => ({ getGame: () => fake.game }));

/** 서버 대역: 판 열기·깼다 알리기·잠긴 옷 */
const { refreshApi, togetherApi, token } = vi.hoisted(() => ({
  togetherApi: { challenge: vi.fn(), send: vi.fn() },
  refreshApi: {
    locks: vi.fn(),
    me: vi.fn(),
    startPlay: vi.fn(),
    clearPlay: vi.fn(),
    ranking: vi.fn(),
    myRank: vi.fn(),
  },
  token: { value: null as string | null },
}));
vi.mock("@/lib/api/refresh", () => ({ refreshApi }));
vi.mock("@/lib/api/together", () => ({ togetherApi }));
vi.mock("@/lib/auth/token-store", () => ({ tokenStore: { getAccessToken: () => token.value } }));

import GameShell from "./GameShell";

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  resetRefresh();
  token.value = null;
  refreshApi.locks.mockResolvedValue({ items: [{ item: "board", source: "틈", price: 150 }] });
  refreshApi.startPlay.mockResolvedValue("play-1");
  refreshApi.clearPlay.mockResolvedValue({ first: true, reward: REWARD });
  refreshApi.ranking.mockResolvedValue({ ...WEEK, rows: [] });
  refreshApi.myRank.mockResolvedValue(WEEK);
  togetherApi.send.mockResolvedValue("abcde12345");
  togetherApi.challenge.mockResolvedValue(DARE);
  fake.host = null;
  fake.game = {
    id: "dots",
    goal: { picture: "/events/box/box.webp", name: { ko: "점", en: "Dots", ja: "点" }, count: 5 },
    load: async () => ({
      start(_canvas, host) {
        fake.host = host;
        return fake.running;
      },
    }),
  };
});

/** 이번 주 랭킹의 머리(아무도 없는 주) */
const WEEK = { eventId: "teum01", week: "2026W52", kind: "seconds" };

/** 친구가 보낸 도전장 */
const DARE = {
  code: "abcde12345",
  slug: "teum",
  title: "틈",
  name: "라임",
  kind: "seconds",
  value: 43.2,
};

/** 하루 첫 판의 보상: 10포인트 + 박스 셋(옷 하나, 덤 포인트 둘) */
const REWARD = {
  points: 10,
  boxes: [
    { kind: "item", item: "board" },
    { kind: "points", points: 5 },
    { kind: "points", points: 5 },
  ],
};

/** 틀을 띄우고 게임 코드가 올 때까지 기다린다 */
async function mount(eventId = "teum01", challengeCode?: string) {
  const view = render(
    <GameShell
      locale="ko"
      title="틈"
      eventId={eventId}
      slug="teum"
      activityId="dots"
      previewToken="pv"
      challengeCode={challengeCode}
      points={10}
      boxes={3}
    />,
  );
  await act(async () => {});
  return view;
}

/** 시작을 누르고, 깼다 → 연출 끝까지 */
async function playThrough(seconds: number) {
  act(() => fake.host?.onProgress(1));
  fireEvent.click(screen.getByRole("button", { name: "GAME START" }));
  act(() => fake.host?.onRound());
  act(() => fake.host?.onClear({ seconds }));
  await act(async () => fake.host?.onFinished());
}

describe("GameShell", () => {
  it("게임을 받는 동안 → 진행 막대, 다 받으면 → 시작 단추, 누르면 시작 화면이 걷힌다", async () => {
    await mount();
    expect(screen.getByRole("progressbar")).toBeTruthy();
    act(() => fake.host?.onProgress(1));
    fireEvent.click(screen.getByRole("button", { name: "GAME START" }));
    expect(screen.queryByRole("heading", { name: "틈" })).toBeNull();
  });

  it("게임의 시계가 돌 때 → 서버에 판을 연다(시작 단추가 아니다 — 손님이면 손님으로, 미리보기 토큰과 함께)", async () => {
    await mount();
    act(() => fake.host?.onProgress(1));
    fireEvent.click(screen.getByRole("button", { name: "GAME START" }));
    expect(refreshApi.startPlay).not.toHaveBeenCalled();
    act(() => fake.host?.onRound());
    expect(refreshApi.startPlay).toHaveBeenCalledWith(
      { slug: "teum", previewToken: "pv", game: "dots" },
      false,
    );
  });

  it("깼다 → 서버에 알리고 이 기기에 기록, 연출이 끝나면 → 서버가 뽑은 박스를 얹고 받은 옷이 풀린다", async () => {
    await mount();
    const lockedBefore = [...(fake.host?.locks() ?? [])];
    await playThrough(42);
    expect(refreshApi.clearPlay).toHaveBeenCalledWith("play-1", 42, false, undefined, undefined);
    expect(readClear("teum01")?.bestSeconds).toBe(42);
    expect(screen.getAllByRole("button", { name: /랜덤박스 \d 열기/ })).toHaveLength(3);
    expect([lockedBefore, [...readOwnedItems()], [...(fake.host?.locks() ?? [])]]).toEqual([
      [["board", "틈"]],
      ["board"],
      [],
    ]);
  });

  it("연출이 서버 답보다 먼저 끝나면 → 답이 온 뒤에 박스를 얹는다", async () => {
    let answer!: (value: unknown) => void;
    refreshApi.clearPlay.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await mount();
    await playThrough(42);
    const before = screen.queryByRole("dialog");
    await act(async () => answer({ first: true, reward: REWARD }));
    expect([before, !!screen.getByRole("dialog")]).toEqual([null, true]);
  });

  it("오늘 이미 받은 판 → 박스 없이 그 까닭과 다시 하기, 다시 하면 판을 새로 연다", async () => {
    refreshApi.clearPlay.mockResolvedValue({ first: false });
    await mount();
    await playThrough(7);
    expect(screen.getByText("오늘 보상은 받았어요").getAttribute("role")).toBe("status");
    fireEvent.click(screen.getByRole("button", { name: "RETRY" }));
    expect(fake.running.playAgain).toHaveBeenCalledTimes(1);
    act(() => fake.host?.onRound());
    expect(refreshApi.startPlay).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("서버에 닿지 못해도 → 게임은 끝까지 가고 남기지 못했다고 알린다", async () => {
    refreshApi.startPlay.mockRejectedValue(new Error("offline"));
    await mount();
    await playThrough(7);
    // 두 번 더 보내 본 뒤에 알린다
    await screen.findByText("연결이 끊겨 기록을 저장하지 못했어요", undefined, { timeout: 6000 });
    expect(readOwnedItems().size).toBe(0);
  }, 10_000);

  it("로그인해 있으면 → 회원의 판으로 연다", async () => {
    token.value = "t";
    refreshApi.me.mockResolvedValue({
      points: { balance: 0 },
      owned: [],
      name: "n",
      clearedToday: [],
    });
    await mount();
    await playThrough(30);
    expect(refreshApi.startPlay.mock.calls[0][1]).toBe(true);
    expect(refreshApi.clearPlay.mock.calls[0][2]).toBe(true);
  });

  it("시작 화면 → 이 기기의 내 최고와 이번 주 1위를 건다(손님은 내 순위를 묻지 않는다)", async () => {
    const at = Date.parse("2026-12-28T03:00:00Z");
    recordClear({ eventId: "teum01", activityId: "dots", at, seconds: 42 });
    const first = { rank: 1, name: "일등", value: 20, achievedAt: 1 };
    refreshApi.ranking.mockResolvedValue({ ...WEEK, rows: [first] });
    await mount();
    expect(screen.getByText("MY BEST 42.0초")).toBeTruthy();
    expect([!!screen.getByText("일등"), !!screen.getByText("20.0초")]).toEqual([true, true]);
    expect(refreshApi.ranking).toHaveBeenCalledWith({ slug: "teum", previewToken: "pv" });
    expect(refreshApi.myRank).not.toHaveBeenCalled();
  });

  it("회원이 깨서 등수가 올랐다 → 끝 화면에 WEEKLY RANKING와 넘은 사람", async () => {
    token.value = "t";
    const above = { rank: 4, name: "쉬는중", value: 28.5 };
    const below = { rank: 6, name: "라임23", value: 31 };
    refreshApi.myRank
      .mockResolvedValueOnce({ ...WEEK, value: 32, rank: 6, above: { ...below, rank: 5 } })
      .mockResolvedValueOnce({ ...WEEK, value: 30, rank: 5, above, below });
    refreshApi.clearPlay.mockResolvedValue({ first: false });
    await mount();
    expect(screen.getByText("TARGET · 라임23 31.0초")).toBeTruthy();
    await playThrough(30);
    await act(async () => {});
    const rows = screen.getAllByRole("listitem").map((row) => row.textContent);
    expect(rows).toEqual(["#4쉬는중28.5초", "#5YOU30.0초", "#6라임2331.0초"]);
    expect(screen.getByText("라임23 추월!")).toBeTruthy();
  });

  it("도전장 링크로 온 손님 → 시작 화면에 친구의 기록, 깨면 가입 뒤에 쓸 코드를 적어 둔다", async () => {
    await mount("teum01", "abcde12345");
    expect([!!screen.getByText("VS 라임"), !!screen.getByText("43.2초")]).toEqual([true, true]);
    await playThrough(30);
    expect(keptChallenge()).toBe("abcde12345");
  });

  it("다른 게임의 도전장 → 없는 것으로 친다", async () => {
    togetherApi.challenge.mockResolvedValue({ ...DARE, slug: "walkies" });
    await mount("teum01", "abcde12345");
    await playThrough(30);
    expect([screen.queryByText("VS 라임"), keptChallenge()]).toEqual([null, undefined]);
  });

  it("서버가 기록을 받지 않은 판 → 내 순위를 다시 묻지 않는다", async () => {
    token.value = "t";
    refreshApi.startPlay.mockRejectedValue(new Error("offline"));
    await mount();
    await playThrough(30);
    await act(async () => {});
    expect(refreshApi.myRank).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("region", { name: "WEEKLY RANKING" })).toBeNull();
  });

  it("점수를 알리는 게임 → 서버에 점수를 싣고, 이 기기의 최고 점수와 견준다", async () => {
    refreshApi.clearPlay.mockResolvedValue({ first: false });
    await mount();
    act(() => fake.host?.onProgress(1));
    fireEvent.click(screen.getByRole("button", { name: "GAME START" }));
    act(() => fake.host?.onRound());
    act(() => fake.host?.onClear({ seconds: 60, score: 70 }));
    const firstBest = fake.host?.bestScore();
    act(() => fake.host?.onRound());
    act(() => fake.host?.onClear({ seconds: 55, score: 85 }));
    await act(async () => fake.host?.onFinished());
    expect(refreshApi.clearPlay).toHaveBeenLastCalledWith("play-1", 55, false, 85, undefined);
    expect([firstBest, fake.host?.bestScore()]).toEqual([70, 85]);
    expect(screen.getByText("85점")).toBeTruthy();
    expect(screen.getByText("+15점")).toBeTruthy();
  });

  it("게임이 나가겠다고 하면 → refresh 로", async () => {
    await mount();
    act(() => fake.host?.onLeave());
    expect(push).toHaveBeenCalledWith("/refresh");
  });

  it("게임 코드를 받지 못하면 → 불러오지 못했다고 알린다", async () => {
    fake.game = { ...fake.game!, load: () => Promise.reject(new Error("offline")) };
    await mount();
    expect(screen.getByRole("alert").textContent).toBe("로딩 실패. 새로고침해 주세요.");
  });

  it("게임이 받다가 실패했다고 하면 → 불러오지 못했다고 알린다", async () => {
    await mount();
    act(() => fake.host?.onFail());
    expect(screen.getByRole("alert").textContent).toBe("로딩 실패. 새로고침해 주세요.");
  });

  it("화면을 떠나면 → 게임을 멈춘다", async () => {
    const view = await mount();
    view.unmount();
    expect(fake.running.stop).toHaveBeenCalledTimes(1);
  });
});
