// 이 폴더의 도구들이 같이 쓰는 것
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

/** suaci-homepage 의 뿌리 */
export const ROOT = path.resolve(import.meta.dirname, "../../../..");
export const ACTIVITIES = path.join(ROOT, "src/activities");
export const SITE = "https://takesuaci.com";
/** 운영 백엔드. 시험할 때만 환경 변수로 바꾼다 */
export const API = (
  process.env.NEW_GAMES_API ?? "https://nnt9juu5rd.execute-api.ap-northeast-2.amazonaws.com/Prod"
).replace(/\/+$/, "");

/** 손님에게 열린 놀거리(누구나 읽는 목록) */
export async function fetchOpenGames() {
  const res = await fetch(`${API}/events`, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`GET /events ${res.status}`);
  return (await res.json()).data;
}

// 레포의 의존성에 넣지 않는다 — 이 도구들만 쓰고, 크롬은 기계에 깔린 것을 쓴다
const TOOLS = path.join(os.homedir(), ".cache/suaci-new-games");

// playwright 의 크롬. 없으면 까는 법을 알리고 끝낸다
function loadChromium() {
  try {
    return createRequire(path.join(TOOLS, "index.js"))("playwright-core").chromium;
  } catch {
    console.error(`playwright-core 가 없다. 한 번만: npm i --prefix ${TOOLS} playwright-core`);
    process.exit(2);
  }
}

/** 사진 찍는 크롬. 에셋 CDN 은 3000번 포트에만 열려 있어, 옛 판과 견주려고 다른 포트를 볼 때만 이 창의 출처 검사를 끈다 */
export function launch(base) {
  const isOtherPort = /localhost:(?!3000)/.test(base),
    extra = isOtherPort ? ["--disable-web-security"] : [];
  return loadChromium().launch({
    channel: "chrome",
    headless: true,
    args: ["--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio", ...extra],
  });
}

/** PC 크기인가 — globals.css 의 pc 와 같은 잣대 */
export function isPcSize(width, height) {
  return width >= 1024 && height >= 600;
}

/** 그 크기의 기계: PC 는 마우스, 그보다 작으면 손가락. PC 를 손가락으로 놀면 마우스로만 나는 흠을 못 본다 */
export function deviceFor(width, height) {
  const isPc = isPcSize(width, height);
  return {
    viewport: { width, height },
    deviceScaleFactor: isPc ? 1 : 3,
    hasTouch: !isPc,
    isMobile: !isPc,
  };
}

/** 찍은 차례대로 한 장에 묶는다(확대 사진은 빼고). 크기가 섞여 있어도 된다. 한 장씩 여는 것보다 흐름이 잘 보인다 */
export function makeSheet(out, across = 8, wide = 240) {
  const shots = fs
    .readdirSync(out)
    .filter((name) => /^\d{3}-(?!zoom-).*\.png$/.test(name))
    .sort()
    .slice(0, 40);
  if (shots.length === 0) return null;
  const file = path.join(out, "sheet.png"),
    sizes = shots.map((name) => pngSize(path.join(out, name))),
    tall = Math.ceil(
      Math.max(
        ...sizes.map(([w, h]) => Math.min(wide * (across === 8 ? 2.2 : 1.1), (wide * h) / w)),
      ),
    ),
    fit = `scale=${wide}:${tall}:force_original_aspect_ratio=decrease,pad=${wide}:${tall}:(ow-iw)/2:0:gray,setsar=1`,
    cells = shots.map((_, i) => `[${i}:v]${fit}[c${i}]`).join(";"),
    names = shots.map((_, i) => `[c${i}]`).join(""),
    rows = Math.ceil(shots.length / across);
  const made = spawnSync("ffmpeg", [
    ...["-y", "-loglevel", "error", ...shots.flatMap((name) => ["-i", path.join(out, name)])],
    "-filter_complex",
    `${cells};${names}concat=n=${shots.length}:v=1:a=0,tile=${across}x${rows}:padding=4`,
    ...["-frames:v", "1", file],
  ]);
  return made.status === 0 ? file : null;
}

// PNG 머리에서 크기를 읽는다
function pngSize(file) {
  const head = fs.readFileSync(file).subarray(16, 24);
  return [head.readUInt32BE(0), head.readUInt32BE(4)];
}
