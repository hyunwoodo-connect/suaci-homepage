// 게임을 실제 손길로 놀며 사진을 찍는다(폰 크기, 처음 온 손님). 디렉터와 제작자가 같이 쓴다.
// 사용: node play.mjs <id> --out <폴더> [--steps <손.mjs>] [--size 390x844] [--body a|b] [--look '{"hat":"sun_hat"}'] [--lang en-US] [--reduce] [--gray]
//
// 손.mjs 는 놀 차례를 적는다. 없으면 첫 10초만 찍는다:
//   export default async ({ page, wait, tap, drag, hold, circle, during, shot, burst, zoom, probe }) => {
//     await hold(195, 600, 800);              // 꾹
//     await drag([195, 600], [320, 600], 300); // 끌기(걸리는 ms)
//     await burst("성공", 6, 50);              // 50ms 마다 여섯 장
//     await zoom("손", 195, 430, 160);         // 그 자리 둘레 160px 를 3배로
//     await during("돌리기", () => circle(195, 600, 70, { turns: 3, ms: 2400 }), 10, 120); // 손을 움직이는 동안 찍기
//   };
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const { values: opts, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: "string" },
    steps: { type: "string" },
    size: { type: "string", default: "390x844" },
    body: { type: "string", default: "a" },
    look: { type: "string", default: "{}" },
    lang: { type: "string", default: "ko-KR" },
    reduce: { type: "boolean", default: false },
    gray: { type: "boolean", default: false },
    base: { type: "string", default: "http://localhost:3000" },
  },
});
const [id] = positionals;
if (!id || !opts.out) {
  console.error("사용: node play.mjs <id> --out <폴더> [--steps 손.mjs] [--size 390x844] ...");
  process.exit(2);
}

// 레포의 의존성에 넣지 않는다 — 이 도구만 쓰고, 크롬은 기계에 깔린 것을 쓴다
const TOOLS = path.join(os.homedir(), ".cache/suaci-new-games");
let chromium;
try {
  ({ chromium } = createRequire(path.join(TOOLS, "index.js"))("playwright-core"));
} catch {
  console.error(`playwright-core 가 없다. 한 번만: npm i --prefix ${TOOLS} playwright-core`);
  process.exit(2);
}

const [width, height] = opts.size.split("x").map(Number);
// 지난번 사진이 섞이면 묶음이 거짓말을 한다
if (fs.existsSync(opts.out) && fs.readdirSync(opts.out).length > 0) {
  console.error(`${opts.out} 가 비어 있지 않다 — 새 폴더를 준다`);
  process.exit(2);
}
fs.mkdirSync(opts.out, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"],
});
const context = await browser.newContext({
  viewport: { width, height },
  deviceScaleFactor: 3,
  hasTouch: true,
  isMobile: true,
  locale: opts.lang,
  reducedMotion: opts.reduce ? "reduce" : "no-preference",
});
const look = { ...JSON.parse(opts.look), body: opts.body };
await context.addInitScript(
  (record) => {
    localStorage.setItem("suaci.avatar", JSON.stringify(record));
  },
  { v: 1, look, dressed: true },
);
// 그림 사이가 벌어진 시간을 모은다(끊김). 탭이 처음 뜨는 동안은 START 뒤에 비운다
await context.addInitScript(() => {
  window.__gaps = [];
  let last = 0;
  const tick = (now) => {
    if (last) window.__gaps.push(now - last);
    last = now;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (err) => errors.push(err.message));
page.on("console", (message) => message.type() === "error" && errors.push(message.text()));

const touch = await context.newCDPSession(page);
const send = (type, points) =>
  touch.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y]) => ({ x, y })) });
