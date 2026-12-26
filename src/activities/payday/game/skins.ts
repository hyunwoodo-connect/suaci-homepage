import * as THREE from "three";

import {
  ALERT,
  CARD,
  ENVELOPE,
  FLOOR,
  FLOOR_TILE,
  GOLD,
  GOLD_EDGE,
  GOLD_MARK,
  NOTE,
  NOTE_MARK,
  PAPER,
  PAPER_LINE,
  SEAL,
  WALL_LOW,
  WALL_MARK,
  WALL_TOP,
} from "./palette";

// 떨어지는 것과 금고의 겉그림. 글씨는 쓰지 않는다 — 모양과 색만으로 무엇인지 알아보게 그린다(진짜 돈의 도안은 쓰지 않는다)

type Paint = (ctx: CanvasRenderingContext2D) => void;

/** 한 바퀴(라디안) */
const TURN = Math.PI * 2;

/** 금화의 면(128px): 테두리와 별. isBig 이면 별 둘레에 점이 돈다 */
export function coinFace(isBig: boolean): THREE.CanvasTexture {
  return paint(128, 128, (ctx) => {
    ctx.fillStyle = GOLD_EDGE;
    ctx.fillRect(0, 0, 128, 128);
    disc(ctx, { x: 64, y: 64 }, 55, GOLD);
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = GOLD_MARK;
    ctx.beginPath();
    ctx.arc(64, 64, 47, 0, TURN);
    ctx.stroke();
    const points = isBig ? 26 : 32;
    star(ctx, { x: 64, y: 65 }, points, GOLD_MARK);
    if (!isBig) return;
    for (let i = 0; i < 10; i += 1) {
      const angle = (i / 10) * TURN,
        x = 64 + Math.cos(angle) * 37,
        y = 64 + Math.sin(angle) * 37;
      disc(ctx, { x, y }, 3.2, GOLD_MARK);
    }
  });
}

/** 장난감 지폐(192×96px): 민트 바탕에 동그라미와 별 */
export function noteFace(): THREE.CanvasTexture {
  return paint(192, 96, (ctx) => {
    ctx.fillStyle = NOTE;
    ctx.fillRect(0, 0, 192, 96);
    ctx.strokeStyle = NOTE_MARK;
    ctx.lineWidth = 5;
    ctx.strokeRect(9, 9, 174, 78);
    disc(ctx, { x: 96, y: 48 }, 29, NOTE_MARK);
    star(ctx, { x: 96, y: 49 }, 19, NOTE);
    disc(ctx, { x: 30, y: 48 }, 7, NOTE_MARK);
    disc(ctx, { x: 162, y: 48 }, 7, NOTE_MARK);
  });
}

/** 고지서(128×176px): 흰 종이에 빨간 머리띠와 줄, 빨간 느낌표 도장 */
export function billFace(): THREE.CanvasTexture {
  return paint(128, 176, (ctx) => {
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, 128, 176);
    ctx.fillStyle = ALERT;
    ctx.fillRect(0, 0, 128, 34);
    ctx.fillStyle = PAPER_LINE;
    for (const [y, width] of BILL_LINES) ctx.fillRect(16, y, width, 8);
    disc(ctx, { x: 94, y: 104 }, 24, ALERT);
    ctx.fillStyle = PAPER;
    ctx.fillRect(90, 88, 8, 20);
    ctx.fillRect(90, 112, 8, 8);
  });
}

/** 구독료(176×120px): 어두운 카드에 빨간 되풀이 화살표 */
export function subFace(): THREE.CanvasTexture {
  return paint(176, 120, (ctx) => {
    ctx.fillStyle = CARD;
    ctx.fillRect(0, 0, 176, 120);
    // 어두운 카드가 어두운 벽에 묻히지 않게 흰 테를 두른다
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 12;
    ctx.strokeRect(0, 0, 176, 120);
    ctx.strokeStyle = ALERT;
    ctx.lineWidth = 11;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(88, 60, 30, -0.5, 4.24);
    ctx.stroke();
    // 화살촉: 호가 시작하는 자리(114, 46)에
    ctx.fillStyle = ALERT;
    ctx.beginPath();
    ctx.moveTo(94, 38);
    ctx.lineTo(128, 32);
    ctx.lineTo(118, 64);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.globalAlpha = 0.85;
    ctx.fillRect(14, 98, 46, 7);
    ctx.globalAlpha = 1;
  });
}

