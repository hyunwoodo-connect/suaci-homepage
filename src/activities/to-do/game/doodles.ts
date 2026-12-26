import * as THREE from "three";

import { DOODLE } from "./palette";

// 포스트잇의 낙서를 한 장의 그림(4×4 칸)에 그려 둔다. 글씨는 없다 — 줄, 체크, 느낌표, 화살표 같은 낙서뿐

/** 그림의 가로·세로 칸 수 */
export const DOODLE_GRID = 4;
/** 낙서의 칸: 보통 것 넷, 급한 일의 윗장·아랫장, 공 셋·넓게·우수수, 다시 붙은 것 */
export const DOODLE_CELL = {
  plain: [0, 1, 2, 3],
  urgent: 4,
  urgentUnder: 5,
  multi: 6,
  wide: 7,
  burst: 8,
  redo: 9,
} as const;

const CELL = 128;
const TURN = Math.PI * 2;

/** 낙서 그림을 만든다 */
export function createDoodles(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = CELL * DOODLE_GRID;
  canvas.height = CELL * DOODLE_GRID;
  const pen = canvas.getContext("2d");
  if (pen) {
    pen.fillStyle = "#ffffff";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    DRAWINGS.forEach((draw, index) => {
      const col = index % DOODLE_GRID,
        row = (index - col) / DOODLE_GRID;
      pen.save();
      // 텍스처의 v 는 아래에서 위로 센다 — 0번 칸이 맨 아랫줄이다
      const left = col * CELL,
        top = (DOODLE_GRID - 1 - row) * CELL;
      pen.translate(left, top);
      shade(pen);
      pen.strokeStyle = DOODLE;
      pen.fillStyle = DOODLE;
      pen.lineWidth = 7;
      pen.lineCap = "round";
      pen.lineJoin = "round";
      draw(pen);
      pen.restore();
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/* ─── 내부 ─────────────────────────── */

type Pen = CanvasRenderingContext2D;

// 종이의 결: 위쪽 끈끈이 띠가 살짝 어둡고, 아래로 갈수록 들떠서 밝다
function shade(pen: Pen) {
  const fade = pen.createLinearGradient(0, 0, 0, CELL);
  fade.addColorStop(0, "#e6e6e6");
  fade.addColorStop(0.16, "#f4f4f4");
  fade.addColorStop(0.2, "#ffffff");
  fade.addColorStop(1, "#ffffff");
  pen.fillStyle = fade;
  pen.fillRect(0, 0, CELL, CELL);
}

function line(pen: Pen, points: readonly number[]) {
  pen.beginPath();
  pen.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) {
    const y = points[i + 1];
    pen.lineTo(points[i], y);
  }
  pen.stroke();
}

function dot(pen: Pen, x: number, y: number, r: number) {
  pen.beginPath();
  pen.arc(x, y, r, 0, TURN);
  pen.fill();
}

function squiggle(pen: Pen, y: number, from: number, to: number) {
  pen.beginPath();
  pen.moveTo(from, y);
  for (let x = from; x <= to; x += 4) {
    const along = (x - from) * 0.33,
      at = y + Math.sin(along) * 3.5;
    pen.lineTo(x, at);
  }
  pen.stroke();
}

function checkbox(pen: Pen, y: number, isDone: boolean) {
  pen.lineWidth = 5;
  const top = y - 9;
  pen.strokeRect(24, top, 18, 18);
  line(pen, [54, y, 104, y]);
  if (!isDone) return;
  const tick = [26, y - 1, 32, y + 6, 46, y - 13];
  line(pen, tick);
}

function bang(pen: Pen, x: number, lean: number) {
  pen.save();
  pen.translate(x, 64);
  pen.rotate(lean);
  pen.lineWidth = 15;
  line(pen, [0, -26, 0, 8]);
  dot(pen, 0, 31, 8.5);
  pen.restore();
}

const DRAWINGS: readonly ((pen: Pen) => void)[] = [
  (pen) => {
    pen.lineWidth = 6;
    squiggle(pen, 50, 26, 102);
    squiggle(pen, 72, 26, 88);
    squiggle(pen, 94, 26, 64);
  },
  (pen) => {
    checkbox(pen, 48, false);
    checkbox(pen, 74, false);
    checkbox(pen, 100, false);
  },
  (pen) => {
    pen.lineWidth = 6;
    line(pen, [28, 52, 100, 52]);
    line(pen, [28, 74, 100, 74]);
    line(pen, [28, 96, 70, 96]);
    pen.lineWidth = 5;
    pen.beginPath();
    const until = Math.PI * 2.15;
    pen.ellipse(64, 74, 46, 34, -0.12, 0.3, until);
    pen.stroke();
  },
  (pen) => {
    pen.lineWidth = 6;
    line(pen, [30, 58, 46, 46, 62, 58, 78, 46, 94, 58]);
    line(pen, [30, 82, 98, 82]);
    line(pen, [30, 102, 62, 102]);
  },
  (pen) => {
    bang(pen, 46, -0.1);
    bang(pen, 84, 0.1);
  },
  (pen) => bang(pen, 64, 0.06),
  (pen) => {
    dot(pen, 64, 50, 15);
    dot(pen, 42, 88, 15);
    dot(pen, 86, 88, 15);
  },
  (pen) => {
    pen.lineWidth = 11;
    line(pen, [30, 68, 98, 68]);
    line(pen, [46, 50, 26, 68, 46, 86]);
    line(pen, [82, 50, 102, 68, 82, 86]);
  },
  (pen) => {
    pen.lineWidth = 9;
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2,
        cos = Math.cos(angle),
        sin = Math.sin(angle);
      const ray = [64 + cos * 17, 68 + sin * 17, 64 + cos * 38, 68 + sin * 38];
      line(pen, ray);
    }
    dot(pen, 64, 68, 9);
  },
  (pen) => {
    pen.lineWidth = 9;
    pen.beginPath();
    const until = Math.PI * 1.45;
    pen.arc(64, 70, 26, -0.4, until);
    pen.stroke();
    line(pen, [72, 34, 90, 54, 64, 60]);
  },
];
