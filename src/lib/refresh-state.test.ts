import { beforeEach, describe, expect, it, vi } from "vitest";

const { refreshApi, token } = vi.hoisted(() => ({
  refreshApi: { locks: vi.fn(), me: vi.fn() },
  token: { value: null as string | null },
}));
vi.mock("@/lib/api/refresh", () => ({ refreshApi }));
vi.mock("@/lib/auth/token-store", () => ({ tokenStore: { getAccessToken: () => token.value } }));

import { DEFAULT_LOOK } from "./avatar/outfit";
import { LocalAvatarStore } from "./avatar/record";
import { keepItems, readOwnedItems } from "./prize-box";
import {
  addOwned,
  currentLocks,
  loadRefresh,
  loadRefreshSoon,
  reloadRefresh,
  patchBalance,
  patchMe,
  refreshSnapshot,
  resetRefresh,
  subscribeRefresh,
  touchRefresh,
} from "./refresh-state";

const LOCKED = [
  { item: "board", source: "틈", price: 150 },
  { item: "bouquet", source: "틈" },
];
const ME = {
  points: { balance: 120, earnedTotal: 120, spentTotal: 0 },
  owned: ["bouquet"],
  name: "쉬는 사람 0412",
  clearedToday: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  resetRefresh();
  token.value = null;
  refreshApi.locks.mockResolvedValue(LOCKED);
  refreshApi.me.mockResolvedValue(ME);
});

describe("loadRefresh", () => {
  it("손님 → 잠긴 옷만 받는다(내 것은 묻지 않는다)", async () => {
    await loadRefresh();
    expect(refreshApi.me).not.toHaveBeenCalled();
    expect(refreshSnapshot()).toEqual({
      isLoaded: true,
      locked: LOCKED,
      me: null,
      isMeLoading: false,
    });
  });

  it("회원 → 내 것도 받는다. 계정의 옷은 이 기기에 적지 않는다(다음 사람에게 풀려 보이지 않게)", async () => {
    token.value = "t";
    await loadRefresh();
    expect([refreshSnapshot().me?.points.balance, [...readOwnedItems()]]).toEqual([120, []]);
  });

  const ACCOUNT = { ...DEFAULT_LOOK, hand: "bag" };
  const SYNCED = { v: 1, look: ACCOUNT, dressed: true, synced: true };

  it.each([
    ["빈 기기", { v: 1, look: null, dressed: false }],
    ["처음 와서 아무 차림이나 입혀진 기기", { v: 1, look: DEFAULT_LOOK, dressed: false }],
    ["앞사람의 계정 차림이 남은 기기", { v: 1, look: DEFAULT_LOOK, dressed: true, synced: true }],
  ] as const)("%s에서 로그인 → 계정의 차림을 내려받는다", async (_, before) => {
    token.value = "t";
    await new LocalAvatarStore().save(before);
    refreshApi.me.mockResolvedValue({ ...ME, look: ACCOUNT });
    await loadRefresh();
    expect(await new LocalAvatarStore().load()).toEqual(SYNCED);
  });

  it("직접 꾸미고 아직 올리지 않은 기기 → 계정의 차림으로 덮지 않는다", async () => {
    token.value = "t";
    const mine = { v: 1, look: DEFAULT_LOOK, dressed: true } as const;
    await new LocalAvatarStore().save(mine);
    refreshApi.me.mockResolvedValue({ ...ME, look: ACCOUNT });
    await loadRefresh();
    expect(await new LocalAvatarStore().load()).toEqual(mine);
  });

  it("앞사람의 계정 차림이 남은 기기 + 차림이 없는 계정 → 비운다", async () => {
    token.value = "t";
    await new LocalAvatarStore().save({ v: 1, look: ACCOUNT, dressed: true, synced: true });
    await loadRefresh();
    const { look, dressed } = await new LocalAvatarStore().load();
    expect([look, dressed]).toEqual([null, false]);
  });

  it("받는 동안 → 내 것을 받는 중이라고 알린다", async () => {
    token.value = "t";
    const job = loadRefresh();
    const during = refreshSnapshot().isMeLoading;
    await job;
    expect([during, refreshSnapshot().isMeLoading]).toEqual([true, false]);
  });

  it("다른 사람이 로그인 → 새 답이 오기 전에 앞사람의 것을 치운다", async () => {
    token.value = "a";
    await loadRefresh();
    token.value = "b";
    const job = loadRefresh();
    const during = refreshSnapshot().me;
    await job;
    expect([during, refreshSnapshot().me?.points.balance]).toEqual([null, 120]);
  });

  it("받는 도중에 사람이 바뀌면 → 옛 답은 버리고 한 번 더 받는다", async () => {
    const first = loadRefresh();
    token.value = "t";
    await Promise.all([first, loadRefresh()]);
    expect([refreshApi.locks.mock.calls.length, refreshSnapshot().me?.points.balance]).toEqual([
      2, 120,
    ]);
  });

  it("reloadRefresh → 받는 중이던 것이 끝난 뒤에 새로 받는다", async () => {
    token.value = "t";
    const first = loadRefresh();
    refreshApi.me.mockResolvedValue({ ...ME, points: { ...ME.points, balance: 145 } });
    await Promise.all([first, reloadRefresh()]);
    expect([refreshApi.me.mock.calls.length, refreshSnapshot().me?.points.balance]).toEqual([
      2, 145,
    ]);
  });

  it("loadRefreshSoon → 서버가 오래 걸리면 기다리지 않고 놓아준다", async () => {
    vi.useFakeTimers();
    refreshApi.locks.mockReturnValue(new Promise(() => {}));
    const job = loadRefreshSoon();
    await vi.advanceTimersByTimeAsync(3000);
    await job;
    vi.useRealTimers();
    expect(refreshSnapshot().isLoaded).toBe(false);
  });

  it("같이 부르면 → 한 번만 간다", async () => {
    await Promise.all([loadRefresh(), loadRefresh()]);
    expect(refreshApi.locks).toHaveBeenCalledTimes(1);
  });

  it("받지 못하면 → 던지지 않고, 잠긴 옷은 이 기기에 적어 둔 지난 목록으로 둔다", async () => {
    await loadRefresh();
    resetRefresh();
    refreshApi.locks.mockRejectedValue(new Error("offline"));
    const beforeLoad = [...currentLocks().keys()];
    await loadRefresh();
    expect([beforeLoad, refreshSnapshot().locked]).toEqual([["board", "bouquet"], LOCKED]);
  });

  it("내 것만 받지 못하면 → 손님처럼 둔다", async () => {
    token.value = "t";
    refreshApi.me.mockRejectedValue(new Error("401"));
    await loadRefresh();
    expect(refreshSnapshot()).toMatchObject({ isLoaded: true, me: null });
  });
});

