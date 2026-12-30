import { act, createEvent, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ko from "@/messages/ko.json";
import { ApiClientError } from "@/lib/api/errors";
import { readOwnedItems } from "@/lib/prize-box";
import { patchBalance, resetRefresh } from "@/lib/refresh-state";

const { refreshApi, auth, token } = vi.hoisted(() => ({
  refreshApi: {
    locks: vi.fn(),
    me: vi.fn(),
    claim: vi.fn(),
    setNickname: vi.fn(),
    buy: vi.fn(),
    ranking: vi.fn(),
    myRank: vi.fn(),
  },
  auth: { status: "anonymous", user: null as { userId: string } | null },
  token: { value: null as string | null },
}));
vi.mock("@/lib/api/refresh", () => ({ refreshApi }));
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
  }: {
    href: { pathname: string; query: { next: string } };
    children: React.ReactNode;
  }) => <a href={`${href.pathname}?next=${href.query.next}`}>{children}</a>,
}));

import ItemShop from "./ItemShop";
import Rankings from "./Rankings";
import RefreshMine from "./RefreshMine";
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
  refreshApi.myRank.mockResolvedValue({ eventId: "teum01", week: "2026W52", kind: "seconds" });
});

describe("RefreshMine", () => {
  it("손님 → 로그인하면 무엇이 달라지는지와 로그인으로 가는 길(refresh 로 돌아온다)", async () => {
    await mount(<RefreshMine />);
    const link = screen.getByRole("link", { name: "LOGIN" });
    expect(link.getAttribute("href")).toBe("/login?next=/refresh");
    expect(refreshApi.claim).not.toHaveBeenCalled();
  });

  it("회원 → 가진 포인트와 PLAYER NAME", async () => {
    logIn();
    await mount(<RefreshMine />);
    // 숫자는 보이는 것(오르는 중)과 읽어 주는 것(다 오른 값) 둘이다
    const points = screen.getAllByText("120");
    expect([points.length, !!screen.getByText("쉬는 사람 0412")]).toEqual([2, true]);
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
    fireEvent.click(screen.getByRole("button", { name: "바꾸기" }));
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
    fireEvent.click(screen.getByRole("button", { name: "바꾸기" }));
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

describe("Rankings", () => {
  const GAMES = [
    { slug: "teum", title: "틈" },
    { slug: "walkies", title: "산책 갈 사람?" },
  ];
  const rows = [1, 2, 3, 4, 5, 6].map((rank) => ({
    rank,
    name: `사람${rank}`,
    value: 60 + rank,
    achievedAt: 1,
  }));
  const ranking = { eventId: "teum01", week: "2026W52", kind: "seconds", rows };

  it("위에서 다섯 줄만, 값은 분:초로. 손님에게는 로그인하면 오른다고", async () => {
    refreshApi.ranking.mockResolvedValue(ranking);
    await mount(<Rankings games={GAMES} />);
    expect([
      !!screen.getByRole("heading", { name: "WEEKLY RANKING" }),
      screen.getAllByRole("listitem").length,
      !!screen.getByText("1:01.0"),
      !!screen.getByText("로그인하면 랭킹에 등록돼요"),
    ]).toEqual([true, 5, true, true]);
    expect(refreshApi.myRank).not.toHaveBeenCalled();
  });

  it.each([
    [{ value: 83.4, rank: 12 }, "MY BEST 1:23.4 · #12"],
    [{ value: 83.4, isBeyond: true }, "MY BEST 1:23.4 · #1,000+"],
    [
      { value: 83.4, rank: 5, above: { rank: 4, name: "쉬는중", value: 81.9 } },
      "MY BEST 1:23.4 · #5 · ▲ 쉬는중 1.5s",
    ],
    [{}, "MY BEST –"],
    [{ value: 83.4, isHidden: true }, "MY BEST –"],
  ])("회원의 내 기록 %o → %s", async (mine, line) => {
    logIn();
    refreshApi.ranking.mockResolvedValue({ ...ranking, rows: [] });
    refreshApi.myRank.mockResolvedValue({
      eventId: "teum01",
      week: "2026W52",
      kind: "seconds",
      ...mine,
    });
    await mount(<Rankings games={GAMES} />);
    expect([!!screen.getByText(line), !!screen.getByText("NO RECORD")]).toEqual([true, true]);
  });

  it("랭킹을 받지 못하거나 랭킹이 없는 놀거리 → 줄 없이 고르는 칸만 남는다", async () => {
    refreshApi.ranking.mockRejectedValue(new Error("offline"));
    await mount(<Rankings games={GAMES} />);
    expect([screen.queryByRole("list"), !!screen.getByRole("combobox")]).toEqual([null, true]);
  });

  it("게임을 고르면 → 그 게임의 랭킹만 새로 받는다(다른 게임은 묻지 않는다)", async () => {
    refreshApi.ranking.mockResolvedValue(ranking);
    await mount(<Rankings games={GAMES} />);
    await act(async () => {
      fireEvent.change(screen.getByRole("combobox"), { target: { value: "walkies" } });
    });
    expect(refreshApi.ranking.mock.calls).toEqual([[{ slug: "teum" }], [{ slug: "walkies" }]]);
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
