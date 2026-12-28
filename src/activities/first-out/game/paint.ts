import { INK, LIME } from "@/lib/game-kit/theme";

import type { Board, Car, Move } from "./board";
import { MINE, SIZE } from "./board";
import type { Layout } from "./layout";
import { GATE_CELLS } from "./layout";

// 주차장을 도형으로 그린다(두 색). 판정은 모른다 — 받은 자리대로 그릴 뿐이다

/** 한 층을 그리는 데 드는 것 */
export interface Scene {
  board: Board;
  /** 차마다 지금 보이는 자리(칸, 소수) */
  shown: readonly number[];
  /** 바닥에 크게 적는 층 표시(B3) */
  mark: string;
  /** 층 전체를 아래로 민 만큼(px) — 층이 넘어갈 때 */
  shift: number;
  /** 손에 잡힌 차 */
  held: number | null;
  /** 막아서 덜컹이는 차와 그 세기(0..1). 벽·기둥이 막았으면 car 는 null */
  bump: { car: number | null; power: number } | null;
  /** 내 차의 길이 뚫렸나 — 차단기가 올라간다 */
  isOpen: boolean;
  /** 짚어 주는 한 수와 그 손짓의 진행(0..1 을 되풀이) */
  hint: { move: Move; beat: number } | null;
  /** 흐르는 시간(초) — 깜빡임에 쓴다 */
  time: number;
}

type Ctx = CanvasRenderingContext2D;

/** 바탕을 칠한다 */
export function paintGround(ctx: Ctx, width: number, height: number) {
  ctx.globalAlpha = 1;
  ctx.fillStyle = LIME;
  ctx.fillRect(0, 0, width, height);
}

/** 한 층을 그린다 */
export function paintLot(ctx: Ctx, layout: Layout, scene: Scene) {
  ctx.save();
  const top = layout.top + scene.shift;
  ctx.translate(layout.left, top);
  const { cell } = layout;
  paintFloor(ctx, cell, scene);
  paintGate(ctx, cell, scene);
  for (const pillar of scene.board.pillars) paintPillar(ctx, cell, pillar.x, pillar.y);
  for (const [index] of scene.board.cars.entries())
    if (index !== scene.held) paintCar(ctx, cell, scene, index);
  if (scene.held !== null) paintCar(ctx, cell, scene, scene.held);
  if (scene.hint) paintHint(ctx, cell, scene, scene.hint);
  ctx.restore();
}

/* ─── 내부 ─────────────────────────── */

const LINE = 3;
/** 벽이 칸에서 떨어진 틈(px) */
const WALL_PAD = 5;
const TURN = Math.PI * 2;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

function rounded(ctx: Ctx, box: Box, r: number) {
  const { x, y } = box,
    right = x + box.w,
    bottom = y + box.h,
    start = x + r;
  ctx.beginPath();
  ctx.moveTo(start, y);
  ctx.arcTo(right, y, right, bottom, r);
  ctx.arcTo(right, bottom, x, bottom, r);
  ctx.arcTo(x, bottom, x, y, r);
  ctx.arcTo(x, y, right, y, r);
  ctx.closePath();
}

// 위를 가리키는 꺾쇠(^): tip 이 꼭짓점의 y
function chevron(ctx: Ctx, middle: number, tip: number, wing: number) {
  const left = middle - wing,
    right = middle + wing,
    base = tip + wing;
  ctx.beginPath();
  ctx.moveTo(left, base);
  ctx.lineTo(middle, tip);
  ctx.lineTo(right, base);
  ctx.stroke();
}

