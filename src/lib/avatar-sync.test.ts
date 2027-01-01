import { beforeEach, describe, expect, it, vi } from "vitest";

const { refreshApi, token } = vi.hoisted(() => ({
  refreshApi: { saveLook: vi.fn() },
  token: { value: null as string | null },
}));
vi.mock("@/lib/api/refresh", () => ({ refreshApi }));
vi.mock("@/lib/auth/token-store", () => ({ tokenStore: { getAccessToken: () => token.value } }));

import { fakeToken } from "@/test/token";

import { adoptAccountLook, forgetMemberLook, lookStamp, pushLook } from "./avatar-sync";
import { DEFAULT_LOOK } from "./avatar/outfit";
import type { AvatarRecord } from "./avatar/record";
import { LocalAvatarStore } from "./avatar/record";

const store = new LocalAvatarStore();
const ACCOUNT = { ...DEFAULT_LOOK, hand: "bag" };
const HERE = { ...DEFAULT_LOOK, hair: "scarf" };
const dressed = (more: Partial<AvatarRecord> = {}): AvatarRecord => ({
  v: 1,
  look: HERE,
  dressed: true,
  ...more,
});

/** 뒤에서 올리는 것까지 끝나기를 기다린다 */
const settle = () => pushLook();

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  refreshApi.saveLook.mockResolvedValue(undefined);
  token.value = fakeToken("b");
});

describe("adoptAccountLook", () => {
  it.each([
    ["빈 기기", { v: 1, look: null, dressed: false }],
    ["아무 차림이나 입혀진 기기", dressed({ dressed: false })],
    ["손님이 꾸민 기기", dressed()],
    ["앞사람의 차림이 남은 기기", dressed({ owner: "a", synced: true })],
    ["앞사람이 갈아입고 못 올린 기기", dressed({ owner: "a" })],
    ["다른 폰에서 갈아입은 내 기기", dressed({ owner: "b", synced: true })],
  ] as const)("%s + 차림이 있는 계정 → 계정의 차림이 서고, 계정은 그대로다", async (_, before) => {
    await store.save(before);
    await adoptAccountLook("b", ACCOUNT, lookStamp());
    await settle();
    expect(await store.load()).toEqual({
      v: 1,
      look: ACCOUNT,
      dressed: true,
      owner: "b",
      synced: true,
    });
    expect(refreshApi.saveLook).not.toHaveBeenCalled();
  });

  it("같은 사람의 기기 → 계정의 차림으로 바뀌어도 몸마다 벗어 둔 것은 남고, 남의 것은 치운다", async () => {
    const worn = { b: { hair: "hair_perm", bot: "rose", waist: "" } };
    await store.save(dressed({ owner: "b", synced: true, worn }));
    await adoptAccountLook("b", ACCOUNT, lookStamp());
    const mine = (await store.load()).worn;
    await store.save(dressed({ owner: "a", synced: true, worn }));
    await adoptAccountLook("b", ACCOUNT, lookStamp());
    expect([mine, (await store.load()).worn]).toEqual([worn, undefined]);
  });

  it("내가 이 기기에서 갈아입고 못 올린 차림 → 지키고 이어서 올린다", async () => {
    await store.save(dressed({ owner: "b" }));
    await adoptAccountLook("b", ACCOUNT, lookStamp());
    await settle();
    expect(refreshApi.saveLook.mock.calls).toEqual([[HERE]]);
    expect(await store.load()).toEqual(dressed({ owner: "b", synced: true }));
  });

  it("손님이 꾸민 뒤 차림이 없는 계정으로 → 그 계정의 것이 되어 올라간다", async () => {
    await store.save(dressed());
    await adoptAccountLook("b", undefined, lookStamp());
    await settle();
    expect(refreshApi.saveLook.mock.calls).toEqual([[HERE]]);
    expect(await store.load()).toEqual(dressed({ owner: "b", synced: true }));
  });

  it("앞사람의 차림이 남은 기기 + 차림이 없는 계정 → 비우고, 올리지 않는다", async () => {
    await store.save(dressed({ owner: "a", synced: true }));
    await adoptAccountLook("b", undefined, lookStamp());
    await settle();
    expect(await store.load()).toEqual({ v: 1, look: null, dressed: false, owner: "b" });
    expect(refreshApi.saveLook).not.toHaveBeenCalled();
  });
});

describe("adoptAccountLook: 때가 어긋날 때", () => {
  it("고른 적 없는 아무 차림 → 몇 번을 다시 와도 계정에 올라가지 않는다", async () => {
    await store.save(dressed({ dressed: false }));
    await adoptAccountLook("b", undefined, lookStamp());
    await adoptAccountLook("b", undefined, lookStamp());
    await settle();
    expect(refreshApi.saveLook).not.toHaveBeenCalled();
  });

  it("묻고 답이 오는 사이에 새 차림을 올렸으면 → 옛 답으로 되돌리지 않는다", async () => {
    const stamp = lookStamp();
    await store.save(dressed({ owner: "b" }));
    await pushLook();
    await adoptAccountLook("b", ACCOUNT, stamp);
    expect((await store.load()).look).toEqual(HERE);
  });
});

describe("forgetMemberLook", () => {
  it("못 올린 차림이 있으면 → 올리고 나서 치운다", async () => {
    await store.save(dressed({ owner: "b" }));
    await forgetMemberLook();
    expect(refreshApi.saveLook.mock.calls).toEqual([[HERE]]);
    expect(await store.load()).toEqual({ v: 1, look: null, dressed: false });
  });

  it("로그아웃하는 사이에 늦은 답이 오면 → 치운 차림을 다시 쓰지 않는다", async () => {
    await store.save(dressed({ owner: "b", synced: true }));
    const stamp = lookStamp();
    await forgetMemberLook();
    await adoptAccountLook("b", ACCOUNT, stamp);
    expect(await store.load()).toEqual({ v: 1, look: null, dressed: false });
  });

  it("주인 없는(손님의) 차림 → 그대로 둔다", async () => {
    await store.save(dressed());
    await forgetMemberLook();
    expect(await store.load()).toEqual(dressed());
  });
});

describe("pushLook", () => {
  it.each([
    ["앞사람의 차림", dressed({ owner: "a" })],
    ["주인을 아직 모르는 차림", dressed()],
    ["이미 계정에 있는 차림", dressed({ owner: "b", synced: true })],
  ])("%s → 올리지 않는다", async (_, record) => {
    await store.save(record);
    await pushLook();
    expect(refreshApi.saveLook).not.toHaveBeenCalled();
  });

  it("올리지 못했으면 → 다음에 다시 올린다", async () => {
    await store.save(dressed({ owner: "b" }));
    refreshApi.saveLook.mockRejectedValueOnce(new Error("offline"));
    await pushLook();
    await pushLook();
    expect(refreshApi.saveLook).toHaveBeenCalledTimes(2);
    expect((await store.load()).synced).toBe(true);
  });

  it("올리는 사이에 또 갈아입었으면 → 올렸다고 적지 않는다", async () => {
    await store.save(dressed({ owner: "b" }));
    refreshApi.saveLook.mockImplementationOnce(() =>
      store.save(dressed({ owner: "b", look: ACCOUNT })),
    );
    await pushLook();
    expect((await store.load()).synced).toBeUndefined();
  });
});
