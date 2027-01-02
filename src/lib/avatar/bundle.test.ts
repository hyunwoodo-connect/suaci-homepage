import { afterEach, describe, expect, it, vi } from "vitest";

import NAMES from "@/lib/asset-kit/live/names.json";

const BODY = {
  assets: {
    thumb_board: { file: "avatar/thumb/board.1a2b3c4d.webp", category: "avatar/thumb", bytes: 9 },
  },
};

// 모듈이 목록을 받는 일을 기억하므로 시험마다 새로 불러온다
async function fresh() {
  vi.resetModules();
  return import("./bundle");
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("loadAvatarManifest · loadWorldManifest", () => {
  it("여러 번 불러도 → 목록마다 한 번만, 저마다의 주소에서 받는다", async () => {
    const fetchMock = vi.fn((url: string) =>
      Promise.resolve({ ok: Boolean(url), json: () => Promise.resolve(BODY) }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { REFRESH_BUNDLE, loadAvatarManifest, loadWorldManifest } = await fresh();
    await Promise.all([loadAvatarManifest(), loadAvatarManifest(), loadWorldManifest()]);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      `${REFRESH_BUNDLE.root}/${NAMES.avatar}`,
      `${REFRESH_BUNDLE.root}/${NAMES.world}`,
    ]);
  });

  it("받지 못했으면 → 다음에 부를 때 다시 받는다", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve(BODY) });
    vi.stubGlobal("fetch", fetchMock);
    const { loadAvatarManifest } = await fresh();
    await expect(loadAvatarManifest()).rejects.toThrow();
    const manifest = await loadAvatarManifest();
    expect([Object.keys(manifest.assets), fetchMock.mock.calls.length]).toEqual([
      ["thumb_board"],
      2,
    ]);
  });
});

describe("avatarAssetUrl", () => {
  it("목록에 있는 키 → 묶음 주소/파일, 없는 키 → null", async () => {
    const { REFRESH_BUNDLE, avatarAssetUrl } = await fresh();
    expect([avatarAssetUrl(BODY, "thumb_board"), avatarAssetUrl(BODY, "nope")]).toEqual([
      `${REFRESH_BUNDLE.root}/avatar/thumb/board.1a2b3c4d.webp`,
      null,
    ]);
  });
});