/** 축의금 봉투(184×120px): 흰 봉투의 뚜껑 선과 빨간 하트 봉인 */
export function giftFace(): THREE.CanvasTexture {
  return paint(184, 120, (ctx) => {
    ctx.fillStyle = ENVELOPE;
    ctx.fillRect(0, 0, 184, 120);
    ctx.strokeStyle = SEAL;
    ctx.lineWidth = 5;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(3, 3);
    ctx.lineTo(92, 67);
    ctx.lineTo(181, 3);
    ctx.stroke();
    // 받으면 안 되는 것은 모두 같은 신호를 단다: 빨간 테와 빨간 느낌표(고지서와 같다)
    ctx.strokeStyle = ALERT;
    ctx.lineWidth = 10;
    ctx.strokeRect(0, 0, 184, 120);
    disc(ctx, { x: 92, y: 66 }, 26, ALERT);
    ctx.fillStyle = PAPER;
    ctx.fillRect(88, 48, 8, 22);
    ctx.fillRect(88, 76, 8, 8);
  });
}

/** 금고 벽(512px): 위가 짙은 코발트, 대여 금고 서랍이 은은히 늘어서 있다 */
export function wallSkin(): THREE.CanvasTexture {
  const texture = paint(512, 512, (ctx) => {
    const fade = ctx.createLinearGradient(0, 0, 0, 512);
    fade.addColorStop(0, WALL_TOP);
    fade.addColorStop(1, WALL_LOW);
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 512, 512);
    ctx.globalAlpha = 0.2;
    ctx.strokeStyle = WALL_MARK;
    ctx.lineWidth = 3;
    for (let row = 0; row < 8; row += 1)
      for (let column = 0; column < 8; column += 1) {
        const left = column * 64 + 5,
          top = row * 64 + 5;
        ctx.strokeRect(left, top, 54, 54);
        const knob = { x: left + 27, y: top + 35 };
        disc(ctx, knob, 4, WALL_MARK);
      }
    ctx.globalAlpha = 1;
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

/** 바닥(128px): 두 톤의 타일 */
export function floorSkin(): THREE.CanvasTexture {
  const texture = paint(128, 128, (ctx) => {
    ctx.fillStyle = FLOOR;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = FLOOR_TILE;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillRect(64, 64, 64, 64);
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** 가장자리가 흐린 동그라미(64px — 바닥 그림자·빛무리) */
export function blobSkin(): THREE.CanvasTexture {
  return paint(64, 64, (ctx) => {
    const fade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, "rgba(255,255,255,1)");
    fade.addColorStop(0.55, "rgba(255,255,255,0.75)");
    fade.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 64, 64);
  });
}

/** 피할 것의 바닥 표시(64px): 굵은 테와 가위표 — 둥근 그림자와 빛깔뿐 아니라 모양으로도 갈린다 */
export function crossSkin(): THREE.CanvasTexture {
  return paint(64, 64, (ctx) => {
    ctx.strokeStyle = "#ffffff";
    ctx.lineCap = "round";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(32, 32, 26, 0, TURN);
    ctx.stroke();
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(22, 22);
    ctx.lineTo(42, 42);
    ctx.moveTo(42, 22);
    ctx.lineTo(22, 42);
    ctx.stroke();
  });
}

/** 네 갈래 반짝임(64px) */
export function sparkSkin(): THREE.CanvasTexture {
  return paint(64, 64, (ctx) => {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * TURN,
        reach = i % 2 === 0 ? 32 : 7,
        x = 32 + Math.cos(angle) * reach,
        y = 32 + Math.sin(angle) * reach;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  });
}

/* ─── 내부 ─────────────────────────── */

/** 고지서의 글줄: 세로 자리와 길이(px) */
const BILL_LINES: readonly (readonly [number, number])[] = [
  [52, 60],
  [71, 60],
  [90, 60],
  [109, 44],
];

interface Spot {
  x: number;
  y: number;
}

function paint(width: number, height: number, draw: Paint): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function disc(ctx: CanvasRenderingContext2D, at: Spot, radius: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(at.x, at.y, radius, 0, TURN);
  ctx.fill();
}

// 다섯 꼭지 별(위가 뾰족하게)
function star(ctx: CanvasRenderingContext2D, at: Spot, radius: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const angle = (i / 10 - 0.25) * TURN,
      reach = i % 2 === 0 ? radius : radius * 0.45,
      x = at.x + Math.cos(angle) * reach,
      y = at.y + Math.sin(angle) * reach;
    ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}
