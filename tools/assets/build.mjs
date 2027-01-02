// 원본 나무 → 배포 나무. 모델은 줄이고 누르고(model.mjs), png 는 webp 로, 나머지(소리·webp·jpg)는 그대로 싣는다.
// 파일마다 이름에 내용 해시가 붙는다: 원본이 그대로면 이름도 그대로라 다시 올리거나 다시 받지 않는다.
//
// 사용: node build.mjs <원본 나무> <배포 나무> [--all]
//   원본 나무에는 바꾸거나 더하는 파일만 있으면 된다 — 나머지는 레포의 목록(src/lib/asset-kit/live)에 있는 것을 그대로 잇는다.
//   --all: 원본 나무가 전부다. 나무에 없는 키는 목록에서 빠진다(에셋을 뺄 때)
// 레포의 목록 사본과 names.json 도 고쳐 쓴다 → 다음은 upload.mjs, 로컬에서 먼저 보려면 serve.mjs
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

import { boxOf } from "./bounds.mjs";
import { buildModel } from "./model.mjs";
import { recipeOf } from "./recipe.mjs";
import {
  BUNDLES,
  LIVE,
  MATERIALS,
  TYPES,
  categoryOf,
  filesIn,
  hashOf,
  keyOf,
  liveAssets,
  manifestText,
} from "./tree.mjs";

const args = process.argv.slice(2);
const isWhole = args.includes("--all");
const [sourceArg, distArg] = args.filter((a) => a !== "--all");
if (!sourceArg || !distArg) fail("사용: node build.mjs <원본 나무> <배포 나무> [--all]");
const source = path.resolve(sourceArg);
const dist = path.resolve(distArg);

const files = filesIn(source).filter((f) => !f.startsWith(`${MATERIALS}/`));
if (files.length === 0) fail(`${source} 에 실을 것이 없다`);
const built = {};
for (const file of files) {
  const { key, bundle, entry } = await buildOne(file);
  built[bundle] ??= {};
  const twin = Object.values(built).find((assets) => assets[key]);
  if (twin) fail(`키 ${key} 가 둘이다: ${twin[key].file}, ${entry.file}`);
  built[bundle][key] = entry;
  console.log(`${key} → ${entry.file} (${Math.round(entry.bytes / 1000)}KB)`);
}

const names = {};
for (const bundle of Object.keys(BUNDLES)) {
  const assets = { ...(isWhole ? {} : liveAssets(bundle)), ...built[bundle] };
  const text = manifestText(assets);
  names[bundle] = `manifest/${bundle}.${hashOf(text)}.json`;
  write(path.join(dist, names[bundle]), text);
  write(path.join(LIVE, `${bundle}.json`), text);
  const bytes = Object.values(assets).reduce((sum, a) => sum + a.bytes, 0);
  const total = (bytes / 1e6).toFixed(2);
  console.log(`${bundle}: ${Object.keys(assets).length}개 ${total}MB → ${names[bundle]}`);
}
write(path.join(LIVE, "names.json"), `${JSON.stringify(names, null, 2)}\n`);

/* ─── 내부 ─────────────────────────── */

// 파일 하나를 배포 나무에 쓰고 목록의 한 줄을 만든다
async function buildOne(file) {
  const ext = path.posix.extname(file);
  const stem = file.slice(0, -ext.length);
  const folder = path.posix.dirname(file);
  const key = keyOf(stem);
  const top = file.split("/")[0];
  const bundle = Object.keys(BUNDLES).find((name) => BUNDLES[name].includes(top));
  if (!bundle) fail(`맨 위 폴더가 avatar·world·audio 가 아니다: ${file}`);
  const from = path.join(source, file);
  const raw = fs.readFileSync(from);
  const facts = { category: categoryOf(folder) };
  let bytes = raw;
  let outExt = ext;
  if (ext === ".glb") {
    const model = await buildModel(raw, recipeOf(folder, key));
    bytes = model.bytes;
    facts.tris = model.tris;
    // 게임은 모델을 받기 전에 이 상자로 자리를 잡는다 — 줄이기 전 원본의 상자다
    facts.box = boxOf(from);
    if (model.skinned) facts.skinned = true;
  } else if (ext === ".png") {
    bytes = await sharp(raw).webp({ quality: 82 }).toBuffer();
    outExt = ".webp";
  } else if (!TYPES[ext] || ext === ".json") fail(`싣지 않는 형식이다: ${file}`);
  const to = `${stem}.${hashOf(bytes)}${outExt}`;
  write(path.join(dist, to), bytes);
  const { category, ...rest } = facts;
  return { key, bundle, entry: { file: to, category, bytes: bytes.length, ...rest } };
}

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
