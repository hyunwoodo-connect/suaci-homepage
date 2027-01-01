import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { tokenStore } from "@/lib/auth/token-store";

import { createTogetherApi } from "./together";

const BASE = "https://api.test";
const fetchMock = vi.fn();

function answer(data: unknown) {
  const text = JSON.stringify({ data });
  return new Response(text, { status: 200 });
}

/** 마지막 요청: 주소·헤더·본문 */
function lastCall() {
  const [url, init] = fetchMock.mock.calls.at(-1)!;
  const body = init.body ? JSON.parse(init.body) : undefined;
  return { url, headers: init.headers as Record<string, string>, body };
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(tokenStore, "getAuthToken").mockReturnValue("id-token");
});
afterEach(() => {
  fetchMock.mockReset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("createTogetherApi", () => {
  const api = createTogetherApi(BASE);

  it("오늘의 내 자리 → 게임과 그날을 싣는다", async () => {
    fetchMock.mockResolvedValue(answer({ kind: "seconds" }));
    await api.myToday("claw", "20270101");
    expect(lastCall().url).toBe(`${BASE}/me/ranking?slug=claw&day=20270101`);
  });

  it("손님의 도전장 → /guest 길에 기기 토큰과 지금 차림, 로그인 토큰은 없다", async () => {
    fetchMock.mockResolvedValue(answer({ code: "abcde12345" }));
    expect(await api.send("p1", false)).toBe("abcde12345");
    const { url, headers, body } = lastCall();
    expect([url, body, !!headers["X-Device-Token"], headers.Authorization]).toEqual([
      `${BASE}/guest/challenges`,
      { playId: "p1" },
      true,
      undefined,
    ]);
  });

  it("회원의 도전장 → 로그인 토큰으로, 차림은 서버가 안다", async () => {
    fetchMock.mockResolvedValue(answer({ code: "abcde12345" }));
    await api.send("p1", true);
    const { url, headers, body } = lastCall();
    expect([url, body, !!headers.Authorization]).toEqual([
      `${BASE}/challenges`,
      { playId: "p1" },
      true,
    ]);
  });

  it("도전장을 받았다 → 이번에 받은 뽑기권 수", async () => {
    fetchMock.mockResolvedValue(answer({ tickets: 1 }));
    expect(await api.accept("abcde12345")).toBe(1);
    expect(lastCall().url).toBe(`${BASE}/challenges/abcde12345/accept`);
  });
});
