import * as THREE from "three";

import { say } from "@/lib/game-words";

import type { PrintedDate } from "./calendar";
import { WEEKDAYS } from "./calendar";
import type { DayKind } from "./course";
import {
  BLUE,
  COFFEE,
  PAPER,
  PAPER_EDGE,
  RED,
  SHEET,
  SHEET_LINE,
  SHEET_TYPE,
  SUN,
  TYPE,
} from "./palette";

// 인쇄소: 달력의 종이를 캔버스에 찍어 텍스처로 낸다. 글꼴은 사이트의 것을 그대로 쓴다

/** 날짜 한 장의 픽셀 */
const PAGE = 256;
const FULL_TURN = Math.PI * 2;

/** 사이트의 글꼴(캔버스는 CSS 를 물려받지 않아 이름을 직접 준다) */
export function siteFont(): string {
  return getComputedStyle(document.body).fontFamily || "sans-serif";
}

/** 활자가 준비될 때까지 기다린다 — 안 그러면 첫 장이 딴 글꼴로 찍힌다 */
export async function loadType() {
  const font = `800 100px ${siteFont()}`;
  try {
    await document.fonts.load(font, "월화수목금토일月火水木金土日MONTUEWEDTHUFRISATSUN0123456789");
  } catch {}
}

/** 날짜 한 장: 검은 머리띠에 요일, 아래에 큰 숫자. 야근은 뒤집힌 색, 공휴일은 빨강, 월요일에는 커피 자국 */
export function printPage(kind: DayKind, weekday: number, { date }: PrintedDate) {
  return print(PAGE, PAGE, (pen) => {
    const isNight = kind === "overtime";
    const paper = isNight ? TYPE : PAPER,
      type = kind === "holiday" ? RED : isNight ? PAPER : TYPE;
    pen.fillStyle = paper;
    pen.fillRect(0, 0, PAGE, PAGE);
    if (kind === "monday") stain(pen, 176, 178, 62);
    pen.fillStyle = type;
    pen.fillRect(0, 0, PAGE, 58);
    pen.fillStyle = paper;
    write(pen, WEEKDAYS[weekday], 128, 31, 42);
    // 묶은 자리의 구멍 둘
    for (const x of [30, PAGE - 30]) dot(pen, x, 29, 9);
    pen.fillStyle = type;
    const number = String(date);
    write(pen, number, 128, 160, 176, -8);
    if (isNight) {
      // 야근: 숫자 옆의 달
      pen.fillStyle = SUN;
      dot(pen, 222, 88, 15);
      pen.fillStyle = paper;
      dot(pen, 230, 83, 13);
    }
  });
}

/** 뜯고 난 자리: 빈 종이와 머리띠에 남은 찢긴 끝 */
export function printTorn() {
  return print(PAGE, PAGE, (pen) => {
    pen.fillStyle = "#eaf0f5";
    pen.fillRect(0, 0, PAGE, PAGE);
    pen.fillStyle = PAPER;
    pen.beginPath();
    pen.moveTo(0, 0);
    pen.lineTo(PAGE, 0);
    for (let i = 0; i <= 16; i += 1) {
      const x = PAGE - i * 16,
        y = 30 + ((i * 7) % 5) * 5;
      pen.lineTo(x, y);
    }
    pen.fill();
    pen.strokeStyle = PAPER_EDGE;
    pen.lineWidth = 3;
    pen.stroke();
  });
}

/** 주말 두 쪽(토·일). isColored 면 파랑·빨강 바탕에 흰 숫자, 아니면 흰 바탕에 색 숫자 */
export function printWeekend(saturday: PrintedDate, sunday: PrintedDate, isColored: boolean) {
  const size = 512,
    half = size / 2;
  return print(size, size, (pen) => {
    [saturday, sunday].forEach(({ date }, i) => {
      const color = i === 0 ? BLUE : RED,
        left = i * half,
        middle = left + half / 2;
      pen.fillStyle = isColored ? color : PAPER;
      pen.fillRect(left, 0, half, size);
      pen.fillStyle = isColored ? PAPER : color;
      const weekday = WEEKDAYS[5 + i],
        number = String(date);
      write(pen, weekday, middle, 62, 66);
      write(pen, number, middle, 300, 208, -12);
    });
    pen.fillStyle = isColored ? PAPER : PAPER_EDGE;
    const fold = half - 2;
    pen.fillRect(fold, 0, 4, size);
  });
}

