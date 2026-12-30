import { beforeEach, describe, expect, it, vi } from "vitest";

const { refreshApi } = vi.hoisted(() => ({
  refreshApi: { claim: vi.fn(), locks: vi.fn(), me: vi.fn() },
}));
vi.mock("@/lib/api/refresh", () => ({ refreshApi }));

import { keepItems, readOwnedItems } from "./prize-box";
import { claimHeldOnce } from "./refresh-claim";
import { forgetClaim } from "./refresh-claim-mark";

const MOVED = { plays: 1, points: 15, items: ["board"], balance: 15 };

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  refreshApi.claim.mockResolvedValue(MOVED);
});

describe("claimHeldOnce", () => {
  it("처음 → 옮기고 그 결과를 준다. 이 기기에 적어 둔 손님 옷은 비운다", async () => {
    keepItems(["board"]);
    const claimed = await claimHeldOnce("u1");
    expect([claimed, [...readOwnedItems()]]).toEqual([MOVED, []]);
  });

  it("같은 탭에서 같은 회원으로 또 → 묻지 않는다", async () => {
    await claimHeldOnce("u1");
    await claimHeldOnce("u1");
    expect(refreshApi.claim).toHaveBeenCalledTimes(1);
  });

  it("그 사이 손님으로 새로 받았다(forgetClaim) → 다시 묻는다", async () => {
    await claimHeldOnce("u1");
    forgetClaim();
    await claimHeldOnce("u1");
    expect(refreshApi.claim).toHaveBeenCalledTimes(2);
  });

  it("옮길 것이 없다 → null", async () => {
    refreshApi.claim.mockResolvedValue({ plays: 0, points: 0, items: [], balance: 0 });
    expect(await claimHeldOnce("u1")).toBeNull();
  });

  it("실패 → null 이고 손님 옷은 그대로, 다음에 다시 묻는다", async () => {
    keepItems(["board"]);
    refreshApi.claim.mockRejectedValueOnce(new Error("offline"));
    const first = await claimHeldOnce("u1");
    const kept = [...readOwnedItems()];
    await claimHeldOnce("u1");
    expect([first, kept, refreshApi.claim.mock.calls.length]).toEqual([null, ["board"], 2]);
  });
});
