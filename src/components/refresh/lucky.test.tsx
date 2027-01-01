import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ko from "@/messages/ko.json";
import { ApiClientError } from "@/lib/api/errors";
import { resetRefresh } from "@/lib/refresh-state";
import type { LuckyBoard, MyLucky } from "@/types";

const { refreshApi, auth } = vi.hoisted(() => ({
  refreshApi: {
    luckyBoard: vi.fn(),
    lucky: vi.fn(),
    pull: vi.fn(),
    goChest: vi.fn(),
    openChest: vi.fn(),
  },
  auth: { status: "authenticated" },
}));
vi.mock("@/lib/api/refresh", () => ({ refreshApi }));
vi.mock("@/lib/auth/auth-context", () => ({ useAuth: () => auth }));
vi.mock("@/lib/avatar/bundle", () => ({
  loadAvatarManifest: () => new Promise(() => {}),
  avatarAssetUrl: () => null,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a href="#login">{children}</a>,
}));

import DailyQuest from "./DailyQuest";
import LuckyMachine from "./LuckyMachine";
import { useLucky } from "./useLucky";
import { useLuckyBoard } from "./useLuckyBoard";

const BOARD: LuckyBoard = {
  kstDay: "20261230",
  quest: ["a", "b", "c"].map((id) => ({
    eventId: id,
    slug: `game-${id}`,
    title: `게임 ${id}`,
    rank: "seconds",
  })),
  odds: { points: 60, rare: 28, epic: 10, legend: 2 },
  cost: 100,
  pity: 50,
  goUp: 60,
  goMax: 2,
  stampsFull: 7,
  digsPerDay: 3,
};
const mineWith = (patch: Partial<MyLucky> = {}): MyLucky => ({
  balance: 300,
  tickets: 0,
  untilLegend: 40,
  stamps: 2,
  cleared: ["a"],
  chest: {
    state: "locked",
    kstDay: "20261230",
    tier: "rare",
    floor: "points",
    goes: 0,
    canGo: false,
  },
  digsLeft: 3,
  dug: [],
  ...patch,
});
const READY = {
  state: "ready",
  kstDay: "20261230",
  tier: "rare",
  floor: "points",
  goes: 0,
  canGo: true,
} as const;

/** 화면처럼 내 것 하나를 상자와 뽑기가 나눠 본다 */
function Lucky() {
  const lucky = useLucky();
  const board = useLuckyBoard(BOARD) ?? BOARD;
  return (
    <>
      <DailyQuest board={board} lucky={lucky} games={[]} />
      <LuckyMachine board={board} lucky={lucky} />
    </>
  );
}

