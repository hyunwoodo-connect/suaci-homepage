import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { GameHost, GameModule } from "@/activities/game";
import { readClear } from "@/lib/play-record";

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

import GameShell from "./GameShell";

beforeEach(() => {
  vi.clearAllMocks();
  fake.host = null;
  fake.game = {
    id: "dots",
    goal: { picture: "/events/box/box.webp", name: "점", count: 5 },
    load: async () => ({
      start(_canvas, host) {
        fake.host = host;
        return fake.running;
      },
    }),
  };
});

/** 틀을 띄우고 게임 코드가 올 때까지 기다린다 */
async function mount(eventId = "teum01") {
  const view = render(<GameShell title="틈" eventId={eventId} activityId="dots" />);
  await act(async () => {});
  return view;
}

describe("GameShell", () => {
  it("게임을 받는 동안 → 진행 막대, 다 받으면 → 시작 단추, 누르면 시작 화면이 걷힌다", async () => {
    await mount();
    expect(screen.getByRole("progressbar")).toBeTruthy();
    act(() => fake.host?.onProgress(1));
    fireEvent.click(screen.getByRole("button", { name: "시작" }));
    expect(screen.queryByRole("heading", { name: "틈" })).toBeNull();
  });

  it("깼다 → 이 기기에 기록하고, 연출이 끝났다고 하면 → 뽑아 둔 박스를 얹는다", async () => {
    await mount();
    act(() => fake.host?.onClear({ seconds: 42 }));
    expect(readClear("teum01")?.bestSeconds).toBe(42);
    expect(screen.queryByRole("dialog")).toBeNull();
    act(() => fake.host?.onFinished());
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /랜덤박스 \d 열기/ })).toHaveLength(3);
  });

  it("박스가 없는 놀거리를 깨면 → 기록만 남고 끝 화면(다시 하기·나가기)이 뜬다", async () => {
    await mount("no-boxes");
    act(() => fake.host?.onClear({ seconds: 7 }));
    act(() => fake.host?.onFinished());
    expect(readClear("no-boxes")?.bestSeconds).toBe(7);
    fireEvent.click(screen.getByRole("button", { name: "다시 하기" }));
    expect(fake.running.playAgain).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("게임이 나가겠다고 하면 → refresh 로", async () => {
    await mount();
    act(() => fake.host?.onLeave());
    expect(push).toHaveBeenCalledWith("/refresh");
  });

  it("게임 코드를 받지 못하면 → 불러오지 못했다고 알린다", async () => {
    fake.game = { ...fake.game!, load: () => Promise.reject(new Error("offline")) };
    await mount();
    expect(screen.getByRole("alert").textContent).toBe("불러오지 못했어요");
  });

  it("게임이 받다가 실패했다고 하면 → 불러오지 못했다고 알린다", async () => {
    await mount();
    act(() => fake.host?.onFail());
    expect(screen.getByRole("alert").textContent).toBe("불러오지 못했어요");
  });

  it("화면을 떠나면 → 게임을 멈춘다", async () => {
    const view = await mount();
    view.unmount();
    expect(fake.running.stop).toHaveBeenCalledTimes(1);
  });
});
