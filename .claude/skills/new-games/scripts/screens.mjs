// 게임 하나를 화면 크기 일곱에서 열어 시작 화면과 노는 화면을 찍고, 잴 수 있는 어긋남을 찾는다.
// 사용: node screens.mjs <id> --out <빈 폴더> [--base http://localhost:3000]   — 어긋난 것이 있으면 1 로 끝난다
//
// 재는 것만 잡는다. 주인공이 너무 크거나, 세트의 끝이 보이거나, 안내가 얼굴을 덮는 것은 sheet.png 를 눈으로 봐야 안다.
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

import { deviceFor, launch, makeSheet } from "./shared.mjs";

const SIZES = [
  ["작은 폰", 360, 640],
  ["폰", 390, 844],
  ["눕힌 폰", 844, 390],
  ["태블릿", 768, 1024],
  ["작은 노트북", 1280, 720],
  ["PC", 1440, 900],
  ["큰 모니터", 1920, 1080],
];
/** 가장 크게 입은 차림 — 기본 차림으로만 보면 머리와 소매가 놀이판을 덮는 것을 놓친다(뽁뽁이가 그랬다) */
const BIG = { suit: "suit_cloud", hat: "winged_crown", hair: "hair_twin" };
const BIG_SIZES = [
  ["큰 차림 폰", 390, 844],
  ["큰 차림 눕힌 폰", 844, 390],
  ["큰 차림 PC", 1440, 900],
];
/** 노는 화면은 START 뒤 이만큼 지나 찍는다(ms) — 조작 안내와 손 그림이 떠 있는 때 */
const LOOK_AT = 3500;
/** 한쪽이 이만큼(높이의 비율) 이어서 비면 눈으로 보라고 알린다 — 오너가 "이상하다"고 한 화면들이 0.4~0.8 이었다 */
const EMPTY = 0.36;

const { values: opts, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: "string" },
    base: { type: "string", default: "http://localhost:3000" },
  },
});
const [id] = positionals;
if (!id || !opts.out) {
  console.error("사용: node screens.mjs <id> --out <빈 폴더>");
  process.exit(2);
}
if (fs.existsSync(opts.out) && fs.readdirSync(opts.out).length > 0) {
  console.error(`${opts.out} 가 비어 있지 않다 — 새 폴더를 준다`);
  process.exit(2);
}
fs.mkdirSync(opts.out, { recursive: true });

const browser = await launch(opts.base);
const wrong = [],
  look = [];
let count = 0;
try {
  // 창 둘을 나란히 — 하나씩 열면 1분이 넘는다
  const jobs = [
    ...SIZES.map((size) => () => visit(...size, {})),
    ...BIG_SIZES.map((size) => () => visit(...size, BIG)),
    turn,
  ];
  await Promise.all(
    [0, 1].map(async () => {
      while (jobs.length > 0) await jobs.shift()();
    }),
  );
} finally {
  await browser.close();
}
const sheet = makeSheet(opts.out, 4, 480);
console.log(`${id}: 사진 ${count}장 ${sheet ?? opts.out}`);
for (const line of wrong) console.log(`  어긋남  ${line}`);
for (const line of look) console.log(`  눈으로  ${line}`);
if (wrong.length === 0) console.log("  재어 본 것은 모두 맞다 — 이제 sheet.png 를 눈으로 본다");
process.exit(wrong.length > 0 ? 1 : 0);

// 한 크기에서 시작 화면과 노는 화면을 본다
async function visit(name, width, height, wearing) {
  const label = `${name} ${width}×${height}`,
    { page, context, errors } = await open(width, height, wearing),
    isBig = wearing === BIG,
    tail = isBig ? "-big" : "";
  try {
    const start = await ready(page);
    if (!isBig) await save(page, `${width}x${height}-start`);
    const box = await start.boundingBox();
    if (!box || box.y + box.height > height || box.x + box.width > width)
      wrong.push(`${label} 시작: START 가 첫 화면 밖이다`);
    report(`${label} 시작`, await measure(page, false));
    await start.click();
    await page.waitForTimeout(LOOK_AT);
    const file = await save(page, `${width}x${height}-play${tail}`);
    report(`${label} 놀이`, await measure(page, true));
    await empty(page, `${label} 놀이`, file, width > height);
    for (const error of errors.slice(0, 2))
      wrong.push(`${label}: 콘솔 오류 ${error.slice(0, 120)}`);
  } catch (err) {
    wrong.push(`${label}: 열지 못했다 — ${err.message.split("\n")[0]}`);
  }
  await context.close();
}

