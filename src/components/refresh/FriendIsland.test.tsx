import { act, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ko from "@/messages/ko.json";
import { ApiClientError } from "@/lib/api/errors";

const { refreshApi, auth } = vi.hoisted(() => ({
  refreshApi: { island: vi.fn(), lucky: vi.fn(), dig: vi.fn() },
  auth: { status: "authenticated", recheckSession: vi.fn() },
}));
vi.mock("@/lib/api/refresh", () => ({ refreshApi }));
vi.mock("@/lib/auth/auth-context", () => ({ useAuth: () => auth }));
vi.mock("@/lib/avatar/bundle", () => ({
  loadAvatarManifest: () => new Promise(() => {}),
  avatarAssetUrl: () => null,
}));
vi.mock("@/components/avatar/ShareIsle", () => ({ default: () => <button>SHARE</button> }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a href="#login">{children}</a>,
}));

import FriendIsland from "./FriendIsland";

const SPOTS = [
  { tier: "points", kind: "points", points: 10 },
  { tier: "epic", kind: "ticket", tickets: 1 },
  { tier: "rare", kind: "points", points: 30 },
];
const DUG = { spot: 2, spots: SPOTS, prize: SPOTS[2], mine: { digsLeft: 2, dug: ["c1"] } };

async function mount() {
  await act(async () => {
    render(
      <NextIntlClientProvider locale="ko" messages={ko}>
        <FriendIsland code="c1" />
      </NextIntlClientProvider>,
    );
  });
}
const mounds = () => screen.getAllByRole("button", { name: /자리 파기/ });

beforeEach(() => {
  vi.clearAllMocks();
  refreshApi.island.mockResolvedValue({ code: "c1", name: "라임한조각", records: [] });
  refreshApi.lucky.mockResolvedValue({ digsLeft: 3, dug: [] });
});

describe("FriendIsland", () => {
  it("오늘 이미 판 섬 → 그때 나온 것이 보이고, 축하 창은 다시 뜨지 않는다", async () => {
    refreshApi.lucky.mockResolvedValue({ digsLeft: 2, dug: ["c1"] });
    refreshApi.dig.mockResolvedValue(DUG);
    await mount();
    expect(screen.getByText("30P")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    for (const mound of mounds()) expect(mound).toBeDisabled();
  });

  it("내 섬 → 팔 수 없고 공유 단추가 있다", async () => {
    refreshApi.lucky.mockResolvedValue({ digsLeft: 3, dug: [], island: "c1" });
    await mount();
    expect(mounds()[0]).toBeDisabled();
    expect(screen.getByRole("button", { name: "SHARE" })).toBeInTheDocument();
  });

  it("오늘 삽을 다 썼으면 → 누르기 전에 알린다", async () => {
    refreshApi.lucky.mockResolvedValue({ digsLeft: 0, dug: [] });
    await mount();
    expect(screen.getByText("오늘은 삽을 다 썼어요.")).toBeInTheDocument();
  });

  it("파는데 로그인이 풀렸으면 → 세션을 다시 확인한다", async () => {
    refreshApi.dig.mockRejectedValue(new ApiClientError("AUTH_REQUIRED", "", 401));
    await mount();
    await act(async () => {
      fireEvent.click(mounds()[1]);
    });
    expect(auth.recheckSession).toHaveBeenCalled();
    expect(screen.queryByText(/연결 실패/)).toBeNull();
  });
});
