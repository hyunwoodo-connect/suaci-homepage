import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiClientError } from "@/lib/api/errors";

import { createPlaySession } from "./play-session";

const api = { startPlay: vi.fn(), clearPlay: vi.fn() };
const REWARD = { points: 10, boxes: [{ kind: "points" as const, points: 5 }] };

function session(isMember = false) {
  return createPlaySession({ api, slug: "teum", previewToken: "pv", isMember: () => isMember });
}

beforeEach(() => {
  vi.clearAllMocks();
  api.startPlay.mockResolvedValue("play-1");
  api.clearPlay.mockResolvedValue({ first: true, reward: REWARD, balance: 15 });
});

describe("createPlaySession", () => {
  it("벌로 붙은 시간이 있는 판 → 서버에 그 시간을 같이 알린다", async () => {
    const s = session(true);
    s.begin();
    await s.clear(45, undefined, 15);
    expect(api.clearPlay).toHaveBeenCalledWith("play-1", 45, true, undefined, 15);
  });

  it("하루 첫 판 → 포인트·박스·잔액을 돌려준다(연 판의 id 로 알린다)", async () => {
    const s = session(true);
    s.begin();
    const outcome = await s.clear(31.2);
    expect(api.startPlay).toHaveBeenCalledWith({ slug: "teum", previewToken: "pv" }, true);
    expect(api.clearPlay).toHaveBeenCalledWith("play-1", 31.2, true, undefined, undefined);
    expect(outcome).toEqual({
      status: "rewarded",
      points: 10,
      prizes: REWARD.boxes,
      balance: 15,
      isMember: true,
      playId: "play-1",
    });
  });

  it("오늘 이미 받은 판 → repeat, 보상 없음", async () => {
    api.clearPlay.mockResolvedValue({ first: false });
    const s = session();
    s.begin();
    expect(await s.clear(30)).toMatchObject({ status: "repeat", points: 0, prizes: [] });
  });

  it("다시 하기 → 새 판으로 알린다(앞의 판은 버린다)", async () => {
    api.startPlay.mockResolvedValueOnce("play-1").mockResolvedValueOnce("play-2");
    const s = session();
    s.begin();
    s.begin();
    await s.clear(30);
    expect(api.clearPlay.mock.calls[0][0]).toBe("play-2");
  });

  it("서버가 기록을 받지 않으면 → rejected, 닿지 못하면 → failed (던지지 않는다)", async () => {
    const s = session();
    s.begin();
    api.clearPlay.mockRejectedValueOnce(new ApiClientError("PLAY_RESULT_REJECTED", "no", 400));
    const rejected = await s.clear(1);
    vi.useFakeTimers();
    api.clearPlay.mockRejectedValue(new Error("offline"));
    const job = s.clear(30);
    await vi.advanceTimersByTimeAsync(4000);
    const failed = await job;
    vi.useRealTimers();
    expect([rejected.status, failed.status]).toEqual(["rejected", "failed"]);
  });

  it("판을 여는 데 한 번 실패하면 → 다시 열어 그 판으로 알린다", async () => {
    vi.useFakeTimers();
    api.startPlay.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce("play-2");
    const s = session();
    s.begin();
    await vi.advanceTimersByTimeAsync(1000);
    await s.clear(30);
    vi.useRealTimers();
    expect(api.clearPlay.mock.calls[0][0]).toBe("play-2");
  });

  it("서버가 답도 오류도 주지 않으면 → 기다리다 failed", async () => {
    vi.useFakeTimers();
    api.clearPlay.mockReturnValue(new Promise(() => {}));
    const s = session();
    s.begin();
    const job = s.clear(30);
    await vi.advanceTimersByTimeAsync(40000);
    const outcome = await job;
    vi.useRealTimers();
    expect(outcome.status).toBe("failed");
  });

  it("판을 끝내 열지 못했으면 → failed, 깼다고 알리지 않는다", async () => {
    vi.useFakeTimers();
    api.startPlay.mockRejectedValue(new Error("offline"));
    const s = session();
    s.begin();
    const job = s.clear(30);
    await vi.advanceTimersByTimeAsync(4000);
    const outcome = await job;
    vi.useRealTimers();
    expect(outcome.status).toBe("failed");
    expect(api.clearPlay).not.toHaveBeenCalled();
  });

  it("판을 열지 않고 깼다고 하면 → failed", async () => {
    expect((await session().clear(30)).status).toBe("failed");
  });

  it("서버가 잠깐 넘어졌으면 → 같은 판을 다시 보내 보상을 받는다", async () => {
    vi.useFakeTimers();
    api.clearPlay.mockRejectedValueOnce(new ApiClientError("SERVER_ERROR", "", 503));
    const s = session(true);
    s.begin();
    const job = s.clear(30);
    await vi.advanceTimersByTimeAsync(1000);
    const outcome = await job;
    vi.useRealTimers();
    expect(outcome.status).toBe("rewarded");
    expect(api.clearPlay).toHaveBeenCalledTimes(2);
  });
});