// 바닥: 층 표시, 칸 모서리의 점, 출구만 뚫린 벽
function paintFloor(ctx: Ctx, cell: number, scene: Scene) {
  const side = cell * SIZE,
    half = side / 2,
    letter = cell * 2.3,
    size = Math.round(letter);
  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;
  ctx.globalAlpha = 0.1;
  ctx.font = `800 ${size}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(scene.mark, half, half);
  ctx.globalAlpha = 0.28;
  for (let x = 1; x < SIZE; x += 1)
    for (let y = 1; y < SIZE; y += 1) {
      const px = x * cell - 1.5,
        py = y * cell - 1.5;
      ctx.fillRect(px, py, 3, 3);
    }
  ctx.globalAlpha = 1;
  // 벽: 출구의 오른쪽에서 시작해 한 바퀴 돌아 출구의 왼쪽에서 끝난다
  const lane = scene.board.cars[MINE].lane,
    gapLeft = lane * cell,
    gapRight = gapLeft + cell,
    near = -WALL_PAD,
    far = side + WALL_PAD;
  ctx.lineWidth = LINE;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(gapRight, near);
  ctx.lineTo(far, near);
  ctx.lineTo(far, far);
  ctx.lineTo(near, far);
  ctx.lineTo(near, near);
  ctx.lineTo(gapLeft, near);
  ctx.stroke();
}

// 출구: 두 기둥과 차단기(길이 뚫리면 올라간다), 그 위의 나가는 쪽 화살표
function paintGate(ctx: Ctx, cell: number, scene: Scene) {
  const lane = scene.board.cars[MINE].lane,
    left = lane * cell,
    right = left + cell,
    middle = left + cell / 2,
    tall = cell * GATE_CELLS,
    foot = -WALL_PAD,
    top = foot - tall,
    bar = foot - tall * 0.35,
    barEnd = right - 6,
    barUp = top - cell * 0.5;
  ctx.strokeStyle = INK;
  ctx.lineWidth = LINE;
  ctx.beginPath();
  ctx.moveTo(left, foot);
  ctx.lineTo(left, top);
  ctx.moveTo(right, foot);
  ctx.lineTo(right, top);
  ctx.stroke();
  ctx.lineWidth = LINE * 2;
  ctx.beginPath();
  ctx.moveTo(left, bar);
  if (scene.isOpen) ctx.lineTo(left, barUp);
  else ctx.lineTo(barEnd, bar);
  ctx.stroke();
  // 화살표는 길이 뚫렸을 때만 또렷이 깜빡인다
  const phase = scene.time * 7,
    blink = 0.75 + Math.sin(phase) * 0.25,
    wing = cell * 0.16;
  ctx.globalAlpha = scene.isOpen ? blink : 0.25;
  ctx.lineWidth = LINE;
  for (const lift of [0.1, 0.36]) {
    const tip = top - cell * lift - wing;
    chevron(ctx, middle, tip, wing);
  }
  ctx.globalAlpha = 1;
}

// 기둥: 못 미는 것 — 꽉 찬 네모에 빗금
function paintPillar(ctx: Ctx, cell: number, x: number, y: number) {
  const pad = cell * 0.17,
    side = cell - pad * 2,
    box = { x: x * cell + pad, y: y * cell + pad, w: side, h: side },
    left = box.x + 5,
    right = box.x + side - 5,
    top = box.y + 5,
    bottom = box.y + side - 5;
  ctx.fillStyle = INK;
  rounded(ctx, box, 4);
  ctx.fill();
  ctx.strokeStyle = LIME;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left, bottom);
  ctx.lineTo(right, top);
  ctx.stroke();
}

// 차의 네모(px): 보이는 자리에서
function boxOf(cell: number, car: Car, at: number): Box {
  const pad = cell * 0.07,
    long = car.length * cell - pad * 2,
    short = cell - pad * 2,
    isAcross = car.axis === "x";
  return {
    x: (isAcross ? at : car.lane) * cell + pad,
    y: (isAcross ? car.lane : at) * cell + pad,
    w: isAcross ? long : short,
    h: isAcross ? short : long,
  };
}

function paintCar(ctx: Ctx, cell: number, scene: Scene, index: number) {
  const car = scene.board.cars[index],
    isHeld = scene.held === index,
    isBumped = scene.bump !== null && scene.bump.car === index,
    box = boxOf(cell, car, scene.shown[index]),
    radius = cell * 0.2;
  ctx.save();
  if (isHeld) lift(ctx, box, radius);
  const isMine = index === MINE;
  ctx.fillStyle = isMine ? INK : LIME;
  ctx.strokeStyle = INK;
  ctx.lineWidth = LINE;
  rounded(ctx, box, radius);
  ctx.fill();
  ctx.stroke();
  if (isMine) paintMine(ctx, cell, box);
  else paintRoof(ctx, cell, car, box);
  if (isBumped && scene.bump) {
    ctx.globalAlpha = scene.bump.power * 0.45;
    ctx.fillStyle = INK;
    rounded(ctx, box, radius);
    ctx.fill();
  }
  ctx.restore();
}

// 든 차는 살짝 커지고 그림자가 진다
function lift(ctx: Ctx, box: Box, radius: number) {
  const cx = box.x + box.w / 2,
    cy = box.y + box.h / 2,
    shadow = { ...box, y: box.y + 5 };
  ctx.globalAlpha = 0.2;
  ctx.fillStyle = INK;
  rounded(ctx, shadow, radius);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.translate(cx, cy);
  ctx.scale(1.04, 1.04);
  ctx.translate(-cx, -cy);
}

// 내 차: 짙게 꽉 찬 차에 나가는 쪽(위) 화살표
function paintMine(ctx: Ctx, cell: number, box: Box) {
  const middle = box.x + box.w / 2,
    wing = cell * 0.17,
    tip = box.y + cell * 0.26,
    roofW = box.w * 0.56,
    roof = { x: middle - roofW / 2, y: box.y + box.h * 0.5, w: roofW, h: box.h * 0.26 };
  ctx.strokeStyle = LIME;
  ctx.lineWidth = LINE + 1;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  chevron(ctx, middle, tip, wing);
  ctx.lineWidth = 2;
  rounded(ctx, roof, 5);
  ctx.stroke();
}

// 남의 차: 지붕 한 칸. 트럭(3칸)은 짐칸에 줄이 있다
function paintRoof(ctx: Ctx, cell: number, car: Car, box: Box) {
  const inset = cell * 0.16,
    isAcross = car.axis === "x",
    isTruck = car.length > 2,
    span = isTruck ? cell * 1.75 : cell * 0.8,
    w = isAcross ? span : box.w - inset * 2,
    h = isAcross ? box.h - inset * 2 : span,
    x = box.x + (isAcross ? box.w - inset - w : inset),
    y = box.y + (isAcross ? inset : box.h - inset - h),
    right = x + w,
    bottom = y + h;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.75;
  rounded(ctx, { x, y, w, h }, 5);
  ctx.stroke();
  if (isTruck) {
    ctx.beginPath();
    for (const part of [0.25, 0.5, 0.75]) {
      const lineX = x + w * part,
        lineY = y + h * part;
      if (isAcross) {
        ctx.moveTo(lineX, y);
        ctx.lineTo(lineX, bottom);
      } else {
        ctx.moveTo(x, lineY);
        ctx.lineTo(right, lineY);
      }
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// 짚어 주는 손짓: 차 위에 내려앉은 동그라미가 갈 칸까지 밀고 가서 뗀다
function paintHint(ctx: Ctx, cell: number, scene: Scene, hint: { move: Move; beat: number }) {
  const car = scene.board.cars[hint.move.car],
    from = boxOf(cell, car, car.at),
    to = boxOf(cell, car, hint.move.to),
    // 0~0.2 내려앉고, 0.2~0.75 밀고, 0.75~1 뗀다
    slideRaw = (hint.beat - 0.2) / 0.55,
    slideCapped = Math.min(1, slideRaw),
    slide = Math.max(0, slideCapped),
    eased = slide * slide * (3 - 2 * slide),
    x = from.x + (to.x - from.x) * eased + from.w / 2,
    y = from.y + (to.y - from.y) * eased + from.h / 2,
    fadeIn = hint.beat / 0.15,
    fadeOut = (1 - hint.beat) / 0.2,
    alpha = Math.min(1, fadeIn, fadeOut),
    radius = cell * 0.3,
    corner = cell * 0.2;
  ctx.save();
  // 갈 자리의 테두리
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  rounded(ctx, to, corner);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = alpha * 0.85;
  ctx.fillStyle = LIME;
  ctx.lineWidth = LINE + 1;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TURN);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
