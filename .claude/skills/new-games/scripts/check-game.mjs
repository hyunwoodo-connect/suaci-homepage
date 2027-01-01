// 새 게임이 모든 게임이 지키는 템플릿을 갖췄는지 본다(references/template.md).
// 사용: node check-game.mjs <id> [<id> ...]   — 빠진 것이 있으면 1 로 끝난다
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { ACTIVITIES, ROOT } from "./shared.mjs";

const ids = process.argv.slice(2);
if (ids.length === 0) {
  console.error("사용: node check-game.mjs <id> ...");
  process.exit(2);
}
const read = (file) => {
  const full = path.join(ROOT, file);
  return fs.existsSync(full) ? fs.readFileSync(full, "utf8") : "";
};
const walk = (dir) =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => path.join(entry.parentPath, entry.name))
    : [];
const has = (text, key) => new RegExp(`(^|[\\s{\\[])["']?${key}["']?\\s*[:\\]]`, "m").test(text);

let missingAll = 0;
for (const id of ids) {
  const missing = check(id);
  missingAll += missing.must.length;
  console.log(`${missing.must.length === 0 ? "OK" : "빠짐"} ${id}`);
  for (const line of missing.must) console.log(`  ✗ ${line}`);
  for (const line of missing.look) console.log(`  ? ${line}`);
}
process.exit(missingAll === 0 ? 0 : 1);

