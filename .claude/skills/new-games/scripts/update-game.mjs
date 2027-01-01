// 이미 열린 게임의 운영 기록을 고친다: 목록 설명·하는 법 한 줄·최소 시간. 놀이를 바꿔 다시 낸 뒤에 쓴다.
// 사용: node update-game.mjs <고칠것.json> [--live]   — json: { id, summary?, live?, minSeconds? }
import { execFileSync } from "node:child_process";
import fs from "node:fs";

import { API, fetchOpenGames } from "./shared.mjs";

const ACCOUNT = "609124256714";
const [file, flag] = process.argv.slice(2);
const isLive = flag === "--live";
if (!file || (flag && !isLive)) stop("사용: node update-game.mjs <고칠것.json> [--live]");

const { id, summary, live, minSeconds } = JSON.parse(fs.readFileSync(file, "utf8"));
if (minSeconds !== undefined && !(Number.isInteger(minSeconds) && minSeconds > 0))
  stop("minSeconds 는 0보다 큰 정수");

const open = await fetchOpenGames();
const game = open.find((row) => row.activityId === id);
if (!game) stop(`${id} 는 운영에 열려 있지 않다`);
console.log(`${game.eventId} · ${game.card.title}`);
if (summary) console.log(`  설명: ${game.card.summary} → ${summary}`);
if (live) console.log(`  하는 법: → ${live}`);
if (minSeconds) console.log(`  최소 시간: ${game.play.minSeconds}초 → ${minSeconds}초`);
if (!isLive) {
  console.log("미리보기다. 운영에 쓰려면 --live 를 붙인다.");
  process.exit(0);
}

// ---- 여기부터 운영에 쓴다 ----
const token = (await call("POST", "/auth/login", credentials())).idToken;
const current = await call("GET", `/admin/events/${game.eventId}`);
// play 는 통째로 바뀐다: 보상 규칙을 잃지 않게 지금 것에 최소 시간만 바꿔 보낸다
const saved = await call("PATCH", `/admin/events/${game.eventId}`, {
  ...(summary && { card: { summary } }),
  ...(live && { copy: { live } }),
  ...(minSeconds && { play: { ...current.play, minSeconds } }),
});
console.log(`고쳤다: ${saved.card.summary} · ${saved.copy.live} · ${saved.play.minSeconds}초`);

/* ─── 내부 ─────────────────────────── */

function stop(reason) {
  console.error(reason);
  process.exit(1);
}

// 관리 툴이 쓰는 서비스 계정. 값은 어디에도 찍지 않는다
function credentials() {
  const { AWS_PROFILE, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY } = process.env;
  if (AWS_PROFILE && AWS_PROFILE !== "suaci")
    stop(`AWS_PROFILE=${AWS_PROFILE} — suaci 가 아니라 멈춘다`);
  if (AWS_ACCESS_KEY_ID || AWS_SECRET_ACCESS_KEY)
    stop("AWS 키가 셸에 있다(프로필을 무시한다) — 멈춘다");
  const account = aws(["sts", "get-caller-identity", "--query", "Account", "--output", "text"]);
  if (account !== ACCOUNT) stop(`AWS 계정이 ${account} — ${ACCOUNT} 이 아니라 멈춘다`);
  const names = ["/suaci/admin/prod/api-email", "/suaci/admin/prod/api-password"];
  const found = JSON.parse(
    aws(["ssm", "get-parameters", "--names", ...names, "--with-decryption", "--output", "json"]),
  ).Parameters;
  const [email, password] = names.map((name) => found.find((row) => row.Name === name)?.Value);
  if (!email || !password) stop("관리 계정을 SSM 에서 찾지 못했다");
  return { email, password };
}

function aws(args) {
  return execFileSync("aws", [...args, "--profile", "suaci", "--region", "ap-northeast-2"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
}

async function call(method, route, body) {
  const headers = { "content-type": "application/json", "x-admin-actor": "new-games" };
  if (route !== "/auth/login") headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${API}${route}`, {
    method,
    headers,
    ...(body && { body: JSON.stringify(body) }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok)
    stop(`${method} ${route} → ${res.status} ${json?.error ?? ""} ${json?.message ?? ""}`);
  return json.data;
}
