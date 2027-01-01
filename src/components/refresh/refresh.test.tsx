import { act, createEvent, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ko from "@/messages/ko.json";
import { ApiClientError } from "@/lib/api/errors";
import { keepChallenge, keptChallenge } from "@/lib/challenge";
import { recordClear } from "@/lib/play-record";
import { readOwnedItems } from "@/lib/prize-box";
import { patchBalance, resetRefresh } from "@/lib/refresh-state";

const { refreshApi, togetherApi, auth, token } = vi.hoisted(() => ({
  togetherApi: { myToday: vi.fn(), accept: vi.fn() },
  refreshApi: {
    locks: vi.fn(),
    me: vi.fn(),
    claim: vi.fn(),
    setNickname: vi.fn(),
    buy: vi.fn(),
  },
  auth: { status: "anonymous", user: null as { userId: string } | null },
  token: { value: null as string | null },
}));
vi.mock("@/lib/api/refresh", () => ({ refreshApi }));
vi.mock("@/lib/api/together", () => ({ togetherApi }));
vi.mock("@/lib/auth/auth-context", () => ({ useAuth: () => auth }));
vi.mock("@/lib/auth/token-store", () => ({ tokenStore: { getAccessToken: () => token.value } }));
vi.mock("@/lib/avatar/bundle", () => ({
  loadAvatarManifest: () => new Promise(() => {}),
  avatarAssetUrl: () => null,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    "aria-label": label,
  }: {
    href: { pathname: string; query: { next: string } };
    children: React.ReactNode;
    "aria-label"?: string;
  }) => (
    <a href={`${href.pathname}?next=${href.query.next}`} aria-label={label}>
      {children}
    </a>
  ),
}));

import ItemShop from "./ItemShop";
import RefreshMine from "./RefreshMine";
import TodayMatch from "./TodayMatch";
import { formatRankValue } from "./rank-format";

const ME = {
  points: { balance: 120, earnedTotal: 120, spentTotal: 0 },
  owned: [] as string[],
  name: "쉬는 사람 0412",
  clearedToday: [],
};
const LOCKED = [
  { item: "board", source: "틈", price: 150 },
  { item: "glass_heart", source: "틈", price: 100 },
  { item: "bouquet", source: "틈" },
];

async function mount(ui: React.ReactNode) {
  await act(async () => {
    render(
      <NextIntlClientProvider locale="ko" messages={ko}>
        {ui}
      </NextIntlClientProvider>,
    );
  });
}

function logIn() {
  auth.status = "authenticated";
  auth.user = { userId: "u1" };
  token.value = "t";
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  resetRefresh();
  auth.status = "anonymous";
  auth.user = null;
  token.value = null;
  refreshApi.locks.mockResolvedValue({ items: LOCKED });
  refreshApi.me.mockResolvedValue(ME);
  refreshApi.claim.mockResolvedValue({ plays: 0, points: 0, items: [], balance: 120 });
});

