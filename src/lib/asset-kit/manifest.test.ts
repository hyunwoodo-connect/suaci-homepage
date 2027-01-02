import { describe, expect, it } from "vitest";

import { assetUrl, parseManifest } from "./manifest";

const FILE = "world/creatures/common/teapot.1a2b3c4d.glb";

describe("assetUrl", () => {
  it("묶음 안 파일 → 주소/파일", () => {
    expect(assetUrl({ root: "https://cdn.test/play" }, FILE)).toBe(`https://cdn.test/play/${FILE}`);
  });
});

describe("parseManifest", () => {
  it("모양이 맞으면 → 에셋 목록 그대로", () => {
    const body = { assets: { teapot: { file: FILE, category: "creatures/common", bytes: 10 } } };
    expect(parseManifest(body).assets.teapot.file).toBe(FILE);
  });

  it("에셋 한 줄의 모양이 다르면 → 던진다", () => {
    expect(() => parseManifest({ assets: { x: { bytes: 1 } } })).toThrow();
  });

  it("객체가 아니면 → 던진다", () => {
    expect(() => parseManifest(null)).toThrow();
  });
});
