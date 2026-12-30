import { beforeEach, describe, expect, it, vi } from "vitest";

const { refreshApi, token } = vi.hoisted(() => ({
  refreshApi: { locks: vi.fn(), me: vi.fn(), saveLook: vi.fn() },
  token: { value: null as string | null },
}));
vi.mock("@/lib/api/refresh", () => ({ refreshApi }));
vi.mock("@/lib/auth/token-store", () => ({ tokenStore: { getAccessToken: () => token.value } }));

import { fakeToken } from "@/test/token";

import { DEFAULT_LOOK } from "./avatar/outfit";
import { AVATAR_KEY, emptyAvatarRecord } from "./avatar/record";
import { RESET_KEY } from "./device-reset";
import { readClear, recordClear } from "./play-record";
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
  refreshApi.locks.mockResolvedValue({ items: LOCKED });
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

  it("로그인 → 화면에 알리기 전에 이 기기의 아바타가 계정의 차림이 된다", async () => {
    const look = { ...DEFAULT_LOOK, hand: "bag" };
    token.value = fakeToken("m");
    refreshApi.me.mockResolvedValue({ ...ME, look });
    const seen: unknown[] = [];
    const stop = subscribeRefresh(() => {
      if (refreshSnapshot().me) seen.push(localStorage.getItem("suaci.avatar"));
    });
    await loadRefresh();
    stop();
    expect(JSON.parse(String(seen[0]))).toMatchObject({ look, owner: "m" });
  });

  it("받는 사이에 토큰만 새로 바뀌었으면(같은 사람) → 그 답을 쓴다", async () => {
    token.value = fakeToken("m", 1);
    refreshApi.me.mockImplementation(async () => {
      token.value = fakeToken("m", 2);
      return ME;
    });
    await loadRefresh();
    expect(refreshSnapshot().me).toEqual(ME);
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

describe("서버가 모두 초기화했으면", () => {
  const wear = () => {
    const record = { ...emptyAvatarRecord(), look: DEFAULT_LOOK, dressed: true };
    localStorage.setItem(AVATAR_KEY, JSON.stringify(record));
    recordClear({ eventId: "teum01", activityId: "teum", at: 1 });
    keepItems(["board"]);
  };

  it("이 기기의 차림·깬 기록·받은 옷을 비우고, 옛 차림을 계정에 올리지 않는다", async () => {
    wear();
    token.value = fakeToken("u1");
    refreshApi.locks.mockResolvedValue({ items: LOCKED, resetAt: 100 });
    await loadRefresh();
    expect([readClear("teum01"), [...readOwnedItems()]]).toEqual([null, []]);
    expect(refreshApi.saveLook).not.toHaveBeenCalled();
  });

  it("이미 따른 초기화면 → 그 뒤에 쌓은 기록은 그대로 둔다", async () => {
    localStorage.setItem(RESET_KEY, "100");
    wear();
    refreshApi.locks.mockResolvedValue({ items: LOCKED, resetAt: 100 });
    await loadRefresh();
    expect([readClear("teum01")?.count, [...readOwnedItems()]]).toEqual([1, ["board"]]);
  });
});
