import { act, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ko from "@/messages/ko.json";
import { keepPrizes } from "@/lib/prize-box";
import { resetRefresh } from "@/lib/refresh-state";

// 방(3D)은 대역: 화면이 넘긴 알림 함수를 잡아 두고, 화면이 부르는 것만 센다
const { room, openAvatarRoom, fetchManifest, refreshApi, token } = vi.hoisted(() => {
  const room = {
    dress: vi.fn(),
    finish: vi.fn(),
    refit: vi.fn(),
    stop: vi.fn(),
    chooseBody: vi.fn(),
    settleBody: vi.fn(),
    photo: vi.fn(),
  };
  const refreshApi = { locks: vi.fn(), me: vi.fn(), saveLook: vi.fn() };
  const token = { value: null as string | null };
  return { room, openAvatarRoom: vi.fn(), fetchManifest: vi.fn(), refreshApi, token };
});
vi.mock("@/lib/api/refresh", () => ({ refreshApi }));
vi.mock("@/lib/auth/token-store", () => ({ tokenStore: { getAccessToken: () => token.value } }));
vi.mock("@/lib/refresh-world/world", () => ({
  myIsland: vi.fn(),
}));
vi.mock("@/lib/avatar/room", () => ({ openAvatarRoom }));
vi.mock("@/lib/auth/auth-context", () => ({
  useAuth: () => ({ status: token.value ? "authenticated" : "anonymous", user: null }),
}));
vi.mock("@/lib/avatar/bundle", () => ({
  loadAvatarManifest: fetchManifest,
  avatarAssetUrl: () => null,
}));
vi.mock("./ShareIsle", () => ({ default: () => null }));

import { fakeToken } from "@/test/token";

import AvatarStage from "./AvatarStage";

/** 방이 화면에 알리는 것(openAvatarRoom 의 마지막 인자) */
interface Handlers {
  onReady(): void;
  onToggle(isOpen: boolean): void;
  onTurn(): void;
  onNewcomer(isNew: boolean, body: "a" | "b"): void;
  onFail(): void;
}

async function renderStage() {
  let utils!: ReturnType<typeof render>;
  await act(async () => {
    utils = render(
      <NextIntlClientProvider locale="ko" messages={ko}>
        <AvatarStage />
      </NextIntlClientProvider>,
    );
  });
  return utils;
}

function handlers(): Handlers {
  return openAvatarRoom.mock.calls[0][3] as Handlers;
}

const dressButton = () => screen.getByRole("button", { name: /꾸미기/ });

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  resetRefresh();
  token.value = null;
  refreshApi.locks.mockResolvedValue({ items: [{ item: "board", source: "틈", price: 150 }] });
  refreshApi.saveLook.mockResolvedValue(undefined);
  fetchManifest.mockResolvedValue({ version: "v9", assets: {} });
  openAvatarRoom.mockReturnValue(room);
});

