// 에셋 나무의 규칙: 폴더가 분류이고, 파일 이름이 에셋 이름이다. 원본 나무와 배포 나무가 같은 모양이고 배포 쪽만 이름에 내용 해시가 붙는다.
//   avatar/<종류>/<이름>.glb|webp · world/<분류>/<이름>.glb|jpg|webp · audio/bgm|sfx/<이름>.mp3
// 코드가 쓰는 키는 경로에서 나온다(keyOf) — 에셋을 더할 때 따로 적는 분류표는 없다.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/** 묶음과 거기 드는 맨 위 폴더. 묶음마다 목록(manifest)이 하나다 */
export const BUNDLES = { avatar: ["avatar"], world: ["world", "audio"] };

/** 원본 나무에서 싣지 않는 폴더: 뼈대를 입히거나 돌려 놓기 전의 모델처럼, 싣는 원본을 만든 재료 */
export const MATERIALS = "before";

/** 올리는 형식과 Content-Type. 여기 없는 형식은 싣지 않는다 */
export const TYPES = {
  ".glb": "model/gltf-binary",
  ".json": "application/json",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg",
  ".webm": "audio/webm",
};

/** 지금 쓰는 목록의 사본과 목록 파일의 이름(names.json)이 있는 곳. 코드와 테스트가 이것을 본다 — build 가 쓴다 */
export const LIVE = path.resolve(import.meta.dirname, "../../src/lib/asset-kit/live");

// 폴더에 이미 적힌 것을 파일 이름에서 되풀이하지 않으려고 키의 앞 글자를 뗀 폴더
const KEY_PREFIX = {
  "avatar/print": "print_",
  "avatar/thumb": "thumb_",
  "audio/bgm": "snd_",
  "audio/sfx": "snd_",
};
// 이름과 키가 다른 것
const KEY_OF_NAME = {
  "avatar/body/a": "SUACI_AV",
  "avatar/body/b": "body_b",
  "world/sky/sky": "SUACI_SKY",
};

/** 내용 해시: 이름에 붙는 여덟 자 */
export const hashOf = (bytes) => createHash("sha256").update(bytes).digest("hex").slice(0, 8);

/** 경로(확장자 없이) → 코드가 쓰는 에셋 키 */
export const keyOf = (stem) => {
  const folder = path.posix.dirname(stem);
  return KEY_OF_NAME[stem] ?? (KEY_PREFIX[folder] ?? "") + path.posix.basename(stem);
};

/** 폴더 → 목록에 적는 분류. 세상 것은 world/ 를 뗀 이름(creatures/common)이다 */
export const categoryOf = (folder) => folder.replace(/^world\//, "");

/** 폴더 안 모든 파일의 상대 경로(차례가 늘 같다) */
export const filesIn = (root) =>
  fs
    .readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && !e.name.startsWith("."))
    .map((e) => path.relative(root, path.join(e.parentPath, e.name)).split(path.sep).join("/"))
    .sort();

/** 목록의 글: 에셋 하나가 한 줄이라 무엇이 바뀌었는지 diff 로 보인다 */
export const manifestText = (assets) => {
  const lines = Object.keys(assets)
    .sort()
    .map((key) => `${JSON.stringify(key)}: ${JSON.stringify(assets[key])}`);
  return `{"assets": {\n${lines.join(",\n")}\n}}\n`;
};

/** 레포에 있는 묶음의 목록(아직 없으면 빈 목록) */
export const liveAssets = (bundle) => {
  const file = path.join(LIVE, `${bundle}.json`);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")).assets : {};
};
