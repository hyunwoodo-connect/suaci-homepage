import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { assetKeyOf, dollKey } from "@/lib/avatar/asset-keys";
import { ITEMS } from "@/lib/avatar/items";
import { AVATAR_BODY, AVATAR_BODY_B, AVATAR_COMPANION, BODIES, PARTS } from "@/lib/avatar/parts";

import { MAPS } from "../game/maps";
import { CATALOG, RETIRED } from "../tools/catalog.mjs";
import { TEUM_BUNDLE } from "./config";
import manifestJson from "./manifest.v4r10.json";
import {
  BIG_FLOWERS,
  CREATURES,
  MODEL_STRIPES,
  MODEL_TINT,
  SCULPTURES,
  TREE_CROWN_BASE,
} from "./settings";

// 배포본 manifest(v4r10 사본)와 분류표·코드가 서로 맞는지 본다

/** 올라가 있지만 일부러 받지 않는 에셋과 그 까닭 */
const INTENTIONALLY_UNUSED: Record<string, string> = {
  ferris:
    "관람차 자리는 이 키가 있는지만 보고, 모양은 받침(ferris_stand)과 바퀴(ferris_wheel)로 따로 세운다",
  lime_half: "라임 반쪽은 놓는 자리가 없다(빛나는 라임 규칙에만 이름이 있다)",
  snd_stamp: "도장 소리 — 이 소리를 내는 놀이가 없다",
  snd_open: "상자 여는 소리 — 이 소리를 내는 놀이가 없다",
  snd_blank: "꽝 소리 — 이 소리를 내는 놀이가 없다",
  snd_wind: "바람 반복음은 '숨소리 같다'는 지적으로 꺼 두었다",
  print_leaf: "열지 않은 게임의 옷 무늬 — 지금 쓰는 게임이 없다",
};

const assets: Record<string, { category: string; box?: number[] }> = manifestJson.assets;
/** 모델이 아닌 것(하늘 그림·소리·옷 무늬·옷장 칸 그림) — 크기 상자가 없다 */
const isModel = (key: string, category: string) =>
  category !== "sky" && !category.startsWith("audio/") && !CATALOG[key]?.image;
const GAME_DIR = path.resolve(__dirname, "../game");

describe("manifest 사본", () => {
  it("버전 → 게임이 받는 버전과 같다", () => {
    expect(manifestJson.version).toBe(TEUM_BUNDLE.version);
  });

  it("하늘 말고 모든 키 → 분류표에 같은 분류로 있다", () => {
    const models = Object.entries(assets).filter(([, a]) => a.category !== "sky");
    for (const [k, a] of models) expect(CATALOG[k]?.cat, k).toBe(a.category);
  });

  it("분류표의 모든 키 → manifest 에 있고, 쓰지 않는 옛 에셋은 없다", () => {
    for (const k of Object.keys(CATALOG)) expect(assets[k], k).toBeDefined();
    for (const k of RETIRED) expect(assets[k], k).toBeUndefined();
  });

  it("모든 모델 → 배치에 쓸 크기 상자(6개 숫자)가 있다", () => {
    for (const [k, a] of Object.entries(assets)) {
      if (!isModel(k, a.category)) continue;
      expect(a.box?.length, k).toBe(6);
    }
  });
});

describe("코드가 쓰는 에셋 키", () => {
  const used = referencedKeys();

  it("코드가 쓰는 키 → 모두 manifest 에 있다", () => {
    const missing = [...used].filter((k) => !Object.hasOwn(assets, k));
    expect(missing).toEqual([]);
  });

  it("manifest 의 키 → 코드가 쓰거나 일부러 받지 않는 것(까닭 있음)", () => {
    const unused = Object.keys(assets).filter(
      (k) => !used.has(k) && assets[k].category !== "sky" && !INTENTIONALLY_UNUSED[k],
    );
    expect(unused).toEqual([]);
  });

  it("일부러 받지 않는 키 → 정말로 코드가 받지 않는다", () => {
    for (const k of Object.keys(INTENTIONALLY_UNUSED)) expect(used.has(k), k).toBe(false);
  });
});

describe("아이템 표", () => {
  it("아이템의 종류 → 에셋의 분류와 같다(부품의 모델은 avatar/<칸>, 무늬는 avatar/prints)", () => {
    for (const [id, { kind }] of Object.entries(ITEMS)) {
      const isPrint = kind === "print",
        key = assetKeyOf(id, isPrint ? "picture" : "model");
      expect(assets[key]?.category, id).toBe(isPrint ? "avatar/prints" : `avatar/${kind}`);
    }
  });
});

/* ─── 내부 ─────────────────────────── */

// 설정 표·지도(모든 지도의 자리표·브랜드 오브젝트)·코드의 호출(fit·inst·crit 등에 글자 그대로 넘긴 키)에서 모은다
function referencedKeys(): Set<string> {
  const maps = Object.values(MAPS);
  const keys = new Set<string>([
    AVATAR_BODY,
    AVATAR_BODY_B,
    AVATAR_COMPANION,
    ...BODIES.map(dollKey),
    ...Object.keys(PARTS).map((id) => assetKeyOf(id, "model")),
    ...Object.keys(ITEMS).map((id) => assetKeyOf(id, "picture")),
    ...Object.keys(CREATURES),
    ...Object.keys(SCULPTURES),
    ...Object.keys(TREE_CROWN_BASE),
    ...BIG_FLOWERS,
    ...Object.keys(MODEL_STRIPES),
    ...maps.flatMap((m) => m.layout.site.map((s) => s.k)).filter((k) => k !== "ferris"),
    ...maps.flatMap((m) => m.layout.tree.map((t) => t.t)),
    ...maps.flatMap((m) => m.brand.objects.map((b) => b.key)),
  ]);
  // 소리 표(assets/settings 의 소리 규칙)에 글자 그대로 적은 소리 키(snd_…)
  const settingsText = fs.readFileSync(path.join(__dirname, "settings.ts"), "utf8");
  for (const m of settingsText.matchAll(/"(snd_\w+)"/g)) keys.add(m[1]);
  // 모델 창구(models.fit·inst·batch·has·when·swapWhenReady·motionOf)와 장소 모델(placeModel)에 글자 그대로 넘긴 키.
  // 생물은 설정 표(CREATURES)의 키가 곧 에셋 키다
  const CALL =
    /\bmodels\.(?:fit|inst|batch|has|when|swapWhenReady|motionOf)\(\s*"(\w+)"|placeModel\(\d+,\s*"(\w+)"/g;
  for (const file of sourceFiles(GAME_DIR)) {
    const text = fs.readFileSync(file, "utf8");
    for (const m of text.matchAll(CALL)) keys.add(m[1] ?? m[2]);
  }
  // 색조 표의 키도 실제 에셋이어야 한다(오타면 색이 안 입혀진다)
  for (const k of Object.keys(MODEL_TINT)) keys.add(k);
  return keys;
}

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(e.name) && !e.name.endsWith(".test.ts") ? [full] : [];
  });
}