describe("AvatarStage", () => {
  it("받는 동안 → 불러오는 중을 알리고 꾸미기는 누를 수 없다", async () => {
    await renderStage();
    expect(screen.getByRole("status", { name: "아바타를 불러오는 중" })).toBeTruthy();
    expect(dressButton()).toHaveProperty("disabled", true);
  });

  it("아바타가 서면 → 꾸미기를 누를 수 있고, 누르면 방에 옷장을 열라고 한다", async () => {
    await renderStage();
    act(() => handlers().onReady());
    expect(screen.queryByRole("status")).toBeNull();
    fireEvent.click(dressButton());
    expect(room.dress).toHaveBeenCalledTimes(1);
  });

  it("처음 온 사람 → 몸부터 고르고, 정하면 꾸미기 단추가 나온다", async () => {
    await renderStage();
    act(() => handlers().onReady());
    act(() => handlers().onNewcomer(true, "a"));
    expect(screen.queryByRole("button", { name: /꾸미기/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "몸 B" }));
    expect(room.chooseBody).toHaveBeenCalledWith("b");
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(room.settleBody).toHaveBeenCalledTimes(1);
    expect(dressButton()).toBeTruthy();
  });

  it("옷장이 열리면 → 같은 틀이 화면을 덮는 대화상자가 되고 뒤 페이지는 구르지 않는다", async () => {
    await renderStage();
    act(() => handlers().onReady());
    act(() => handlers().onToggle(true));
    expect(screen.getByRole("dialog", { name: "아바타 꾸미기" })).toBeTruthy();
    expect(document.body.style.overflow).toBe("hidden");
  });

  it("옷장이 닫히면 → 대화상자가 아니고 뒤 페이지가 다시 구른다", async () => {
    await renderStage();
    act(() => handlers().onReady());
    act(() => handlers().onToggle(true));
    act(() => handlers().onToggle(false));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });

  it("꾸미는 중에 Esc → 방에 옷장을 닫으라고 한다", async () => {
    await renderStage();
    act(() => handlers().onReady());
    act(() => handlers().onToggle(true));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(room.finish).toHaveBeenCalledTimes(1);
  });

  it("꾸미는 중이 아닐 때 Esc → 아무 일도 없다", async () => {
    await renderStage();
    act(() => handlers().onReady());
    fireEvent.keyDown(document, { key: "Escape" });
    expect(room.finish).not.toHaveBeenCalled();
  });

  it("몸을 받지 못하면 → 못 불러왔다고 알리고 꾸미기는 누를 수 없다", async () => {
    await renderStage();
    act(() => handlers().onFail());
    expect(screen.getByRole("alert").textContent).toContain("아바타를 불러오지 못했어요.");
    expect(screen.getByRole("button", { name: "RETRY" })).toBeTruthy();
    expect(dressButton()).toHaveProperty("disabled", true);
  });

  it("목록을 받지 못하면 → 방을 열지 않고 못 불러왔다고 알린다", async () => {
    fetchManifest.mockRejectedValue(new Error("끊김"));
    await renderStage();
    expect(openAvatarRoom).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toBeTruthy();
  });

  it("방을 열 때 → 이 화면의 언어를 넘긴다(옷장 글자가 그 언어로 나온다)", async () => {
    await renderStage();
    expect(openAvatarRoom.mock.calls[0][2].locale).toBe("ko");
  });

  it("서버가 잠근 옷 → 잠긴 것으로 넘기고, 받으면 풀린다(방을 다시 열지 않아도)", async () => {
    await renderStage();
    const locks = openAvatarRoom.mock.calls[0][2].locks as () => Map<string, string>;
    const before = [...locks()];
    keepPrizes([{ kind: "item", item: "board" }]);
    expect([before, [...locks()]]).toEqual([[["board", "틈"]], []]);
  });

  it("돌려 볼 수 있다는 안내 → 아바타가 서면 보이고, 한 번 돌리면 물러난다", async () => {
    await renderStage();
    const tip = screen.getByTestId("swipe-tip");
    const whileLoading = tip.className.includes("opacity-0");
    act(() => handlers().onReady());
    const whenReady = tip.className.includes("opacity-100");
    act(() => handlers().onTurn());
    expect([whileLoading, whenReady, tip.className.includes("opacity-0")]).toEqual([
      true,
      true,
      true,
    ]);
  });

  it("옷장을 닫으면 → 로그인했을 때만 지금 차림을 계정에 남긴다", async () => {
    const look = {
      top: "daisy",
      bot: "",
      shoe: "",
      hair: "",
      face: "",
      ear: "",
      hand: "",
      board: "",
    };
    localStorage.setItem("suaci.avatar", JSON.stringify({ v: 1, look, dressed: true, owner: "m" }));
    await renderStage();
    await act(async () => handlers().onToggle(false));
    const asGuest = refreshApi.saveLook.mock.calls.length;
    token.value = fakeToken("m");
    await act(async () => handlers().onToggle(false));
    expect([asGuest, refreshApi.saveLook.mock.calls[0][0].top]).toEqual([0, "daisy"]);
  });

  it("잠긴 옷을 받지 못해도 → 방은 열린다", async () => {
    refreshApi.locks.mockRejectedValue(new Error("offline"));
    await renderStage();
    expect(openAvatarRoom).toHaveBeenCalledTimes(1);
  });

  it("화면을 떠나면 → 방을 치운다", async () => {
    const { unmount } = await renderStage();
    unmount();
    expect(room.stop).toHaveBeenCalledTimes(1);
  });
});