describe("currentLocks", () => {
  it("잠긴 옷에서 이 기기와 계정이 가진 것을 뺀다", async () => {
    token.value = "t";
    await loadRefresh();
    const withAccount = [...currentLocks()];
    keepItems(["board"]);
    expect([withAccount, [...currentLocks()]]).toEqual([[["board", "틈"]], []]);
  });

  it("적어 둔 목록이 깨졌으면 → 잠긴 것이 없다", () => {
    localStorage.setItem("suaci.locks", "{");
    expect(currentLocks().size).toBe(0);
  });
});

describe("patchMe·patchBalance·touchRefresh", () => {
  it("내 것을 고쳐 적고 구독자에게 알린다. 손님이면 아무 일도 없다", async () => {
    const listener = vi.fn();
    const off = subscribeRefresh(listener);
    patchBalance(5);
    const asGuest = listener.mock.calls.length;
    token.value = "t";
    await loadRefresh();
    patchBalance(135);
    patchMe({ nickname: "라임" });
    addOwned(["board"]);
    touchRefresh();
    off();
    touchRefresh();
    const { me } = refreshSnapshot();
    // 알림: 받기 시작·받음·포인트·이름·옷·touch
    expect([
      asGuest,
      me?.points.balance,
      me?.nickname,
      me?.owned,
      listener.mock.calls.length,
    ]).toEqual([0, 135, "라임", ["bouquet", "board"], 6]);
  });
});