async function empty(page, where, file, isWide) {
  if (!isWide) return;
  const sides = await quiet(page, file);
  for (const side of sides)
    look.push(`${where}: ${side}이 길게 비어 보인다 — 일부러 비운 자리인지 본다`);
}

// 노는 중에 창을 줄였다 넓힌다 — 창을 다시 맞추지 않는 게임은 여기서 걸린다
async function turn() {
  const { page, context } = await open(1440, 900, {});
  try {
    const start = await ready(page);
    await start.click();
    await page.waitForTimeout(2500);
    for (const [width, height] of [
      [1100, 640],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(700);
      report(`놀다가 창을 ${width}×${height} 로`, await measure(page, true));
    }
    await save(page, "resized-play");
  } catch (err) {
    wrong.push(`창 크기 바꾸기: ${err.message.split("\n")[0]}`);
  }
  await context.close();
}

async function open(width, height, wearing) {
  const context = await browser.newContext({ ...deviceFor(width, height), locale: "ko-KR" });
  await context.addInitScript(
    (record) => localStorage.setItem("suaci.avatar", record),
    JSON.stringify({ v: 1, look: { ...wearing, body: "a" }, dressed: true }),
  );
  const page = await context.newPage(),
    errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  await page.goto(`${opts.base}/refresh/${id}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  return { page, context, errors };
}

async function ready(page) {
  const start = page.locator("button:enabled", { hasText: /START|시작/ }).first();
  await start.waitFor({ timeout: 60_000 });
  await page.waitForTimeout(400);
  return start;
}

async function save(page, name) {
  count += 1;
  // 창 둘이 번갈아 찍어도 묶음은 늘 같은 차례로 — 시작 화면들, 노는 화면들, 큰 차림, 창 바꾸기
  const at = SIZES.findIndex(([, w, h]) => name.startsWith(`${w}x${h}-`)),
    group = name.endsWith("-big") ? 3 : name.endsWith("-start") ? 1 : at < 0 ? 4 : 2,
    file = path.join(opts.out, `${group}0${at + 1}-${name}.png`);
  await page.screenshot({ path: file, scale: "css" });
  return file;
}

function report(where, found) {
  for (const line of found) wrong.push(`${where}: ${line}`);
}

// 화면 안에서 잰다: 밖으로 나간 글자, 서로 겹친 글자와 단추, PC 에서 작은 글자, 밀리는 페이지, 화면을 못 채운 캔버스
function measure(page, isPlaying) {
  return page.evaluate((playing) => {
    const found = [],
      width = window.innerWidth,
      height = window.innerHeight,
      isPc = width >= 1024 && height >= 600,
      name = (el) =>
        (el.textContent || el.getAttribute("aria-label") || el.tagName).trim().slice(0, 24);
    const shown = (el) => {
      if (el.closest("nextjs-portal")) return false;
      for (let at = el; at; at = at.parentElement) {
        const css = getComputedStyle(at);
        if (css.display === "none" || css.visibility === "hidden" || Number(css.opacity) < 0.3)
          return false;
      }
      const { width: w, height: h } = el.getBoundingClientRect();
      return w > 1 && h > 1;
    };
    const words = [...document.body.querySelectorAll("*")].filter(
      (el) =>
        !["SCRIPT", "STYLE", "TITLE"].includes(el.tagName) &&
        !el.closest("svg") &&
        !(el.className?.toString?.() ?? "").includes("sr-only") &&
        [...el.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim()) &&
        shown(el),
    );
    const boxOf = (el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getBoundingClientRect();
    };
    // 글자가 실제로 그려지는 높이 — 글꼴의 줄 상자로 재면 멀쩡한 큰 제목과 다음 줄이 겹친 것으로 나온다
    const pen = document.createElement("canvas").getContext("2d");
    const inkOf = (el) => {
      const box = boxOf(el),
        { left, right, top, bottom } = box,
        css = getComputedStyle(el);
      pen.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
      const text = pen.measureText(el.textContent.trim()),
        line = text.fontBoundingBoxAscent + text.fontBoundingBoxDescent,
        scale = box.height / line;
      // 여러 줄이면 상자 그대로
      if (scale > 1.7) return { left, right, top, bottom };
      const base = top + text.fontBoundingBoxAscent * scale;
      return {
        left,
        right,
        top: base - text.actualBoundingBoxAscent * scale,
        bottom: base + text.actualBoundingBoxDescent * scale,
      };
    };
    // 시작 화면 밑에는 같은 글의 서버 화면이 깔려 있다 — 덮여서 안 보이는 글은 세지 않는다
    const onTop = (el) => {
      if (playing) return true;
      const box = boxOf(el),
        hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return !hit || hit.contains(el) || el.contains(hit);
    };
    const canScroll = (el) => {
      for (let at = el.parentElement; at; at = at.parentElement)
        if (
          /auto|scroll/.test(getComputedStyle(at).overflowY) &&
          at.scrollHeight > at.clientHeight + 1
        )
          return true;
      return false;
    };
    const seen = words.filter(onTop);
    for (const el of seen) {
      const box = boxOf(el),
        isSide = box.left < -2 || box.right > width + 2,
        isDown = box.top < -2 || box.bottom > height + 2;
      if (isSide || (isDown && !canScroll(el))) found.push(`"${name(el)}" 가 화면 밖으로 나갔다`);
      // 확대(zoom)한 표시는 글자 크기에 이미 들어 있지 않다 — 그려진 높이로 잰다
      const small = boxOf(el).height / Math.max(1, el.getClientRects().length);
      if (playing && isPc && small < 14)
        found.push(`"${name(el)}" 글자가 PC에서 작다(${Math.round(small)}px)`);
    }
    for (let i = 0; i < seen.length; i += 1)
      for (let j = i + 1; j < seen.length; j += 1) {
        if (seen[i].contains(seen[j]) || seen[j].contains(seen[i])) continue;
        const a = inkOf(seen[i]),
          b = inkOf(seen[j]),
          x = Math.min(a.right, b.right) - Math.max(a.left, b.left),
          y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (x > 4 && y > Math.min(a.bottom - a.top, b.bottom - b.top) * 0.5)
          found.push(`"${name(seen[i])}" 와 "${name(seen[j])}" 가 겹친다`);
      }
    if (document.documentElement.scrollWidth > width + 1) found.push("페이지가 옆으로 밀린다");
    if (!playing) return found;
    if (document.documentElement.scrollHeight > height + 1)
      found.push("노는 중에 페이지가 스크롤된다");
    const canvases = [...document.querySelectorAll("canvas")].map((el) =>
        el.getBoundingClientRect(),
      ),
      isFull = canvases.some((box) => box.width >= width - 1 && box.height >= height - 1);
    if (!isFull) found.push("캔버스가 화면을 다 채우지 않는다");
    const tip = document.querySelector(".game-tip");
    if (tip && shown(tip)) {
      const box = tip.getBoundingClientRect(),
        off = Math.abs(box.left + box.width / 2 - width / 2);
      if (isPc && off > 24)
        found.push(`조작 안내가 PC에서 가운데에 있지 않다(${Math.round(off)}px 벗어남)`);
      for (const el of document.querySelectorAll(".game-pill, .game-corner")) {
        const other = el.getBoundingClientRect(),
          isApart =
            other.right < box.left ||
            other.left > box.right ||
            other.bottom < box.top ||
            other.top > box.bottom;
        if (shown(el) && !isApart) found.push("조작 안내가 위 표시나 단추를 덮는다");
      }
    }
    return [...new Set(found)];
  }, isPlaying);
}

// 누운 화면의 왼쪽(4분의 1)·오른쪽(3분의 1)에 아무것도 없는 띠가 길게 이어지나. 그림을 작게 줄여 이웃한 점이 달라지는 자리를 센다
async function quiet(page, file) {
  const data = `data:image/png;base64,${fs.readFileSync(file).toString("base64")}`;
  return page.evaluate(
    async ([src, most]) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const paper = document.createElement("canvas"),
        wide = 160,
        tall = Math.round((wide * image.height) / image.width);
      paper.width = wide;
      paper.height = tall;
      const pen = paper.getContext("2d");
      pen.imageSmoothingQuality = "high";
      pen.drawImage(image, 0, 0, wide, tall);
      const { data: dots } = pen.getImageData(0, 0, wide, tall);
      const isEdge = (x, y) => {
        const at = (y * wide + x) * 4;
        let step = 0;
        for (let c = 0; c < 3; c += 1)
          step +=
            Math.abs(dots[at + c] - dots[at + 4 + c]) +
            Math.abs(dots[at + c] - dots[at + wide * 4 + c]);
        return step > 40;
      };
      const longest = (from, to) => {
        const top = Math.round(tall * 0.12);
        let best = 0,
          run = 0;
        for (let y = top; y < tall - 1; y += 1) {
          let edges = 0;
          for (let x = from; x < to; x += 1) if (isEdge(x, y)) edges += 1;
          run = edges / (to - from) < 0.02 ? run + 1 : 0;
          best = Math.max(best, run);
        }
        return best / (tall - 1 - top);
      };
      const sides = [];
      if (longest(0, 40) > most) sides.push("왼쪽");
      if (longest(100, 159) > most) sides.push("오른쪽");
      return sides;
    },
    [data, EMPTY],
  );
}
