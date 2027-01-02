import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { categoryOf, hashOf, keyOf } from "../../../../tools/assets/tree.mjs";
import avatar from "./avatar.json";
import NAMES from "./names.json";
import world from "./world.json";

// 레포의 목록 사본이 CDN 의 것과 같은지, 목록이 에셋 나무의 규칙(tools/assets/tree.mjs)대로인지 본다.
// 에셋을 바꿔도 이 파일은 고치지 않는다

interface Entry {
  file: string;
  category: string;
  bytes: number;
  box?: number[];
}

const LISTS: Record<"avatar" | "world", Record<string, Entry>> = {
  avatar: avatar.assets,
  world: world.assets,
};

describe.each(["avatar", "world"] as const)("%s 목록", (bundle) => {
  it("사본의 내용 해시 → 코드가 받는 목록의 이름과 같다", () => {
    const text = fs.readFileSync(path.join(__dirname, `${bundle}.json`), "utf8");
    expect(NAMES[bundle]).toBe(`manifest/${bundle}.${hashOf(text)}.json`);
  });

  it("파일 경로 → 키와 분류가 거기서 나오고, 이름에 내용 해시가 있다", () => {
    for (const [key, { file, category }] of Object.entries(LISTS[bundle])) {
      const [, stem] = /^(.+)\.[0-9a-f]{8}\.\w+$/.exec(file) ?? [];
      expect(stem, key).toBeDefined();
      expect(keyOf(stem)).toBe(key);
      expect(categoryOf(path.posix.dirname(file)), key).toBe(category);
    }
  });

  it("모든 모델 → 배치에 쓸 크기 상자(6개 숫자)가 있다", () => {
    for (const [key, { file, box }] of Object.entries(LISTS[bundle]))
      expect(box?.length, key).toBe(file.endsWith(".glb") ? 6 : undefined);
  });
});

describe("두 목록", () => {
  it("같은 키 → 없다(틈은 둘을 한 목록으로 합쳐 쓴다)", () => {
    expect(Object.keys(avatar.assets).filter((key) => key in world.assets)).toEqual([]);
  });
});
