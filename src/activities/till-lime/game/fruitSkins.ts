import * as THREE from "three";

import type { FruitKey } from "./fruits";

// 과일 껍질의 그림: 품종마다 색이 도는 결·점·줄을 캔버스에 직접 그린다. 가로는 둘레, 세로는 꼭지에서 밑까지.
// 맨 아랫줄은 꼭지와 잎의 색이다(모양이 그 줄을 읽는다)

/** 맨 아랫줄이 차지하는 높이(그림 전체에 대한 비율)·꼭지와 잎이 읽는 가로 자리 */
export const STRIP = 0.05,
  STEM_U = 0.25,
  LEAF_U = 0.75;

const WIDTH = 512,
  HEIGHT = 256;
/** 껍질이 그려지는 높이(px) */
const SKIN = HEIGHT * (1 - STRIP);

/** 껍질 그림. seed 가 같아 늘 같은 무늬다 */
export function fruitSkin(key: FruitKey): THREE.CanvasTexture {
  const pad = document.createElement("canvas");
  pad.width = WIDTH;
  pad.height = HEIGHT;
  const pen = pad.getContext("2d");
  if (pen) {
    const skin = SKINS[key];
    pour(pen, skin.tones);
    skin.draw?.(pen, dice(7));
    pen.fillStyle = skin.stem;
    const half = WIDTH / 2,
      tall = HEIGHT - SKIN;
    pen.fillRect(0, SKIN, half, tall);
    pen.fillStyle = skin.leaf;
    pen.fillRect(half, SKIN, half, tall);
  }
  const map = new THREE.CanvasTexture(pad);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/* ─── 내부 ─────────────────────────── */

type Pen = CanvasRenderingContext2D;
const TURN = Math.PI * 2;
type Roll = () => number;

interface Skin {
  /** 꼭지에서 밑까지의 색(자리 0..1) */
  tones: readonly (readonly [number, string])[];
  stem: string;
  leaf: string;
  draw?(pen: Pen, roll: Roll): void;
}

const LEAF = "#3f9a3a",
  TWIG = "#7b5230";

const SKINS: Record<FruitKey, Skin> = {
  blueberry: {
    tones: [
      [0, "#23215f"],
      [0.12, "#3a3a9c"],
      [0.45, "#4549b8"],
      [1, "#34349a"],
    ],
    stem: "#4a4db4",
    leaf: LEAF,
    // 뽀얀 분: 옅은 얼룩을 여러 겹
    draw: (pen, roll) =>
      dapple(pen, roll, { count: 46, size: 52, color: "190,205,255", alpha: 0.09 }),
  },
  cherry: {
    tones: [
      [0, "#6d0326"],
      [0.18, "#b00c38"],
      [0.5, "#d3164a"],
      [1, "#96062f"],
    ],
    stem: "#6f9a35",
    leaf: LEAF,
    draw: (pen, roll) =>
      dapple(pen, roll, { count: 14, size: 60, color: "255,70,110", alpha: 0.14 }),
  },
  tangerine: {
    tones: [
      [0, "#f07a10"],
      [0.12, "#ff8d1a"],
      [0.5, "#ff9a26"],
      [1, "#f98312"],
    ],
    stem: "#8a6a35",
    leaf: "#2f8c3b",
    draw: (pen, roll) => {
      pores(pen, roll, { count: 1500, dark: "rgba(196,78,0,.30)", light: "rgba(255,214,130,.35)" });
    },
  },
  apple: {
    tones: [
      [0, "#f7c04a"],
      [0.1, "#ee5a33"],
      [0.26, "#e5262a"],
      [0.7, "#dc1c29"],
      [0.94, "#e8622f"],
      [1, "#f2b04a"],
    ],
    stem: TWIG,
    leaf: LEAF,
    draw: (pen, roll) => {
      streaks(pen, roll, 150, "255,196,90");
      freckles(pen, roll, 130, "rgba(255,232,190,.75)", 1.5);
    },
  },
  peach: {
    tones: [
      [0, "#ffc37a"],
      [0.2, "#ffa588"],
      [0.6, "#ff9489"],
      [1, "#ffbb85"],
    ],
    stem: TWIG,
    leaf: "#6cb04a",
    // 볼이 한쪽만 발그레하다
    draw: (pen, roll) => {
      blush(pen, 348, 102, 150, "250,62,92", 0.85);
      blush(pen, 154, 151, 110, "255,86,104", 0.6);
      dapple(pen, roll, { count: 30, size: 30, color: "255,240,225", alpha: 0.12 });
    },
  },
  melon: {
    tones: [
      [0, "#e9b423"],
      [0.12, "#ffcb1f"],
      [0.6, "#ffd42e"],
      [1, "#f5bd1c"],
    ],
    stem: "#7f9a45",
    leaf: LEAF,
    // 참외의 흰 줄 열 가닥 — 모양의 골과 같은 자리다
    draw: (pen, roll) => {
      const gap = WIDTH / 10;
      for (let x = 0; x < WIDTH - 1; x += gap) stripe(pen, roll, x);
    },
  },
  lime: {
    tones: [
      [0, "#4fa312"],
      [0.14, "#68c01b"],
      [0.5, "#83d828"],
      [0.88, "#74cc20"],
      [1, "#a9e64a"],
    ],
    stem: "#9c8a4a",
    leaf: "#7c9a3a",
    draw: (pen, roll) => {
      dapple(pen, roll, { count: 26, size: 60, color: "196,255,96", alpha: 0.16 });
      pores(pen, roll, {
        count: 1500,
        dark: "rgba(52,120,10,.15)",
        light: "rgba(226,255,150,.28)",
      });
    },
  },
};

// 씨앗이 정해진 난수(그릴 때마다 무늬가 달라지지 않게)
function dice(seed: number): Roll {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function pour(pen: Pen, tones: Skin["tones"]) {
  const fill = pen.createLinearGradient(0, 0, 0, SKIN);
  for (const [at, color] of tones) fill.addColorStop(at, color);
  pen.fillStyle = fill;
  pen.fillRect(0, 0, WIDTH, SKIN);
}

// 가로 끝에서 잘린 얼룩을 반대쪽에도 그려 이음새를 없앤다
function blush(pen: Pen, x: number, y: number, size: number, rgb: string, alpha: number) {
  for (const shift of [-WIDTH, 0, WIDTH]) {
    const at = x + shift,
      left = at - size,
      wide = size * 2;
    const glow = pen.createRadialGradient(at, y, 0, at, y, size);
    glow.addColorStop(0, `rgba(${rgb},${alpha})`);
    glow.addColorStop(1, `rgba(${rgb},0)`);
    pen.fillStyle = glow;
    pen.fillRect(left, 0, wide, SKIN);
  }
}

function dapple(
  pen: Pen,
  roll: Roll,
  look: { count: number; size: number; color: string; alpha: number },
) {
  for (let i = 0; i < look.count; i += 1) {
    const x = roll() * WIDTH,
      y = roll() * SKIN,
      size = look.size * (0.5 + roll());
    blush(pen, x, y, size, look.color, look.alpha);
  }
}

// 감귤 껍질의 작은 구멍: 어두운 점 옆에 밝은 점을 붙이면 파인 것처럼 보인다
function pores(pen: Pen, roll: Roll, look: { count: number; dark: string; light: string }) {
  for (let i = 0; i < look.count; i += 1) {
    const x = roll() * WIDTH,
      level = 1 - 2 * roll(),
      height = Math.acos(level) / Math.PI,
      y = height * SKIN,
      size = 0.8 + roll() * 0.9;
    // 꼭지와 밑은 그림이 좁아지므로 점을 가로로 늘려 둥글게 보인다
    const polar = height * Math.PI,
      narrow = Math.sin(polar),
      pinch = Math.max(0.2, narrow),
      wide = size / pinch;
    const nearX = x + wide * 0.7,
      nearY = y + size * 0.9,
      nearWide = wide * 0.7,
      nearTall = size * 0.7;
    oval(pen, x, y, wide, size, look.dark);
    oval(pen, nearX, nearY, nearWide, nearTall, look.light);
  }
}

function oval(pen: Pen, x: number, y: number, rx: number, ry: number, color: string) {
  pen.fillStyle = color;
  pen.beginPath();
  pen.ellipse(x, y, rx, ry, 0, 0, TURN);
  pen.fill();
}

function freckles(pen: Pen, roll: Roll, count: number, color: string, size: number) {
  for (let i = 0; i < count; i += 1) {
    const x = roll() * WIDTH,
      y = SKIN * (0.2 + roll() * 0.65);
    oval(pen, x, y, size, size, color);
  }
}

// 사과의 결: 꼭지에서 흘러내리는 가는 줄
function streaks(pen: Pen, roll: Roll, count: number, rgb: string) {
  for (let i = 0; i < count; i += 1) {
    const x = roll() * WIDTH,
      long = SKIN * (0.2 + roll() * 0.5),
      alpha = 0.1 + roll() * 0.3;
    const fade = pen.createLinearGradient(0, 0, 0, long);
    fade.addColorStop(0, `rgba(${rgb},${alpha})`);
    fade.addColorStop(1, `rgba(${rgb},0)`);
    const wide = 1 + roll() * 3;
    pen.fillStyle = fade;
    pen.fillRect(x, 0, wide, long);
  }
}

function stripe(pen: Pen, roll: Roll, x: number) {
  for (const shift of [0, WIDTH]) {
    pen.fillStyle = "rgba(255,250,225,.95)";
    pen.beginPath();
    const at = x + shift;
    pen.moveTo(at, 6);
    for (let y = 6; y < SKIN - 6; y += 12) {
      const left = at - 5 - roll() * 1.5;
      pen.lineTo(left, y);
    }
    for (let y = SKIN - 6; y > 6; y -= 12) {
      const right = at + 5 + roll() * 1.5;
      pen.lineTo(right, y);
    }
    pen.fill();
  }
}