async function mount() {
  await act(async () => {
    render(
      <NextIntlClientProvider locale="ko" messages={ko}>
        <Lucky />
      </NextIntlClientProvider>,
    );
  });
}
async function press(name: RegExp) {
  const button = screen.getByRole("button", { name });
  await act(async () => {
    fireEvent.click(button);
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  resetRefresh();
  auth.status = "authenticated";
  refreshApi.lucky.mockResolvedValue(mineWith());
  refreshApi.luckyBoard.mockResolvedValue(BOARD);
});

describe("오늘의 상자와 뽑기", () => {
  it("한 판 깼으면 → 1/3, GAME START 는 아직 안 깬 첫 판으로, 상자 단추는 없다", async () => {
    await mount();
    const start = screen.getByRole("link", { name: "GAME START" });
    expect(screen.getByText("1/3")).toBeInTheDocument();
    expect(start).toHaveAttribute("href", "/refresh/game-b");
    expect(screen.queryByRole("button", { name: "STOP" })).toBeNull();
  });

  it("GO → 그날과 지금까지 부른 수를 보내고, 오른 등급이 보인다", async () => {
    refreshApi.lucky.mockResolvedValue(mineWith({ chest: READY }));
    refreshApi.goChest.mockResolvedValue(
      mineWith({ chest: { ...READY, tier: "epic", floor: "points", goes: 2, canGo: false } }),
    );
    await mount();
    await press(/^GO$/);
    expect(refreshApi.goChest).toHaveBeenCalledWith("20261230", 0);
    expect(screen.queryByRole("button", { name: "GO" })).toBeNull();
    expect(screen.getByRole("button", { name: "STOP" })).toBeEnabled();
  });

  it("뽑기권이 있으면 뽑기권부터, 없으면 포인트로 돌린다", async () => {
    refreshApi.lucky.mockResolvedValue(mineWith({ tickets: 1 }));
    const prize = { tier: "points", kind: "points", points: 20 } as const;
    refreshApi.pull.mockResolvedValue({ prize, mine: mineWith() });
    await mount();
    await press(/DRAW/);
    const ok = await screen.findByRole("button", { name: "OK" });
    fireEvent.click(ok);
    await press(/DRAW/);
    const pays = refreshApi.pull.mock.calls.map(([, pay]) => pay as string);
    expect(pays).toEqual(["ticket", "points"]);
  });

  it("답을 잃은 뽑기 → 같은 키로 다시 부르고, 거절당한 것은 새 키로 부른다", async () => {
    refreshApi.pull.mockRejectedValue(new ApiClientError("SERVER_ERROR", "", 500));
    await mount();
    await press(/DRAW/);
    refreshApi.pull.mockRejectedValue(new ApiClientError("LUCKY_BUSY", "", 409));
    await press(/RETRY/);
    await press(/DRAW/);
    const keys = refreshApi.pull.mock.calls.map(([key]) => key as string);
    expect([keys[0] === keys[1], keys[1] === keys[2]]).toEqual([true, false]);
  });

  it("뽑기권을 낸 답을 잃으면 → 남은 뽑기권이 없어도 같은 키로, 포인트를 내지 않고 다시 받는다", async () => {
    refreshApi.lucky.mockResolvedValueOnce(mineWith({ tickets: 1, balance: 0 }));
    refreshApi.lucky.mockResolvedValue(mineWith({ tickets: 0, balance: 0 }));
    refreshApi.pull.mockRejectedValue(new ApiClientError("SERVER_ERROR", "", 500));
    await mount();
    await press(/DRAW/);
    await press(/RETRY/);
    const [first, second] = refreshApi.pull.mock.calls;
    expect(second).toEqual(first);
    expect(second[1]).toBe("ticket");
  });

  it("상자를 연 답을 잃으면 → 다시 받은 내 것에서 나온 것을 보여 준다", async () => {
    const prize = { tier: "points", kind: "points", points: 40 } as const;
    refreshApi.lucky.mockResolvedValueOnce(mineWith({ chest: READY }));
    refreshApi.lucky.mockResolvedValue(
      mineWith({ chest: { ...READY, state: "open", canGo: false, prize } }),
    );
    refreshApi.openChest.mockRejectedValue(new ApiClientError("SERVER_ERROR", "", 500));
    await mount();
    await press(/STOP/);
    const reveal = await screen.findByRole("dialog");
    expect(await within(reveal).findByText("40P")).toBeInTheDocument();
  });

  it("GO 의 답만 잃으면 → 실패라고 하지 않고 다시 받은 등급을 보여 준다", async () => {
    refreshApi.lucky.mockResolvedValueOnce(mineWith({ chest: READY }));
    refreshApi.lucky.mockResolvedValue(mineWith({ chest: { ...READY, tier: "epic", goes: 1 } }));
    refreshApi.goChest.mockRejectedValue(new ApiClientError("SERVER_ERROR", "", 500));
    await mount();
    await press(/^GO$/);
    expect(screen.getByText("UP!")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("한 번 더 돌리다 실패하면 → 결과 창 안에 까닭이 뜬다", async () => {
    const prize = { tier: "points", kind: "points", points: 20 } as const;
    refreshApi.pull.mockResolvedValueOnce({ prize, mine: mineWith() });
    refreshApi.pull.mockRejectedValue(new ApiClientError("POINTS_INSUFFICIENT", "", 409));
    await mount();
    await press(/DRAW/);
    const reveal = await screen.findByRole("dialog");
    const again = await within(reveal).findByRole("button", { name: /AGAIN/ });
    fireEvent.click(again);
    expect(await within(reveal).findByRole("alert")).toHaveTextContent("포인트가 모자라요.");
  });

  it("더 내려갈 곳이 없는 상자 → 져도 그대로라고 적는다", async () => {
    const chest = { ...READY, tier: "epic", floor: "epic" } as const;
    refreshApi.lucky.mockResolvedValue(mineWith({ chest }));
    await mount();
    expect(screen.getByText(/져도 그대로/)).toBeInTheDocument();
  });

  it("일곱째 상자를 연 날 → 도장이 다 찍혀 보인다", async () => {
    const prize = { tier: "points", kind: "points", points: 40 } as const;
    const chest = { ...READY, state: "open", canGo: false, prize } as const;
    refreshApi.lucky.mockResolvedValue(mineWith({ chest, stamps: 0 }));
    await mount();
    expect(screen.getByRole("list", { name: "도장 7 / 7" })).toBeInTheDocument();
  });

  it("내 것을 받지 못하면 → RETRY 로 다시 받는다", async () => {
    refreshApi.lucky.mockRejectedValueOnce(new ApiClientError("SERVER_ERROR", "", 500));
    await mount();
    await press(/RETRY/);
    expect(screen.getByRole("button", { name: /DRAW/ })).toBeEnabled();
  });

  it("포인트가 모자라면 → 돌릴 수 없다", async () => {
    refreshApi.lucky.mockResolvedValue(mineWith({ balance: 99 }));
    await mount();
    expect(screen.getByRole("button", { name: /DRAW/ })).toBeDisabled();
  });

  it("손님 → 내 것을 묻지 않고 로그인으로 안내한다", async () => {
    auth.status = "anonymous";
    await mount();
    expect(refreshApi.lucky).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "LOGIN" })).toBeInTheDocument();
  });
});