// must 는 꼭 고칠 것, look 은 눈으로 확인할 것
function check(id) {
  const must = [],
    look = [];
  const dir = path.join(ACTIVITIES, id),
    shop = path.join(ROOT, "public/events", id);
  const index = read(`src/activities/${id}/index.ts`);
  if (!index) return { must: [`src/activities/${id}/index.ts 가 없다`], look };

  // ---- 게임 폴더 ----
  const files = walk(dir).filter((file) => /\.tsx?$/.test(file));
  const tests = files.filter((file) => file.endsWith(".test.ts"));
  const sources = files.filter((file) => !file.endsWith(".test.ts"));
  if (!/\/\*\*[\s\S]*?\*\//.test(index)) must.push("index.ts 에 어떤 게임인지 적은 주석이 없다");
  if (tests.length === 0) must.push("규칙 테스트가 없다");
  for (const file of sources) {
    const text = fs.readFileSync(file, "utf8"),
      name = path.relative(ROOT, file);
    if (/suaci\.[\w-]+\.(best|muted)/.test(text))
      must.push(`${name}: 최고 기록·소리 끄기를 따로 적는다(틀이 한다)`);
    else if (/localStorage/.test(text)) look.push(`${name}: 기기에 적는 것이 기록이 아닌지 확인`);
    const others = [...text.matchAll(/from "@\/activities\/([a-z0-9-]+)/g)].map((m) => m[1]);
    for (const other of others)
      if (other !== "game" && other !== id) must.push(`${name}: 다른 게임(${other})을 import 한다`);
    for (const word of bareKorean(text)) look.push(`${name}: 세 언어가 아닌 말? "${word}"`);
  }
  const all = sources.map((file) => fs.readFileSync(file, "utf8")).join("\n");
  if (!/extends Play</.test(all))
    look.push("Play 를 물려받지 않는다 — 끝 장면이 남달라서인지 확인");
  if (/CELEBRATE_MS/.test(all)) look.push("연습용 점 게임의 코드가 남아 있는지 확인");

  // ---- 그림과 소리 ----
  const cover = path.join(shop, "cover.webp");
  if (!index.includes(`/events/${id}/cover.webp`))
    must.push("index.ts 의 thumbnail 이 cover.webp 가 아니다");
  if (!fs.existsSync(cover)) must.push("목록 그림 cover.webp 가 없다");
  else {
    const size = webpSize(fs.readFileSync(cover)),
      kilobytes = Math.round(fs.statSync(cover).size / 1024);
    if (size !== "640x640") must.push(`목록 그림이 640x640 이 아니다(${size})`);
    if (kilobytes > 80) look.push(`목록 그림이 크다(${kilobytes}KB)`);
  }
  if (!/picture:/.test(all)) must.push("목표 그림(goal.picture)이 없다");
  const weight = walk(shop).reduce((sum, file) => sum + fs.statSync(file).size, 0) / 1024 / 1024;
  if (weight > 1.5) look.push(`받을 것이 크다(${weight.toFixed(1)}MB, 1.5MB 안쪽으로)`);
  if (!walk(shop).some((file) => /\.(mp3|m4a|ogg)$/.test(file))) must.push("소리가 없다");

  // ---- 공용 파일 ----
  const registry = read("src/activities/games.ts");
  if (!registry.includes(`from "./${id}"`)) must.push("games.ts 에 등록되지 않았다");
  if (!has(read("src/lib/game-titles.ts"), id))
    must.push("game-titles.ts 에 영어·일본어 이름이 없다");
  const mock = read("src/lib/api/mock/events.ts");
  if (!mock.includes(`activityId: "${id}"`)) must.push("mock/events.ts 에 기록이 없다");
  if (!read("src/lib/api/events.test.ts").includes(`"${id}"`))
    must.push("events.test.ts 목록에 없다");

  for (const line of prints(id)) must.push(line);
  return { must, look };
}

// 이 게임을 만들며 더한 무늬가 이름·등급까지 갖췄나. 어느 무늬가 이 게임 것인지는 코드에 없어(서버의 상자 기록) 무늬 모두를 본다
function prints(id) {
  const table =
    /export const PRINTS = \[([\s\S]*?)\]/.exec(read("src/lib/avatar/outfit.ts"))?.[1] ?? "";
  const names = [...table.matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
  const labels = read("src/lib/avatar/closet-labels.ts"),
    rarity = read("src/lib/avatar/rarity.ts");
  const wrong = [];
  // 처음부터 있던 무늬 여섯은 등급이 없다(기본)
  for (const name of names.slice(6)) {
    const count = labels.match(new RegExp(`^\\s*${name}:`, "gm"))?.length ?? 0;
    if (count < 3) wrong.push(`옷 무늬 ${name}: 세 언어 이름이 모자라다(${count}/3)`);
    if (!has(rarity, name)) wrong.push(`옷 무늬 ${name}: rarity.ts 에 등급이 없다`);
  }
  const isNew = !git([
    "ls-tree",
    "-r",
    "--name-only",
    "origin/main",
    `src/activities/${id}/index.ts`,
  ]);
  if (isNew) {
    const before = git(["show", "origin/main:src/lib/avatar/outfit.ts"]);
    if (!names.some((name) => !before.includes(`"${name}"`)))
      wrong.push("이 게임에서만 나오는 옷 무늬를 더하지 않았다(outfit.ts 의 PRINTS)");
  }
  return wrong;
}

function git(args) {
  try {
    return execFileSync("git", args, {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return "";
  }
}

// say({ ko, en, ja })·Words 밖에 적힌 한글 글자열. 오류 글과 주석은 화면에 안 나간다
function bareKorean(text) {
  const code = text
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|\s)\/\/.*$/gm, "")
    .replace(/\bko:\s*(["'`])[\s\S]*?\1/g, "")
    .replace(/(Error|console\.\w+)\([^)]*\)/g, "");
  return [...code.matchAll(/(["'`])([^"'`\n]*[가-힣][^"'`\n]*)\1/g)].map((m) => m[2]).slice(0, 5);
}

// webp 머리에서 크기를 읽는다(VP8·VP8L·VP8X)
function webpSize(bytes) {
  const kind = bytes.toString("latin1", 12, 16);
  if (kind === "VP8 ")
    return `${bytes.readUInt16LE(26) & 0x3fff}x${bytes.readUInt16LE(28) & 0x3fff}`;
  if (kind === "VP8L") {
    const bits = bytes.readUInt32LE(21);
    return `${(bits & 0x3fff) + 1}x${((bits >> 14) & 0x3fff) + 1}`;
  }
  if (kind === "VP8X") return `${bytes.readUIntLE(24, 3) + 1}x${bytes.readUIntLE(27, 3) + 1}`;
  return "알 수 없음";
}