describe("RefreshMine", () => {
  it("아직 하나도 안 깬 손님 → 로그인 얘기를 꺼내지 않는다", async () => {
    await mount(<RefreshMine />);
    expect(screen.queryByRole("link", { name: /LOGIN/ })).toBeNull();
  });

  it("도전장을 받고 깬 뒤 로그인했으면 → 손님 때의 판을 옮긴 뒤에 선물을 받고, 적어 둔 코드를 지운다", async () => {
    logIn();
    keepChallenge("abcde12345");
    togetherApi.accept.mockResolvedValue(1);
    await mount(<RefreshMine />);
    const claimedAt = refreshApi.claim.mock.invocationCallOrder[0];
    const acceptedAt = togetherApi.accept.mock.invocationCallOrder[0];
    expect([claimedAt < acceptedAt, !!screen.getByText("도전장 선물: 뽑기권 1장")]).toEqual([
      true,
      true,
    ]);
    expect(keptChallenge()).toBeUndefined();
  });

  it("선물을 받다 서버에 닿지 못하면 → 코드를 남겨 다음에 다시 묻는다", async () => {
    logIn();
    keepChallenge("abcde12345");
    togetherApi.accept.mockRejectedValue(new Error("offline"));
    await mount(<RefreshMine />);
    expect(keptChallenge()).toBe("abcde12345");
  });

  it("깬 적이 있는 손님 → 로그인하면 무엇이 달라지는지와 로그인으로 가는 길(refresh 로 돌아온다)", async () => {
    recordClear({ eventId: "teum01", activityId: "teum", at: 1, seconds: 40 });
    await mount(<RefreshMine />);
    const link = screen.getByRole("link", { name: "LOGIN — 로그인하면 포인트와 랭킹이 저장돼요" });
    expect(link.getAttribute("href")).toBe("/login?next=/refresh");
    expect(refreshApi.claim).not.toHaveBeenCalled();
  });

  it("회원 → 가진 포인트와 뽑기권과 이름", async () => {
    logIn();
    await mount(<RefreshMine tickets={3} />);
    // 숫자는 보이는 것(오르는 중)과 읽어 주는 것(다 오른 값) 둘이다
    const points = screen.getAllByText("120");
    expect([
      points.length,
      screen.getByText("뽑기권").parentElement?.textContent,
      !!screen.getByText("쉬는 사람 0412"),
    ]).toEqual([2, "뽑기권3", true]);
  });

  it("로그인한 직후 → 맡아 둔 것을 옮기고 알린다. 같은 탭에서 다시 묻지 않는다", async () => {
    logIn();
    refreshApi.claim.mockResolvedValue({ plays: 2, points: 25, items: ["board"], balance: 145 });
    await mount(<RefreshMine />);
    expect(screen.getByRole("status").textContent).toBe("25P와 아이템 1개를 계정에 저장했어요.");
    await mount(<RefreshMine />);
    expect(refreshApi.claim).toHaveBeenCalledTimes(1);
  });

  it("옮기기에 실패하면 → 조용히 지나가고 다음에 다시 묻는다", async () => {
    logIn();
    refreshApi.claim.mockRejectedValue(new Error("offline"));
    await mount(<RefreshMine />);
    await mount(<RefreshMine />);
    expect(refreshApi.claim).toHaveBeenCalledTimes(2);
  });

  it("이름 바꾸기 → 모양이 틀리면 보내지 않고, 맞으면 저장해 바로 보인다", async () => {
    logIn();
    refreshApi.setNickname.mockResolvedValue({ nickname: "라임", name: "라임" });
    await mount(<RefreshMine />);
    fireEvent.click(screen.getByRole("button", { name: /바꾸기/ }));
    const input = screen.getByLabelText("PLAYER NAME");
    fireEvent.change(input, { target: { value: "라 임!" } });
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    const invalid = screen.getByRole("alert").textContent;
    fireEvent.change(input, { target: { value: "라임" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "OK" })));
    expect([invalid, refreshApi.setNickname.mock.calls, !!screen.getByText("라임")]).toEqual([
      "한글·일본어·영문·숫자 2~10자만 가능해요.",
      [["라임"]],
      true,
    ]);
  });

  it("이름을 비우고 저장 → 기본 이름으로(null), 서버가 거절하면 그 까닭", async () => {
    logIn();
    refreshApi.setNickname.mockRejectedValue(new ApiClientError("NICKNAME_NOT_ALLOWED", "no", 400));
    await mount(<RefreshMine />);
    fireEvent.click(screen.getByRole("button", { name: /바꾸기/ }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "OK" })));
    expect([
      refreshApi.setNickname.mock.calls[0][0],
      screen.getByRole("alert").textContent,
    ]).toEqual([null, "사용할 수 없는 이름이에요."]);
  });

  it("회원인데 내 것을 받지 못하면 → 불러오지 못했다고 알린다", async () => {
    logIn();
    refreshApi.me.mockRejectedValue(new Error("offline"));
    await mount(<RefreshMine />);
    expect(screen.getByText("로딩 실패. 새로고침해 주세요.")).toBeTruthy();
  });
});

