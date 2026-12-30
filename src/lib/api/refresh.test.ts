import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { tokenStore } from "@/lib/auth/token-store";

import { createRefreshApi } from "./refresh";

const BASE = "https://api.test";
const fetchMock = vi.fn();
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function answer(data: unknown, status = 200) {
  const text = status === 204 ? "" : JSON.stringify({ data });
  return new Response(status === 204 ? null : text, { status });
}

/** 마지막 요청: 주소·메서드·헤더·본문 */
function lastCall() {
  const [url, init] = fetchMock.mock.calls.at(-1)!;
  const body = init.body ? JSON.parse(init.body) : undefined;
  return { url, method: init.method, headers: init.headers as Record<string, string>, body };
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(tokenStore, "getAuthToken").mockReturnValue("id-token");
});
afterEach(() => {
  fetchMock.mockReset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("createRefreshApi", () => {
  const api = createRefreshApi(BASE);

  it("locks → 공개 목록과 초기화한 때", async () => {
    fetchMock.mockResolvedValue(answer({ items: [{ item: "board", source: "틈" }], resetAt: 5 }));
    expect(await api.locks()).toEqual({ items: [{ item: "board", source: "틈" }], resetAt: 5 });
    expect(lastCall().url).toBe(`${BASE}/refresh/wardrobe`);
  });

  it("손님의 판 → /guest 길에 기기 토큰을 싣고 로그인 토큰은 싣지 않는다", async () => {
    fetchMock.mockResolvedValue(answer({ playId: "p1" }));
    const target = { slug: "teum", previewToken: "pv", game: "teum" };
    expect(await api.startPlay(target, false)).toBe("p1");
    const start = lastCall();
    fetchMock.mockResolvedValue(answer({ first: false }));
    await api.clearPlay("p 1", 21.5, false);
    const clear = lastCall();
    expect([start.url, start.body, clear.url, clear.body]).toEqual([
      `${BASE}/guest/plays`,
      {
        slug: "teum",
        previewToken: "pv",
        client: { game: "teum", input: "mouse", screen: "1024x768", locale: navigator.language },
      },
      `${BASE}/guest/plays/p%201/clear`,
      { seconds: 21.5 },
    ]);
    expect(start.headers["X-Device-Token"]).toMatch(UUID_V4);
    expect(clear.headers["X-Device-Token"]).toBe(start.headers["X-Device-Token"]);
    expect(start.headers.Authorization).toBeUndefined();
  });

  it("회원의 판 → 로그인 토큰으로", async () => {
    fetchMock.mockResolvedValue(answer({ playId: "p1" }));
    await api.startPlay({ slug: "teum" }, true);
    const start = lastCall();
    fetchMock.mockResolvedValue(answer({ first: true }));
    await api.clearPlay("p1", 30, true);
    expect([start.url, start.headers.Authorization, lastCall().url]).toEqual([
      `${BASE}/plays`,
      "Bearer id-token",
      `${BASE}/plays/p1/clear`,
    ]);
  });

  it("점수로 겨루는 판 → 깼다는 알림에 점수를 같이 싣는다", async () => {
    fetchMock.mockResolvedValue(answer({ first: false }));
    await api.clearPlay("p1", 30, true, 85);
    expect(lastCall().body).toEqual({ seconds: 30, score: 85 });
  });

  it("claim → 로그인 토큰과 기기 토큰을 같이 보낸다", async () => {
    fetchMock.mockResolvedValue(answer({ plays: 1, points: 10, items: [], balance: 10 }));
    expect((await api.claim()).points).toBe(10);
    const { url, method, headers } = lastCall();
    expect([url, method, headers.Authorization]).toEqual([
      `${BASE}/plays/claim`,
      "POST",
      "Bearer id-token",
    ]);
    expect(headers["X-Device-Token"]).toMatch(UUID_V4);
  });

  it("차림·이름·옷 사기 → 본문 모양", async () => {
    fetchMock.mockResolvedValue(answer(null, 204));
    await api.saveLook({ top: "daisy" } as never);
    const look = lastCall();
    fetchMock.mockResolvedValue(answer({ name: "쉬는 사람 0412" }));
    await api.setNickname(null);
    const name = lastCall();
    fetchMock.mockResolvedValue(
      answer({ item: "board", price: 150, balance: 0, owned: ["board"] }),
    );
    await api.buy("board");
    const buy = lastCall();
    expect([look, name, buy].map((c) => [c.method, c.url.replace(BASE, ""), c.body])).toEqual([
      ["PUT", "/me/wardrobe/look", { look: { top: "daisy" } }],
      ["PUT", "/me/nickname", { nickname: null }],
      ["POST", "/me/wardrobe/buy", { item: "board" }],
    ]);
  });

  it("랭킹 → 공개는 놀거리 길로, 내 기록은 slug 를 물음으로", async () => {
    fetchMock.mockResolvedValue(answer({ kind: "seconds", rows: [] }));
    await api.ranking({ slug: "teum", previewToken: "pv" });
    const all = lastCall().url;
    fetchMock.mockResolvedValue(answer({ kind: "seconds" }));
    await api.myRank({ slug: "teum" });
    fetchMock.mockResolvedValue(answer({ points: { balance: 1 } }));
    const mine = lastCall().url;
    await api.me();
    expect([all, mine, lastCall().url]).toEqual([
      `${BASE}/events/teum/ranking?preview=pv`,
      `${BASE}/me/ranking?slug=teum`,
      `${BASE}/me/refresh`,
    ]);
  });
});