const wait = (ms) => page.waitForTimeout(ms);
let count = 0;
const save = async (name, options) => {
  count += 1;
  const file = path.join(opts.out, `${String(count).padStart(3, "0")}-${name}.png`);
  await page.screenshot({ path: file, scale: "css", ...options });
  return file;
};
const hands = {
  page,
  wait,
  /** 누른 채로 두거나(down) 옮기거나(move) 뗀다(up) — 아래 손짓으로 안 되는 것에 */
  down: (x, y) => send("touchStart", [[x, y]]),
  move: (x, y) => send("touchMove", [[x, y]]),
  up: () => send("touchEnd", []),
  tap: async (x, y) => hands.hold(x, y, 40),
  hold: async (x, y, ms) => {
    await hands.down(x, y);
    await wait(ms);
    await hands.up();
  },
  drag: async (from, to, ms = 250) => {
    const steps = Math.max(4, Math.round(ms / 16));
    await hands.down(...from);
    for (let i = 1; i <= steps; i += 1) {
      const ratio = i / steps;
      await hands.move(from[0] + (to[0] - from[0]) * ratio, from[1] + (to[1] - from[1]) * ratio);
      await wait(ms / steps);
    }
    await hands.up();
  },
  /** 원 그리기. turns 가 음수면 왼쪽(시계 반대)으로 돈다 */
  circle: async (x, y, radius, { turns = 1, ms = 800 } = {}) => {
    const steps = Math.max(12, Math.round(ms / 16));
    await hands.down(x + radius, y);
    for (let i = 1; i <= steps; i += 1) {
      const angle = (i / steps) * turns * Math.PI * 2;
      await hands.move(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
      await wait(ms / steps);
    }
    await hands.up();
  },
  /** 손을 움직이는 동안 이어 찍는다 */
  during: (name, action, many = 6, gap = 80) =>
    Promise.all([action(), hands.burst(name, many, gap)]),
  shot: (name = "shot") => save(name),
  burst: async (name, many = 5, gap = 50) => {
    for (let i = 0; i < many; i += 1) {
      await save(`${name}-${i}`);
      await wait(gap);
    }
  },
  /** 그 자리 둘레를 3배로 — 손과 물건이 닿는 데를 볼 때 */
  zoom: (name, x, y, span = 160) => {
    const left = Math.max(0, Math.min(width - span, x - span / 2)),
      top = Math.max(0, Math.min(height - span, y - span / 2));
    return save(`zoom-${name}`, {
      scale: "device",
      clip: { x: left, y: top, width: Math.min(span, width), height: Math.min(span, height) },
    });
  },
  /** 게임이 개발 빌드에서 열어 둔 창구(window.__<id>)에서 값을 읽는다. 함수는 페이지 안에서 돈다 */
  probe: (read) =>
    page.evaluate(
      ([name, body]) => {
        const open = window[name];
        return open ? new Function("game", `return (${body})(game)`)(open()) : null;
      },
      [`__${id.replaceAll("-", "_")}`, String(read)],
    ),
};

let failed = null;
try {
  await page.goto(`${opts.base}/refresh/${id}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  const start = page.locator("button:enabled", { hasText: /START|시작/ }).first();
  await start.waitFor({ timeout: 60_000 });
  await hands.shot("intro");
  if (opts.gray)
    await touch.send("Emulation.setEmulatedVisionDeficiency", { type: "achromatopsia" });
  await start.tap();
  await wait(300);
  await page.evaluate(() => (window.__gaps.length = 0));
  if (opts.steps) {
    const { default: play } = await import(pathToFileURL(path.resolve(opts.steps)));
    await play(hands);
  } else {
    for (const at of [0, 2, 5, 10]) {
      await wait(at === 0 ? 0 : at === 2 ? 2000 : at === 5 ? 3000 : 5000);
      await hands.shot(`${at}s`);
    }
  }
  await hands.shot("last");
} catch (err) {
  failed = err.message.split("\n")[0];
  await hands.shot("error").catch(() => {});
}
const bests = await page.evaluate(() => localStorage.getItem("suaci.plays")).catch(() => null);
const gaps = (await page.evaluate(() => window.__gaps).catch(() => [])).sort((a, b) => a - b);
await browser.close();
const sheet = makeSheet();
const report = {
  id,
  size: opts.size,
  shots: count,
  sheet,
  // 사진을 찍는 동안은 그림이 밀린다. 끊김만 볼 때는 사진 없이 논다
  frames: { middle: round(gaps[gaps.length >> 1]), slow: gaps.filter((gap) => gap > 34).length },
  clears: bests,
  errors: errors.slice(0, 5),
  failed,
};
console.log(JSON.stringify(report, null, 2));
process.exit(failed ? 1 : 0);

function round(value) {
  return value === undefined ? null : Math.round(value * 10) / 10;
}

// 찍은 차례대로 한 장에 묶는다(확대 사진은 빼고). 한 장씩 여는 것보다 흐름이 잘 보인다
function makeSheet() {
  const shots = fs.readdirSync(opts.out).filter((name) => /^\d{3}-(?!zoom-).*\.png$/.test(name));
  const list = path.join(opts.out, "sheet.txt"),
    file = path.join(opts.out, "sheet.png");
  const lines = shots
    .sort()
    .slice(0, 40)
    .map((name) => `file '${name}'\nduration 1`);
  fs.writeFileSync(list, lines.join("\n"));
  const rows = Math.ceil(lines.length / 8);
  const made = spawnSync("ffmpeg", [
    ...["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list],
    ...["-vf", `fps=1,scale=240:-1,tile=8x${rows}:padding=4`, "-frames:v", "1", file],
  ]);
  fs.rmSync(list);
  return made.status === 0 ? file : null;
}
