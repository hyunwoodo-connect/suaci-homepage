import type { SockKind } from "./kinds";

// 양말의 무늬를 그린다(텍스처 한 장). 무늬마다 바탕색과 무늬색이 있고, 일부러 닮게 둔 무늬(빗금 둘, 점 둘)는 색까지 같다 —
// 색으로는 못 가르고 모양을 봐야 한다. 그림의 위가 양말의 목, 오른쪽 아래가 발끝, 왼쪽 아래가 뒤꿈치다

/** 무늬 한 장의 한 변(px) */
export const PATTERN_SIZE = 128;

/** 무늬마다의 바탕색과 무늬색 */
export const KIND_COLORS: Readonly<Record<SockKind, readonly [string, string]>> = {
  solid: ["#ff6f91", "#ff6f91"],
  stripes: ["#ffffff", "#3d7bff"],
  dots: ["#ffd23a", "#ff5c5c"],
  check: ["#6fd08a", "#ffffff"],
  tips: ["#ffffff", "#ff8a3d"],
  lines: ["#a27bff", "#ffffff"],
  cuff: ["#3fc7c0", "#ffd23a"],
  slash: ["#ff8a3d", "#ffffff"],
  backslash: ["#ff8a3d", "#ffffff"],
  specks: ["#4f9dff", "#ffffff"],
  rings: ["#4f9dff", "#ffffff"],
  zigzag: ["#ffffff", "#ff5c8a"],
  half: ["#ffd23a", "#3d7bff"],
  plus: ["#ff5c5c", "#ffffff"],
  waves: ["#8fdcff", "#2f5fd0"],
  argyle: ["#c8ee7a", "#2e9d6c"],
  heel: ["#f3f0ea", "#3b3350"],
};

/** 그 무늬를 pen 에 그린다(PATTERN_SIZE 네모를 다 채운다) */
export function paintPattern(pen: CanvasRenderingContext2D, kind: SockKind) {
  const size = PATTERN_SIZE,
    [base, mark] = KIND_COLORS[kind];
  pen.fillStyle = base;
  pen.fillRect(0, 0, size, size);
  pen.fillStyle = mark;
  pen.strokeStyle = mark;
  pen.lineCap = "round";
  pen.lineJoin = "round";
  PAINTERS[kind](pen, size);
  // 목의 고무단: 어느 양말에나 있는 옅은 골
  pen.fillStyle = "rgba(0,0,0,0.08)";
  for (let x = 0; x < size; x += 10) pen.fillRect(x, 0, 4, 12);
}

/* ─── 내부 ─────────────────────────── */

type Painter = (pen: CanvasRenderingContext2D, size: number) => void;

const FULL_TURN = Math.PI * 2;
/** 그림에서 발끝과 뒤꿈치의 자리(한 변에 대한 비) */
const TOE = [0.94, 0.84] as const,
  HEEL = [0.05, 0.92] as const;

const PAINTERS: Readonly<Record<SockKind, Painter>> = {
  solid: () => {},
  stripes: (pen, size) => {
    for (let y = 18; y < size; y += 28) pen.fillRect(0, y, size, 13);
  },
  dots: (pen, size) => {
    eachOnGrid(size, 30, (x, y) => disc(pen, x, y, 8));
  },
  check: (pen, size) => {
    const step = 22;
    for (let row = 0; row * step < size; row += 1)
      for (let column = row % 2; column * step < size; column += 2)
        fillCell(pen, column, row, step);
  },
  tips: (pen, size) => {
    pen.fillRect(0, 0, size, 22);
    patch(pen, size, TOE, 0.3);
    patch(pen, size, HEEL, 0.24);
  },
  lines: (pen, size) => {
    for (let x = 8; x < size; x += 20) pen.fillRect(x, 0, 6, size);
  },
  cuff: (pen, size) => {
    pen.fillRect(0, 0, size, 34);
  },
  slash: (pen, size) => slashes(pen, size, 1),
  backslash: (pen, size) => slashes(pen, size, -1),
  specks: (pen, size) => {
    eachOnGrid(size, 22, (x, y) => disc(pen, x, y, 4.5));
  },
  rings: (pen, size) => {
    pen.lineWidth = 3.5;
    eachOnGrid(size, 22, (x, y) => {
      pen.beginPath();
      pen.arc(x, y, 5.5, 0, FULL_TURN);
      pen.stroke();
    });
  },
  zigzag: (pen, size) => {
    pen.lineWidth = 8;
    for (let y = 22; y < size + 20; y += 32) {
      pen.beginPath();
      for (let x = 0, peak = y; x <= size; x += 16, peak = 2 * y - 16 - peak) pen.lineTo(x, peak);
      pen.stroke();
    }
  },
  half: (pen, size) => {
    const half = size / 2;
    pen.fillRect(0, half, size, half);
  },
  plus: (pen, size) => {
    eachOnGrid(size, 34, (x, y) => {
      const left = x - 9,
        top = y - 9,
        barTop = y - 3,
        barLeft = x - 3;
      pen.fillRect(left, barTop, 18, 6);
      pen.fillRect(barLeft, top, 6, 18);
    });
  },
  waves: (pen, size) => {
    pen.lineWidth = 7;
    for (let y = 20; y < size; y += 26) {
      pen.beginPath();
      for (let x = 0; x <= size; x += 4) {
        const phase = x / 9,
          crest = y + Math.sin(phase) * 6;
        pen.lineTo(x, crest);
      }
      pen.stroke();
    }
  },
  argyle: (pen, size) => {
    const step = 40,
      tall = 20,
      wide = 13;
    for (let y = 0; y <= size; y += step)
      for (let x = 0; x <= size; x += step) {
        const top = y - tall,
          bottom = y + tall,
          left = x - wide,
          right = x + wide;
        pen.beginPath();
        pen.moveTo(x, top);
        pen.lineTo(right, y);
        pen.lineTo(x, bottom);
        pen.lineTo(left, y);
        pen.fill();
      }
  },
  heel: (pen, size) => {
    patch(pen, size, HEEL, 0.3);
  },
};

// 발끝이나 뒤꿈치의 둥근 덧댐(radius: 한 변에 대한 비)
function patch(
  pen: CanvasRenderingContext2D,
  size: number,
  at: readonly [number, number],
  radius: number,
) {
  const x = at[0] * size,
    y = at[1] * size,
    reach = radius * size;
  disc(pen, x, y, reach);
}

function fillCell(pen: CanvasRenderingContext2D, column: number, row: number, step: number) {
  const x = column * step,
    y = row * step;
  pen.fillRect(x, y, step, step);
}

function disc(pen: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  pen.beginPath();
  pen.arc(x, y, radius, 0, FULL_TURN);
  pen.fill();
}

// 엇갈린 점 자리마다 draw 를 부른다
function eachOnGrid(size: number, step: number, draw: (x: number, y: number) => void) {
  for (let row = 0; row * step < size + step; row += 1) {
    const shift = (row % 2) * (step / 2);
    const y = row * step + 4;
    for (let x = shift - step / 2; x < size + step; x += step) draw(x, y);
  }
}

// 비스듬한 굵은 줄(lean: 1 이면 오른쪽 위로, -1 이면 왼쪽 위로)
function slashes(pen: CanvasRenderingContext2D, size: number, lean: number) {
  pen.lineWidth = 9;
  for (let offset = -size; offset < size * 2; offset += 26) {
    pen.beginPath();
    pen.moveTo(offset, size);
    const top = offset + size * lean;
    pen.lineTo(top, 0);
    pen.stroke();
  }
}