/** 종이 뭉치의 옆면: 겹겹의 결 */
export function printEdges() {
  const texture = print(64, 256, (pen) => {
    pen.fillStyle = PAPER;
    pen.fillRect(0, 0, 64, 256);
    for (let y = 0; y < 256; y += 5) {
      const phase = y * 12.9898,
        wave = Math.sin(phase) * 43758.5453,
        noise = wave - Math.floor(wave);
      pen.fillStyle = PAPER_EDGE;
      pen.globalAlpha = 0.35 + noise * 0.65;
      const thick = noise > 0.8 ? 3 : 1.6;
      pen.fillRect(0, y, 64, thick);
    }
    pen.globalAlpha = 1;
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** 쪽지 한 장의 글 */
export function printNote(text: string) {
  return print(160, 160, (pen) => {
    pen.fillStyle = SUN;
    pen.fillRect(0, 0, 160, 160);
    pen.fillStyle = "rgba(150,90,0,.16)";
    pen.fillRect(0, 0, 160, 26);
    pen.fillStyle = TYPE;
    const size = text.length > 2 ? 50 : 66;
    write(pen, text, 80, 94, size, -3);
  });
}

/** 바닥에 흐리게 깔리는 달력 칸(한 칸 = 텍스처 한 장) */
export function printGrid() {
  const texture = print(256, 256, (pen) => {
    pen.fillStyle = SHEET;
    pen.fillRect(0, 0, 256, 256);
    pen.fillStyle = SHEET_LINE;
    pen.fillRect(0, 0, 256, 3);
    pen.fillRect(0, 0, 3, 256);
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** 영어 화면의 달 이름 */
const MONTHS = "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(" ");

/** 바닥에 커다랗게 찍힌 달 이름 */
export function printMonth(month: number) {
  const name = say(
    { ko: "{month}월", en: "{short}", ja: "{month}月" },
    { month, short: MONTHS[month - 1] },
  );
  return print(512, 256, (pen) => {
    pen.fillStyle = SHEET_TYPE;
    write(pen, name, 256, 138, 230, -14);
  });
}

/** 주말의 해: 안은 꽉 차고 가장자리로 갈수록 작아지는 망점 */
export function printSun() {
  const size = 512,
    middle = size / 2;
  return print(size, size, (pen) => {
    pen.fillStyle = SUN;
    dot(pen, middle, middle, 176);
    const gap = 15;
    for (let y = gap; y < size; y += gap)
      for (let x = gap; x < size; x += gap) {
        const shift = (y / gap) % 2 === 0 ? gap / 2 : 0;
        const at = x + shift,
          dx = at - middle,
          dy = y - middle,
          away = Math.hypot(dx, dy);
        const fade = (250 - away) / 84;
        if (fade <= 0 || away < 168) continue;
        const radius = Math.min(1, fade) * 8.6;
        dot(pen, at, y, radius);
      }
  });
}

/** 비치볼: 여섯 쪽 */
export function printBall() {
  return print(384, 64, (pen) => {
    [RED, PAPER, BLUE, PAPER, SUN, PAPER].forEach((color, i) => {
      const left = i * 64;
      pen.fillStyle = color;
      pen.fillRect(left, 0, 64, 64);
    });
  });
}

/* ─── 내부 ─────────────────────────── */

function print(width: number, height: number, draw: (pen: CanvasRenderingContext2D) => void) {
  const pad = document.createElement("canvas");
  pad.width = width;
  pad.height = height;
  const pen = pad.getContext("2d");
  if (pen) {
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    draw(pen);
  }
  const texture = new THREE.CanvasTexture(pad);
  texture.colorSpace = THREE.SRGBColorSpace;
  // 비스듬히 누운 종이의 글자가 뭉개지지 않게
  texture.anisotropy = 8;
  return texture;
}

function write(
  pen: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  spacing = 0,
) {
  pen.font = `800 ${size}px ${siteFont()}`;
  pen.letterSpacing = `${spacing}px`;
  // 자간은 마지막 글자 뒤에도 붙는다 — 그 반만큼 되밀어 가운데를 맞춘다
  const middle = x + spacing / 2;
  pen.fillText(text, middle, y);
}

function dot(pen: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  pen.beginPath();
  pen.arc(x, y, radius, 0, FULL_TURN);
  pen.fill();
}

// 컵을 내려놓은 자국: 살짝 어긋난 고리 둘과 튄 방울
function stain(pen: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  pen.save();
  pen.strokeStyle = COFFEE;
  pen.fillStyle = COFFEE;
  pen.globalAlpha = 0.42;
  pen.lineWidth = 9;
  pen.beginPath();
  pen.arc(x, y, radius, 0.4, 6);
  pen.stroke();
  pen.globalAlpha = 0.25;
  pen.lineWidth = 4;
  pen.beginPath();
  const innerX = x + 4,
    innerY = y - 3,
    inner = radius - 9;
  pen.arc(innerX, innerY, inner, 1.5, 7);
  pen.stroke();
  const farX = x - radius - 24,
    farY = y + 40,
    nearX = farX + 16,
    nearY = farY + 18;
  dot(pen, farX, farY, 7);
  dot(pen, nearX, nearY, 4);
  pen.restore();
}