describe("TodayMatch", () => {
  const TODAY = {
    kstDay: "20270101",
    endsAt: Date.now() + 60 * 60 * 1000,
    game: { eventId: "claw01", slug: "claw", title: "인형 뽑기", rank: "seconds" as const },
    rows: [
      { rank: 1, name: "일등", value: 41.3, achievedAt: 1 },
      { rank: 2, name: "이등", value: 48, achievedAt: 1 },
    ],
  };
  const MINE = { eventId: "claw01", week: "20270101", kind: "seconds", value: 70.1, rank: 4 };

  it("단마다 등수·이름·기록, 읽는 차례는 1등부터, 빈 단은 물음표. 오늘의 게임으로 가는 길", async () => {
    await mount(<TodayMatch today={TODAY} games={[]} />);
    const seats = screen.getAllByRole("listitem").map((seat) => seat.textContent);
    const href = screen.getByRole("link", { name: "GAME START" }).getAttribute("href");
    expect([seats, href]).toEqual([
      ["1ST일등0:41.3", "2ND이등0:48.0", "3RD?비었어요"],
      "/refresh/claw",
    ]);
    expect(togetherApi.myToday).not.toHaveBeenCalled();
  });

  it("아직 아무도 안 깼으면 → 단 셋이 모두 비고 BE THE FIRST", async () => {
    await mount(<TodayMatch today={{ ...TODAY, rows: [] }} games={[]} />);
    const vacant = screen.getAllByText("비었어요");
    expect([vacant.length, !!screen.getByText("BE THE FIRST")]).toEqual([3, true]);
  });

  it("오늘 기록이 없는 회원 → NO RECORD 와 들어가는 단추", async () => {
    logIn();
    togetherApi.myToday.mockResolvedValue({ ...MINE, value: undefined, rank: undefined });
    await mount(<TodayMatch today={TODAY} games={[]} />);
    const starts = screen.getAllByRole("link", { name: "GAME START" });
    expect([!!screen.getByText("NO RECORD"), starts.length]).toEqual([true, 2]);
  });

  it("손님 → 오늘 이 게임을 깼을 때만 로그인을 권하고, 로그인하면 MATCH 로 돌아온다", async () => {
    const yesterday = Date.parse("2026-12-31T23:59:00+09:00"),
      today = Date.parse("2027-01-01T00:01:00+09:00");
    recordClear({ eventId: "claw01", activityId: "claw", at: yesterday, seconds: 50 });
    await mount(<TodayMatch today={TODAY} games={[]} />);
    const before = screen.queryByRole("link", { name: "LOGIN" });
    recordClear({ eventId: "claw01", activityId: "claw", at: today, seconds: 50 });
    await act(async () => {
      fireEvent(window, new Event("pageshow"));
    });
    const href = screen.getByRole("link", { name: "LOGIN" }).getAttribute("href");
    expect([before, href]).toEqual([null, "/login?next=/refresh?tab=match"]);
  });

  it("회원 → 내 등수와 바로 위 사람까지 남은 차이", async () => {
    logIn();
    const above = { rank: 3, name: "느긋", value: 65.3 };
    togetherApi.myToday.mockResolvedValue({ ...MINE, above });
    await mount(<TodayMatch today={TODAY} games={[]} />);
    expect([!!screen.getByText("#4"), !!screen.getByText("▲ 느긋 4.8초")]).toEqual([true, true]);
  });

  it("날이 바뀌었는데 내 자리를 못 받으면 → 어제의 자리를 보이지 않는다", async () => {
    logIn();
    togetherApi.myToday.mockResolvedValueOnce(MINE).mockRejectedValue(new Error("offline"));
    const screenOf = (kstDay: string) => (
      <NextIntlClientProvider locale="ko" messages={ko}>
        <TodayMatch today={{ ...TODAY, kstDay }} games={[]} />
      </NextIntlClientProvider>
    );
    const first = screenOf("20270101"),
      second = screenOf("20270102");
    const { rerender } = render(first);
    const before = await screen.findByText("#4");
    await act(async () => rerender(second));
    expect([!!before, screen.queryByText("#4")]).toEqual([true, null]);
  });

  it("어제의 1등이 있으면 → 이름과 어제의 게임(이 언어의 이름)", async () => {
    const champion = { name: "어제왕", value: 50, title: "틈", kind: "seconds" as const };
    const crowned = { ...TODAY, champion };
    await mount(<TodayMatch today={crowned} games={[]} gameNames={{ 틈: "the gap" }} />);
    expect([!!screen.getByText("어제왕"), !!screen.getByText("the gap · 0:50.0")]).toEqual([
      true,
      true,
    ]);
  });

  it("오늘 열린 게임이 없으면 → 아무것도 없다", async () => {
    const closed = { ...TODAY, game: undefined, rows: [] };
    await mount(<TodayMatch today={closed} games={[]} />);
    expect(screen.queryByRole("link", { name: "GAME START" })).toBeNull();
  });
});

