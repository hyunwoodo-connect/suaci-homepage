import { act, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { resetRefresh } from "@/lib/refresh-state";
import ko from "@/messages/ko.json";
import type { LuckyBoard } from "@/types";

const { refreshApi, togetherApi, auth, stageMounts } = vi.hoisted(() => ({
  refreshApi: { locks: vi.fn(), lucky: vi.fn(), luckyBoard: vi.fn(), pull: vi.fn() },
  togetherApi: { today: vi.fn(), myToday: vi.fn() },
  auth: { status: "anonymous" },
  stageMounts: vi.fn(),
}));
vi.mock("@/lib/api/refresh", () => ({ refreshApi }));
vi.mock("@/lib/api/together", () => ({ togetherApi }));
vi.mock("@/lib/auth/auth-context", () => ({ useAuth: () => auth }));
vi.mock("@/lib/avatar/bundle", () => ({
  loadAvatarManifest: () => new Promise(() => {}),
  avatarAssetUrl: () => null,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a href="#login">{children}</a>,
}));
// 섬(3D)은 대역: 몇 번 새로 섰는지만 센다
vi.mock("@/components/avatar/AvatarStage", async () => {
  const { useEffect } = await import("react");
  return {
    default: function Stage() {
      useEffect(() => stageMounts(), []);
      return null;
    },
  };
});
// Next 처럼 pushState 로 바뀐 주소를 따라간다
vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react");
  const listen = (onChange: () => void) => {
    window.addEventListener("popstate", onChange);
    window.addEventListener("test:push", onChange);
    return () => {
      window.removeEventListener("popstate", onChange);
      window.removeEventListener("test:push", onChange);
    };
  };
  return {
    useSearchParams: () =>
      new URLSearchParams(useSyncExternalStore(listen, () => window.location.search)),
  };
});

import RefreshScreen from "./RefreshScreen";

const BOARD: LuckyBoard = {
  kstDay: "20270101",
  quest: [{ eventId: "claw01", slug: "claw", title: "인형 뽑기", rank: "seconds" }],
  odds: { points: 60, rare: 28, epic: 10, legend: 2 },
  cost: 100,
  pity: 50,
  goUp: 60,
  goMax: 2,
  stampsFull: 7,
  digsPerDay: 3,
};
const TODAY = {
  kstDay: "20270101",
  endsAt: Date.now() + 60 * 60 * 1000,
  game: { eventId: "claw01", slug: "claw", title: "인형 뽑기", rank: "seconds" as const },
  rows: [{ rank: 1, name: "일등", value: 41.3, achievedAt: 1 }],
};

async function mount(search = "") {
  window.history.replaceState(null, "", `/refresh${search}`);
  await act(async () => {
    render(
      <NextIntlClientProvider locale="ko" messages={ko}>
        <RefreshScreen games={[]} gameNames={{}} board={BOARD} today={TODAY} />
      </NextIntlClientProvider>,
    );
  });
}
const selected = () => screen.getByRole("tab", { selected: true }).textContent;
async function press(name: RegExp, role = "tab") {
  const button = screen.getByRole(role, { name });
  await act(async () => {
    fireEvent.click(button);
    window.dispatchEvent(new Event("test:push"));
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  resetRefresh();
  auth.status = "anonymous";
  refreshApi.locks.mockResolvedValue({ items: [] });
  refreshApi.luckyBoard.mockResolvedValue(BOARD);
  togetherApi.today.mockResolvedValue(TODAY);
});

describe("RefreshScreen", () => {
  it("탭이 없거나 모르는 주소 → PLAY", async () => {
    await mount("?tab=nowhere");
    expect([selected(), !!screen.getByText("일등")]).toEqual(["PLAY", true]);
  });

  it("주소에 적힌 탭으로 선다", async () => {
    await mount("?tab=shop");
    expect([selected(), !!screen.getByRole("heading", { name: "LUCKY CAPSULE" })]).toEqual([
      "SHOP",
      true,
    ]);
  });

  it("탭을 누르면 → 그 탭만 그리고 주소에 남긴다. 다른 쿼리는 그대로, 섬은 다시 세우지 않는다", async () => {
    await mount("?utm_source=x");
    await press(/QUEST/);
    const atQuest = [selected(), window.location.search];
    const hasCapsule = screen.queryByRole("heading", { name: "LUCKY CAPSULE" });
    await press(/PLAY/);
    expect([atQuest, hasCapsule, window.location.search]).toEqual([
      ["QUEST", "?utm_source=x&tab=quest"],
      null,
      "?utm_source=x",
    ]);
    expect(stageMounts).toHaveBeenCalledTimes(1);
  });

  it("PLAY 의 오늘의 한 판 띠 → MATCH 탭", async () => {
    await mount();
    await press(/TODAY'S MATCH/, "button");
    expect([selected(), window.location.search]).toEqual(["MATCH", "?tab=match"]);
  });

  it("캡슐을 돌리는 중에는 탭을 떠나지 않는다 — 나온 것을 놓치지 않게", async () => {
    auth.status = "authenticated";
    const chest = { state: "locked", kstDay: "20270101", tier: "rare", floor: "points", goes: 0 };
    refreshApi.lucky.mockResolvedValue({
      balance: 300,
      tickets: 1,
      untilLegend: 9,
      stamps: 0,
      cleared: [],
      chest,
    });
    refreshApi.pull.mockReturnValue(new Promise(() => {}));
    await mount("?tab=shop");
    await press(/DRAW/, "button");
    await press(/PLAY/);
    expect(selected()).toBe("SHOP");
  });
});
