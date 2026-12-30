import * as THREE from "three";

import { say } from "@/lib/game-words";

import * as C from "./palette";

// 화면에 나가는 말
const OK_TEXT = say({ ko: "승인", en: "OK", ja: "承認" }),
  URGENT_TEXT = say({ ko: "급", en: "!!", ja: "急" }),
  DAY_OFF_TEXT = say({ ko: "연차 신청서", en: "DAY OFF", ja: "有給申請" }),
  MEETING_TEXT = say({ ko: "회의 초대", en: "Meeting", ja: "会議の招待" }),
  NOW_TEXT = say({ ko: "지금", en: "NOW", ja: "今すぐ" }),
  T30_MIN_TEXT = say({ ko: "30분만요", en: "30 min", ja: "30分だけ" });

// 종이에 찍힌 것들을 그림으로 만든다: 비행기가 된 연차 신청서, 여행 도장, 회사에서 날아온 것들의 앞면.
// 글자는 세계 안의 소품이다(화면 위에 얹는 글이 아니다)

const FONT = "'Pretendard Variable', Pretendard, -apple-system, 'Apple SD Gothic Neo', sans-serif";

/** 메신저 말풍선에 적힌 말 */
export const CHAT_LINES: readonly string[] = [
  say({ ko: "잠깐 통화 돼요?", en: "Got a minute?", ja: "ちょっと電話いい？" }),
  say({ ko: "지금 가능해요?", en: "You there?", ja: "今いける？" }),
  say({ ko: "이것만 봐 주세요", en: "Just one thing", ja: "これだけ見て" }),
];

/** 가로 width·세로 height 의 그림판에 draw 로 그려 텍스처로 */
function paint(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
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

/** 한 바퀴(라디안) */
const ROUND = Math.PI * 2;

/** 연차 신청서: 제목·줄·네모 칸과 붉은 '승인' 도장 */
export function leaveForm(): THREE.CanvasTexture {
  return paint(512, 384, (ctx) => {
    ctx.fillStyle = C.PAPER;
    ctx.fillRect(0, 0, 512, 384);
    ctx.fillStyle = C.INK_BLUE;
    ctx.font = `800 44px ${FONT}`;
    ctx.textBaseline = "middle";
    ctx.fillText(DAY_OFF_TEXT, 150, 60, 330);
    ctx.fillRect(150, 92, 330, 5);
    ctx.globalAlpha = 0.35;
    for (let row = 0; row < 5; row += 1) {
      const top = 132 + row * 44,
        width = 300 - row * 30;
      ctx.fillRect(170, top, width, 9);
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = 5;
    ctx.strokeStyle = C.INK_BLUE;
    for (let row = 0; row < 3; row += 1) {
      const top = 122 + row * 44;
      ctx.strokeRect(130, top, 26, 26);
    }
    ctx.translate(390, 270);
    ctx.rotate(-0.3);
    ctx.strokeStyle = C.ALERT;
    ctx.fillStyle = C.ALERT;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(0, 0, 62, 0, ROUND);
    ctx.stroke();
    ctx.font = `900 50px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText(OK_TEXT, 0, 4);
  });
}

/** 여행 도장의 앞면: 톱니 테두리 안의 작은 비행기(금빛은 별) */
export function stampFace(isGold: boolean): THREE.CanvasTexture {
  return paint(256, 256, (ctx) => {
    const ink = isGold ? "#8a4a00" : C.INK_BLUE;
    ctx.fillStyle = isGold ? C.GOLD : C.WHITE;
    ctx.beginPath();
    ctx.arc(128, 128, 126, 0, ROUND);
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.arc(128, 128, 104, 0, ROUND);
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.setLineDash([10, 11]);
    ctx.beginPath();
    ctx.arc(128, 128, 82, 0, ROUND);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = ink;
    ctx.translate(128, 128);
    if (isGold) drawStar(ctx, 58);
    else drawDart(ctx, 62);
  });
}

/** 회사에서 날아온 것의 앞면 — 말풍선의 글 */
export function chatFace(line: string): THREE.CanvasTexture {
  return paint(384, 224, (ctx) => {
    ctx.fillStyle = "#2b3350";
    ctx.font = `800 46px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(line, 192, 96, 340);
    ctx.fillStyle = "#9aa6c8";
    for (let dot = 0; dot < 3; dot += 1) {
      ctx.beginPath();
      const left = 156 + dot * 36;
      ctx.arc(left, 168, 10, 0, ROUND);
      ctx.fill();
    }
  });
}

/** 서류 뭉치의 맨 윗장: 빽빽한 줄과 '급' 딱지 */
export function docsFace(): THREE.CanvasTexture {
  return paint(256, 320, (ctx) => {
    ctx.fillStyle = "#44506e";
    ctx.fillRect(28, 34, 130, 16);
    ctx.globalAlpha = 0.45;
    for (let row = 0; row < 9; row += 1) {
      // 셋째 줄마다 짧다 — 문단의 끝처럼
      const top = 76 + row * 26,
        width = row % 3 === 2 ? 130 : 200;
      ctx.fillRect(28, top, width, 9);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#ffe14d";
    ctx.fillRect(150, 196, 92, 92);
    ctx.fillStyle = "#7a5a00";
    ctx.font = `900 58px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(URGENT_TEXT, 196, 246, 84);
  });
}

/** 회의 초대: 붉은 머리띠의 달력 한 장 */
export function inviteFace(): THREE.CanvasTexture {
  return paint(256, 256, (ctx) => {
    ctx.fillStyle = C.WHITE;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = C.ALERT;
    ctx.fillRect(0, 0, 256, 78);
    ctx.fillStyle = C.WHITE;
    ctx.font = `800 44px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(MEETING_TEXT, 128, 42, 236);
    ctx.fillStyle = "#2b3350";
    ctx.font = `900 76px ${FONT}`;
    ctx.fillText(NOW_TEXT, 128, 146, 236);
    ctx.fillStyle = "#9aa6c8";
    ctx.font = `700 30px ${FONT}`;
    ctx.fillText(T30_MIN_TEXT, 128, 214, 236);
  });
}

/* ─── 내부 ─────────────────────────── */

// 종이비행기 모양(오른쪽 위를 본다): 위 날개와 아래 날개 사이에 접힌 금이 있다
function drawDart(ctx: CanvasRenderingContext2D, size: number) {
  const wings = [
    [1, -0.3, -0.95, -0.82, -0.34, -0.04],
    [1, -0.3, -0.26, 0.1, -0.56, 0.8],
  ];
  for (const wing of wings) {
    const [ax, ay, bx, by, cx, cy] = wing.map((unit) => unit * size);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.lineTo(cx, cy);
    ctx.closePath();
    ctx.fill();
  }
}

function drawStar(ctx: CanvasRenderingContext2D, size: number) {
  ctx.beginPath();
  for (let point = 0; point < 10; point += 1) {
    const angle = (point * Math.PI) / 5 - Math.PI / 2,
      reach = point % 2 === 0 ? size : size * 0.45,
      x = Math.cos(angle) * reach,
      y = Math.sin(angle) * reach;
    ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}