/** 받기 → 확인. 두 번 톡 친 것으로 치지 않을 만큼 뒤에 누른다 */
async function buyFirst() {
  fireEvent.click(screen.getByRole("button", { name: "GET" }));
  const ok = screen.getByText("OK");
  const later = createEvent.click(ok);
  Object.defineProperty(later, "timeStamp", { value: Date.now() + 1000 });
  await act(async () => fireEvent(ok, later));
}

describe("ItemShop", () => {
  it("값이 붙은 잠긴 옷만. 손님에게는 값만 보이고 받기는 없다", async () => {
    await mount(<ItemShop />);
    expect([
      screen.getAllByRole("listitem").length,
      !!screen.getByText("150P"),
      screen.queryByRole("button", { name: "GET" }),
    ]).toEqual([2, true, null]);
  });

  it("회원 → 살 수 있는 옷은 받기, 모자란 옷은 얼마나 더 모아야 하는지", async () => {
    logIn();
    await mount(<ItemShop />);
    expect([
      screen.getAllByRole("button", { name: "GET" }).length,
      !!screen.getByText("30P 부족"),
    ]).toEqual([1, true]);
  });

  it("받기 → 포인트가 줄고 옷이 계정에서 풀리며 받기 대신 도장이 찍힌다(이 기기에는 적지 않는다)", async () => {
    logIn();
    refreshApi.buy.mockResolvedValue({
      item: "glass_heart",
      price: 100,
      balance: 20,
      owned: ["glass_heart"],
    });
    await mount(<ItemShop />);
    await buyFirst();
    expect([
      refreshApi.buy.mock.calls,
      [...readOwnedItems()],
      screen.queryByRole("button", { name: "GET" }),
      !!screen.getByText("1 / 2"),
      screen.getByRole("status").textContent,
    ]).toEqual([[["glass_heart"]], [], null, true, "NEW! 하트 선글라스"]);
  });

  it("받기를 한 번만 누르거나 두 번 톡 치면 → 묻기만 하고 사지 않는다, ✕ 는 되돌린다", async () => {
    logIn();
    await mount(<ItemShop />);
    fireEvent.click(screen.getByRole("button", { name: "GET" }));
    fireEvent.click(screen.getByText("OK"));
    expect(refreshApi.buy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "취소" }));
    expect(screen.getByRole("button", { name: "GET" })).toBeTruthy();
  });

  it("묻는 동안 포인트가 모자라졌다가 다시 차면 → 처음부터 다시 묻는다", async () => {
    logIn();
    await mount(<ItemShop />);
    fireEvent.click(screen.getByRole("button", { name: "GET" }));
    act(() => patchBalance(0));
    act(() => patchBalance(5000));
    expect(screen.queryByText("OK")).toBeNull();
    expect(refreshApi.buy).not.toHaveBeenCalled();
  });

  it("받지 못하면 → 그 옷 아래에 알리고 다시 누를 수 있다", async () => {
    logIn();
    refreshApi.buy.mockRejectedValue(new Error("offline"));
    await mount(<ItemShop />);
    await buyFirst();
    expect(screen.getByRole("alert").textContent).toBe("구매 실패. 다시 시도해 주세요.");
    expect(screen.getByRole("button", { name: "GET" })).toHaveProperty("disabled", false);
  });

  it("살 옷이 없으면 → 줄 없이 고르는 칸만 남는다", async () => {
    refreshApi.locks.mockResolvedValue({ items: [{ item: "bouquet", source: "틈" }] });
    await mount(<ItemShop />);
    expect(screen.queryByRole("heading")).toBeNull();
  });
});

describe("formatRankValue", () => {
  it.each([
    ["seconds", 21.5, "0:21.5"],
    ["seconds", 83.44, "1:23.4"],
    ["seconds", 600, "10:00.0"],
    ["score", 12345, "12,345"],
  ] as const)("%s %d → %s", (kind, value, text) => {
    expect(formatRankValue(kind, value)).toBe(text);
  });
});
