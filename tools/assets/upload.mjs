// 올리기: 배포 나무를 공개 자리(events/refresh/)에, 원본 나무를 비공개 자리(events/refresh/source/)에. 버킷에 없는 것만 더한다.
// 덮어쓰거나 지우지 않는다 — 버킷에 버전 관리가 없어 되돌릴 수 없다. 올릴 때마다 "없을 때만 쓰기"(If-None-Match)로 부른다.
// 차례: 계정 확인 → 견주기 → 원본 → 파일 → 목록(목록이 부르는 파일이 모두 올라간 뒤에)
// 사용: node upload.mjs <원본 나무> <배포 나무> [--dry-run]
import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

import { BUNDLES, LIVE, TYPES, filesIn } from "./tree.mjs";

const ACCOUNT = "609124256714";
const PROFILE = "suaci";
const REGION = "ap-northeast-2";
const BUCKET = "suaci-main-mediabucket-qtuvosjyqpbf";
const PREFIX = "events/refresh/";
const IMMUTABLE = "public, max-age=31536000, immutable";
/** 한꺼번에 올리는 수 */
const PARALLEL = 6;

const args = process.argv.slice(2);
const isDry = args.includes("--dry-run");
const [sourceArg, distArg] = args.filter((a) => a !== "--dry-run");
if (!sourceArg || !distArg) fail("사용: node upload.mjs <원본 나무> <배포 나무> [--dry-run]");
const source = path.resolve(sourceArg);
const dist = path.resolve(distArg);

checkAccount();
const there = listBucket();

// ---- 원본: 이름에 해시가 없으니 같은 이름이 있으면 내용까지 본다 ----
const sources = filesIn(source).map((f) => ({ from: path.join(source, f), to: `source/${f}` }));
const changed = sources.filter(({ from, to }) => there.has(to) && there.get(to) !== md5(from));
if (changed.length > 0)
  fail(
    `원본이 버킷에 이미 있는데 내용이 다르다(덮어쓰면 옛 원본을 잃는다):\n${changed.map((c) => `  ${c.to}`).join("\n")}\n` +
      "옛 원본을 s3 안에서 source/before/ 아래로 베껴 둔 뒤 사람이 바꾼다",
  );

// ---- 배포본: 이름이 같으면 같은 내용이다. 코드가 지금 부르는 목록만 올린다 ----
const names = Object.values(JSON.parse(fs.readFileSync(path.join(LIVE, "names.json"), "utf8")));
const files = filesIn(dist)
  .filter((f) => !f.startsWith("manifest/"))
  .map((f) => ({ from: path.join(dist, f), to: f }));
const lists = names.map((f) => ({ from: path.join(dist, f), to: f }));
const ready = new Set([...there.keys(), ...files.map((f) => f.to)]);
for (const bundle of Object.keys(BUNDLES)) {
  const { assets } = JSON.parse(fs.readFileSync(path.join(LIVE, `${bundle}.json`), "utf8"));
  const missing = Object.values(assets).filter((a) => !ready.has(a.file));
  if (missing.length > 0)
    fail(`${bundle} 목록의 파일이 버킷에도 배포 나무에도 없다: ${missing.map((a) => a.file)}`);
}
for (const { to } of [...files, ...lists])
  if (!TYPES[path.extname(to)]) fail(`Content-Type 을 모르는 형식이다: ${to}`);

await putAll("원본", sources, () => []);
await putAll("파일", files, publicHeaders);
await putAll("목록", lists, publicHeaders);

/* ─── 내부 ─────────────────────────── */

// 개인 계정(suaci 프로필)이 아니면 멈춘다
function checkAccount() {
  const { AWS_PROFILE, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY } = process.env;
  if (AWS_PROFILE && AWS_PROFILE !== PROFILE) fail(`AWS_PROFILE 이 ${AWS_PROFILE} 이라 멈춘다`);
  if (AWS_ACCESS_KEY_ID || AWS_SECRET_ACCESS_KEY)
    fail("AWS_ACCESS_KEY_ID/AWS_SECRET_ACCESS_KEY 가 셸에 있다(프로필을 무시한다) — 멈춘다");
  const call = ["sts", "get-caller-identity", "--query", "Account", "--output", "text"];
  const account = execFileSync("aws", [...call, "--profile", PROFILE], { encoding: "utf8" }).trim();
  if (account !== ACCOUNT) fail(`계정이 ${account} — ${ACCOUNT} 이 아니라서 멈춘다`);
}

// 버킷의 우리 자리에 있는 것: 경로 → 내용의 md5(한 번에 올린 파일의 ETag)
function listBucket() {
  const call = ["s3api", "list-objects-v2", "--bucket", BUCKET, "--prefix", PREFIX];
  const query = ["--query", "Contents[].[Key,ETag]", "--output", "json"];
  const text = execFileSync("aws", [...call, ...query, ...where()], {
    encoding: "utf8",
    maxBuffer: 1e8,
  });
  const rows = JSON.parse(text) ?? [];
  return new Map(rows.map(([key, tag]) => [key.slice(PREFIX.length), tag.replaceAll('"', "")]));
}

async function putAll(title, items, headers) {
  const fresh = items.filter(({ to }) => !there.has(to));
  const bytes = fresh.reduce((sum, { from }) => sum + fs.statSync(from).size, 0);
  const size = (bytes / 1e6).toFixed(2);
  const skipped = items.length - fresh.length;
  console.log(`${title}: 더할 것 ${fresh.length}개 ${size}MB · 이미 있는 것 ${skipped}개`);
  if (isDry) return;
  const worker = async () => {
    for (let item = fresh.shift(); item; item = fresh.shift()) await put(item, headers(item));
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
}

async function put({ from, to }, headers) {
  const call = ["s3api", "put-object", "--bucket", BUCKET, "--key", PREFIX + to, "--body", from];
  await promisify(execFile)("aws", [...call, "--if-none-match", "*", ...headers, ...where()]);
  console.log(`  ${to}`);
}

function publicHeaders({ to }) {
  return ["--content-type", TYPES[path.extname(to)], "--cache-control", IMMUTABLE];
}

function where() {
  return ["--profile", PROFILE, "--region", REGION];
}

function md5(file) {
  return createHash("md5").update(fs.readFileSync(file)).digest("hex");
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
