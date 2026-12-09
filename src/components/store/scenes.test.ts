import { afterEach, describe, expect, it, vi } from "vitest";

const altOf = (key: string) => `alt:${key}`;

/** 환경 변수는 모듈을 읽을 때 한 번 본다 — 값을 바꿔 가며 새로 읽는다 */
async function loadScenes(referenceBase: string | undefined) {
  vi.resetModules();
  if (referenceBase === undefined) vi.stubEnv("NEXT_PUBLIC_REFERENCE_PHOTO_BASE", "");
  else vi.stubEnv("NEXT_PUBLIC_REFERENCE_PHOTO_BASE", referenceBase);
  return import("./scenes");
}

afterEach(() => vi.unstubAllEnvs());

describe("scenes(화면마다 거는 사진)", () => {
  it("참고용 사진을 불러올 곳이 없으면(운영) → 제품 사진만 쓰고 룩북은 비어 있다", async () => {
    const scenes = await loadScenes(undefined);
    expect(scenes.HAS_REFERENCE_PHOTOS).toBe(false);
    const home = scenes.homePhotos(altOf);
    expect(home.map((p) => p.src)).toEqual([
      "/image/v7/take-01-hero.webp",
      "/image/v7/take-01-spray.webp",
      "/image/v7/take-01-boxes.webp",
    ]);
    expect(home.every((p) => !p.isReference)).toBe(true);
    expect(home[0]?.alt).toBe("alt:hero");
    expect(scenes.introPhoto().isReference).toBe(false);
    expect(scenes.lookbookTakes()).toEqual([]);
  });

  it("미리 보기(불러올 곳이 있다) → 시안의 자리대로 참고용 사진을 걸고 딱지를 붙이게 표시한다", async () => {
    const scenes = await loadScenes("https://cdn.example/ref");
    expect(scenes.HAS_REFERENCE_PHOTOS).toBe(true);
    expect(scenes.homePhotos(altOf).map((p) => p.src)).toEqual([
      "https://cdn.example/ref/lake.webp",
      "https://cdn.example/ref/lounge.webp",
      "https://cdn.example/ref/pop.webp",
    ]);
    expect(scenes.storyPhotos(altOf).every((p) => p.isReference)).toBe(true);
    expect(scenes.introPhoto().src).toBe("https://cdn.example/ref/desk.webp");
  });

  it("룩북은 열두 컷 — 번호는 두 자리, 컷 화면은 그 컷부터 정해 둔 칸 뒤의 사진 다섯 장", async () => {
    const scenes = await loadScenes("https://cdn.example/ref");
    const takes = scenes.lookbookTakes();
    expect(takes).toHaveLength(12);
    expect(takes[0]).toMatchObject({ no: "01", key: "read" });
    expect(takes[11]).toMatchObject({ no: "12", key: "pick" });
    // 셋째 컷(reset, lake)부터 0·2·4·5·7 칸 뒤 — 끝을 넘으면 처음으로 돈다
    const look = scenes.lookPhotos(takes, 2).map((p) => p.src.split("/").pop());
    expect(look).toEqual(["lake.webp", "lounge.webp", "stairs.webp", "water.webp", "net.webp"]);
    const wrapped = scenes.lookPhotos(takes, 10).map((p) => p.src.split("/").pop());
    expect(wrapped).toEqual(["walk.webp", "zest.webp", "lake.webp", "knit.webp", "hair.webp"]);
  });

  it("제품 화면의 사진은 늘 제품 사진 일곱 장이다 — 흰 바탕의 두 장만 통째로 넣는다", async () => {
    const scenes = await loadScenes("https://cdn.example/ref");
    const photos = scenes.productPhotos(altOf);
    expect(photos).toHaveLength(7);
    expect(photos.every((p) => !p.isReference)).toBe(true);
    const whole = photos.filter((p) => p.isWhole).map((p) => p.src.split("/").pop());
    expect(whole).toEqual(["take-01-front-back.webp", "take-01-box.webp"]);
  });
});
