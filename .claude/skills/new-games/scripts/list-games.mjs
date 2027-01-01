// 지금 있는 게임을 모두 적는다: id · 이름 · 어떤 놀이인지(게임 폴더 첫 주석) · 운영에 열렸는지. 새 기획이 겹치는지 견줄 때 읽는다.
// 사용: node list-games.mjs
import fs from "node:fs";
import path from "node:path";

import { ACTIVITIES, fetchOpenGames } from "./shared.mjs";

const open = await fetchOpenGames().catch((err) => {
  console.error(`운영 목록을 읽지 못했다(${err.message}) — 레포에 있는 것만 적는다`);
  return null;
});
const titles = new Map(open?.map((game) => [game.activityId, game.card.title]));
const ids = fs
  .readdirSync(ACTIVITIES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

for (const id of ids) {
  const file = path.join(ACTIVITIES, id, "index.ts");
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  const about = /\/\*\*\s*([\s\S]*?)\s*\*\//.exec(text)?.[1].replace(/\s+/g, " ") ?? "(설명 없음)";
  const state = open === null ? "?" : titles.has(id) ? "운영" : "안 열림";
  console.log(`${id} [${state}] ${about}`);
}
if (open) console.log(`\n운영에 열린 게임 ${open.length}개 · 레포의 폴더 ${ids.length}개`);
