// 새 게임의 뼈대를 만든다: tools/game-template 을 src/activities/<id>/ 로 옮기고 games.ts 에 한 줄을 더한다.
// 사용: pnpm new:game <id> [화면에 보일 이름]   — id 는 영어 소문자·숫자·하이픈 2~32자(놀거리 기록의 게임 ID 와 같은 값)
import fs from "node:fs";
import path from "node:path";

const [id, title = id] = process.argv.slice(2);
if (!id || !/^[a-z0-9][a-z0-9-]{1,31}$/.test(id)) {
  console.error("사용: pnpm new:game <id> [이름] — id 는 영어 소문자·숫자·하이픈 2~32자");
  process.exit(1);
}
const root = path.resolve(import.meta.dirname, "..");
const from = path.join(root, "tools/game-template");
const to = path.join(root, "src/activities", id);
const registry = path.join(root, "src/activities/games.ts");
if (fs.existsSync(to) || fs.existsSync(`${to}.ts`)) {
  console.error(`이미 있다: src/activities/${id}`);
  process.exit(1);
}
const constName = id.toUpperCase().replaceAll("-", "_");
const safeConst = /^[0-9]/.test(constName) ? `GAME_${constName}` : constName;

for (const file of ["index.ts", "game/index.ts"]) {
  const text = fs
    .readFileSync(path.join(from, file), "utf8")
    .replaceAll("__ID__", id)
    .replaceAll("__CONST__", safeConst)
    .replaceAll("__TITLE__", title);
  const target = path.join(to, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, text);
}

let source = fs.readFileSync(registry, "utf8");
const lastImport = source.lastIndexOf("import { ");
const lineEnd = source.indexOf("\n", lastImport);
source = `${source.slice(0, lineEnd + 1)}import { ${safeConst} } from "./${id}";\n${source.slice(lineEnd + 1)}`;
const table = /const GAMES: Record<string, GameModule> = \{([^}]*)\};/;
if (!table.test(source)) {
  console.error("games.ts 의 GAMES 표를 찾지 못했다 — 손으로 한 줄 더한다");
  process.exit(1);
}
source = source.replace(table, (_, inside) => {
  const entries = inside.trim().replace(/,$/, "");
  return `const GAMES: Record<string, GameModule> = { ${entries}, [${safeConst}.id]: ${safeConst} };`;
});
fs.writeFileSync(registry, source);

console.log(`만들었다: src/activities/${id}/ (index.ts · game/index.ts), games.ts 에 한 줄`);
console.log(
  `다음: pnpm format → 관리 툴에서 놀거리를 만든다(게임 ID = ${id}) → /refresh/<주소> 에서 본다. 약속은 docs/game-contract.md`,
);
