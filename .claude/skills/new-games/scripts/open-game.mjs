// 배포된 게임을 운영의 놀거리로 연다(references/release.md). --live 가 없으면 무엇을 할지만 보여 준다.
// 사용: node open-game.mjs <게임.json> [--live]
import { execFileSync } from "node:child_process";
import fs from "node:fs";

import { API, fetchOpenGames, SITE } from "./shared.mjs";

const ACCOUNT = "609124256714";
const [file, flag] = process.argv.slice(2);
const isLive = flag === "--live";
if (!file || (flag && !isLive)) stop("사용: node open-game.mjs <게임.json> [--live]");

const spec = JSON.parse(fs.readFileSync(file, "utf8"));
const { id, title, summary, live, print, minSeconds, like, rank = "seconds", scoreMax } = spec;
const wrong = [
  !/^[a-z0-9][a-z0-9-]{1,31}$/.test(id ?? "") && "id",
  !(title?.length > 0 && title.length <= 30) && "title(30자까지)",
  !summary && "summary",
  !live && "live",
  !/^[a-z0-9_]{1,40}$/.test(print ?? "") && "print",
  !(Number.isInteger(minSeconds) && minSeconds > 0) && "minSeconds",
  !like && "like",
  rank !== "seconds" && rank !== "score" && "rank",
  rank === "score" && !(Number.isInteger(scoreMax) && scoreMax > 0) && "scoreMax",
].filter(Boolean);
if (wrong.length > 0) stop(`잘못된 칸: ${wrong.join(", ")}`);

// ---- 누구나 읽는 것으로 먼저 본다 ----
const open = await fetchOpenGames();
if (open.some((game) => game.slug === id || game.activityId === id))
  stop(`${id} 는 이미 열려 있다`);
const model = open.find((game) => game.activityId === like);
if (!model) stop(`본뜰 게임 ${like} 이 운영에 열려 있지 않다`);
const site = process.env.NEW_GAMES_SITE ?? SITE;
const cover = await fetch(`${site}/events/${id}/cover.webp`, { method: "HEAD" });
const isShipped = cover.ok && cover.headers.get("content-type")?.startsWith("image/");
const eventId = `${id.replaceAll("-", "").slice(0, 30)}01`;
const order = Math.max(...open.map((game) => game.card.order)) + 1;

console.log(`놀거리 ${eventId} · /refresh/${id} · ${title} · ${order}번째`);
console.log(`  ${summary}`);
console.log(
  `  ${rank} 로 겨룸 · ${minSeconds}초보다 빠르면 안 받음 · 보상은 ${like} 와 같게 · 옷 ${print}`,
);
console.log(`  홈페이지에 나갔나: ${isShipped ? "예" : "아니요"}`);
if (!isLive) {
  console.log("미리 보기다. 바뀐 것은 없다. 열려면 --live");
  process.exit(0);
}
if (!isShipped) stop("홈페이지에 아직 이 게임이 없다 — 배포가 끝난 뒤에 연다");

// ---- 여기부터 운영에 쓴다 ----
const token = (await call("POST", "/auth/login", credentials())).idToken;
const source = await call("GET", `/admin/events/${model.eventId}`);
const wardrobe = await call("GET", "/admin/refresh/wardrobe");
const pool = source.play?.boxes?.pool ?? [];
const theirs = pool.filter((slot) => slot.kind === "item").map((slot) => slot.item);
// 본뜬 게임의 전용 옷: 잠긴 옷 목록에서 받는 곳이 그 게임인 것
const own = wardrobe.items.find(
  (item) => item.source === model.card.title && theirs.includes(item.item),
);
if (!own)
  stop(
    `${like} 의 전용 옷을 상자와 잠긴 옷에서 찾지 못했다 — 다른 게임을 본뜨거나 관리 툴에서 만든다`,
  );

// 옷을 먼저 잠근다: 기록이 먼저 열리면 그 사이 누구나 입을 수 있다
const locked = wardrobe.items.find((item) => item.item === print);
if (locked && locked.source !== title) stop(`옷 ${print} 는 이미 '${locked.source}' 의 것이다`);
if (!locked) {
  const added = { item: print, source: title, ...(own.price && { price: own.price }) };
  await call("PUT", "/admin/refresh/wardrobe", { items: [...wardrobe.items, added] });
  console.log(`잠긴 옷에 ${print} 를 더했다(${own.price ?? "안 팖"})`);
}
const made = await call("POST", "/admin/events", {
  eventId,
  slug: id,
  activityId: id,
  visibility: "public",
  startAt: Date.now(),
  card: { title, summary, order },
  copy: { upcoming: "곧 문을 열어요.", live, ended: "이벤트가 끝났어요." },
  ...(source.locales && { locales: source.locales }),
  play: {
    minSeconds,
    rank,
    ...(rank === "score" && { scoreMax }),
    points: source.play.points,
    boxes: {
      count: source.play.boxes.count,
      pool: pool.map((slot) => (slot.item === own.item ? { ...slot, item: print } : slot)),
    },
  },
});
console.log(`열었다: ${site}/refresh/${made.slug}`);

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
  const [email, password] = names.map((name) => found.find((one) => one.Name === name)?.Value);
  if (!email || !password) stop("서비스 계정을 SSM 에서 읽지 못했다");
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
