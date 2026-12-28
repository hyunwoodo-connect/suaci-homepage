import { INK, LIME } from "@/lib/game-kit/theme";

import type { Board, Car, Move } from "./board";
import { MINE, SIZE } from "./board";
import type { Layout } from "./layout";
import { GATE_CELLS } from "./layout";
import { PUSHES_LOW } from "./rules";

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
  /** 막아서 덜컹이는 차와 그 세기(0..1), 밀린 쪽(칸의 방향 — 움직임을 줄였으면 0). 벽·기둥이 막았으면 car 는 null */
  bump: Bump | null;
  /** 먼저 밀어야 할 차 — 테두리가 깜빡인다 */
  nudge: number | null;
  /** 내 차의 길이 뚫린 지 몇 초 됐나 — 차단기가 올라가고 나가는 길에 화살표가 켜진다. 막혀 있으면 null */
  openFor: number | null;
  /** 마지막 층인가 — 길이 뚫리는 순간이 더 크다 */
  isLast: boolean;
  /** 전화가 오기 전까지 남은 밀기와 처음에 받은 밀기. 제한이 없는 층이면 null */
  pushes: { left: number; of: number } | null;
  /** 짚어 주는 한 수와 그 손짓의 진행(0..1 을 되풀이) */
  hint: { move: Move; beat: number } | null;
  /** 흐르는 시간(초) — 깜빡임에 쓴다 */
  time: number;
}

/** 전화가 온 장면: 울린 만큼(0..1) · 걷히는 만큼(0..1) · 떠는 세기(움직임을 줄였으면 0) */
export interface Call {
  ring: number;
  fade: number;
  shake: number;
}

/** 덜컹임 */
export interface Bump {
  car: number | null;
  power: number;
  dx: number;
  dy: number;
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
  if (scene.openFor !== null) paintWayOut(ctx, cell, scene, scene.openFor);
  if (scene.pushes) paintPushes(ctx, cell, scene, scene.pushes);
  for (const pillar of scene.board.pillars) paintPillar(ctx, cell, pillar.x, pillar.y);
  for (const [index] of scene.board.cars.entries())
    if (index !== scene.held) paintCar(ctx, cell, scene, index);
  if (scene.held !== null) paintCar(ctx, cell, scene, scene.held);
  if (scene.hint) paintHint(ctx, cell, scene, scene.hint);
  ctx.restore();
}

/** 전화가 왔다: 주차장을 흐리게 덮고 한가운데서 전화기가 울린다 */
export function paintCall(ctx: Ctx, layout: Layout, call: Call) {
  const { cell } = layout,
    side = cell * SIZE,
    middle = side / 2,
    popRaw = call.ring / 0.12,
    pop = Math.min(1, popRaw),
    shown = pop * (1 - call.fade),
    // 몇 번 떨고 잠깐 쉰다 — 진짜 전화처럼
    slow = call.ring * 15,
    fast = call.ring * 46,
    burst = Math.sin(slow),
    held = Math.max(0, burst),
    buzzing = Math.sin(fast) * held,
    tremble = buzzing * call.shake,
    glow = shown * Math.abs(buzzing),
    veil = side + WALL_PAD * 2,
    phoneY = middle - cell * 0.35;
  ctx.save();
  ctx.translate(layout.left, layout.top);
  ctx.globalAlpha = shown * 0.72;
  ctx.fillStyle = LIME;
  ctx.fillRect(-WALL_PAD, -WALL_PAD, veil, veil);
  ctx.translate(middle, phoneY);
  ctx.globalAlpha = shown;
  paintPhone(ctx, cell, pop, tremble);
  paintRings(ctx, cell, call.ring, glow);
  const size = cell * 0.36,
    font = Math.round(size),
    lineY = cell * 1.55;
  ctx.globalAlpha = shown;
  ctx.fillStyle = INK;
  ctx.font = `800 ${font}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(CALL_LINE, 0, lineY);
  ctx.restore();
}

/* ─── 내부 ─────────────────────────── */

/** 전화가 왔을 때 전화기 아래의 한 줄 */
const CALL_LINE = "차 좀 빼 주세요";
const LINE = 3;

// 울리는 전화기(가운데가 0, 0): 화면에 차 한 대가 떠 있다
function paintPhone(ctx: Ctx, cell: number, pop: number, buzzing: number) {
  const w = cell * 1.25,
    h = cell * 2.1,
    pad = cell * 0.14,
    body = { x: -w / 2, y: -h / 2, w, h },
    screen = { x: body.x + pad, y: body.y + pad * 1.6, w: w - pad * 2, h: h - pad * 4.4 },
    car = { x: -cell * 0.24, y: -cell * 0.62, w: cell * 0.48, h: cell * 0.86 },
    scale = 0.8 + pop * 0.2,
    tilt = buzzing * 0.16,
    bodyR = cell * 0.22,
    screenR = cell * 0.1,
    carR = cell * 0.12,
    buttonY = h / 2 - pad * 1.5,
    buttonR = pad * 0.62;
  ctx.save();
  ctx.rotate(tilt);
  ctx.scale(scale, scale);
  ctx.fillStyle = INK;
  rounded(ctx, body, bodyR);
  ctx.fill();
  ctx.fillStyle = LIME;
  rounded(ctx, screen, screenR);
  ctx.fill();
  ctx.fillStyle = INK;
  rounded(ctx, car, carR);
  ctx.fill();
  ctx.fillStyle = LIME;
  ctx.beginPath();
  ctx.arc(0, buttonY, buttonR, 0, TURN);
  ctx.fill();
  ctx.restore();
}

// 울림: 전화기 양옆으로 번지는 호
function paintRings(ctx: Ctx, cell: number, ring: number, alpha: number) {
  const left = Math.PI - 0.5,
    leftEnd = Math.PI + 0.5;
  ctx.strokeStyle = INK;
  ctx.lineWidth = LINE + 1;
  ctx.lineCap = "round";
  for (const [at, reach] of [0.95, 1.25].entries()) {
    const beat = (ring * 9 + at * 0.4) % 1,
      radius = cell * reach;
    ctx.globalAlpha = alpha * (1 - beat);
    ctx.beginPath();
    ctx.arc(0, 0, radius, -0.5, 0.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, radius, left, leftEnd);
    ctx.stroke();
  }
}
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
    long = cell - 6,
    // 뚫리는 순간 차단기가 휙 올라간다(조금 넘쳤다 돌아온다)
    swing = scene.openFor === null ? 0 : swingOf(scene.openFor),
    angle = (swing * Math.PI) / 2,
    barX = left + Math.cos(angle) * long,
    barY = bar - Math.sin(angle) * long;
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
  ctx.lineTo(barX, barY);
  ctx.stroke();
  // 화살표는 길이 뚫렸을 때만 또렷이 깜빡인다
  const phase = scene.time * 7,
    blink = 0.75 + Math.sin(phase) * 0.25,
    wing = cell * 0.16;
  ctx.globalAlpha = scene.openFor === null ? 0.25 : blink;
  ctx.lineWidth = LINE;
  for (const lift of [0.1, 0.36]) {
    const tip = top - cell * lift - wing;
    chevron(ctx, middle, tip, wing);
  }
  ctx.globalAlpha = 1;
}

/** 차단기가 다 올라가는 데 걸리는 시간(초) · 마지막 층의 차단기에서 빛살이 퍼지는 시간(초) */
const SWING_S = 0.32,
  BURST_S = 0.7;

// 차단기가 올라간 만큼(0..1, 잠깐 1을 넘는다)
function swingOf(openFor: number): number {
  const ratio = openFor / SWING_S,
    t = Math.min(1, ratio) - 1;
  return 1 + 2.4 * t * t * t + 1.4 * t * t;
}

// 뚫린 길: 내 차 앞에서 출구까지 화살표가 차례로 켜지며 위로 흐른다. 마지막 층은 차단기에서 빛살이 퍼진다
function paintWayOut(ctx: Ctx, cell: number, scene: Scene, openFor: number) {
  const mine = scene.board.cars[MINE],
    middle = mine.lane * cell + cell / 2,
    wing = cell * 0.2,
    head = Math.round(scene.shown[MINE]);
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = LINE + 1;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let row = head - 1; row >= 0; row -= 1) {
    const order = head - 1 - row,
      // 아래 칸부터 켜지고, 켜진 뒤에는 위로 흐르듯 깜빡인다
      lit = openFor * 14 - order,
      phase = scene.time * 8 - order * 1.1,
      wave = Math.sin(phase),
      tip = row * cell + cell * 0.5 - wing / 2;
    if (lit <= 0) continue;
    ctx.globalAlpha = Math.min(1, lit) * (0.55 + wave * 0.3);
    chevron(ctx, middle, tip, wing);
  }
  const spread = openFor / BURST_S;
  if (scene.isLast && spread < 1) paintBurst(ctx, cell, middle, spread);
  ctx.restore();
}

// 차단기 위로 퍼지는 빛살(위쪽 반원으로만 — 아래는 주차장이다). spread 는 퍼진 만큼(0..1)
function paintBurst(ctx: Ctx, cell: number, middle: number, spread: number) {
  const centerY = -WALL_PAD - cell * GATE_CELLS * 0.5,
    near = cell * (0.55 + spread * 0.5),
    far = near + cell * 0.3 * (1 - spread);
  ctx.globalAlpha = 1 - spread;
  ctx.beginPath();
  for (let ray = 0; ray < 9; ray += 1) {
    const turn = Math.PI + (ray / 8) * Math.PI,
      cos = Math.cos(turn),
      sin = Math.sin(turn),
      fromX = middle + cos * near,
      fromY = centerY + sin * near,
      toX = middle + cos * far,
      toY = centerY + sin * far;
    ctx.moveTo(fromX, fromY);
    ctx.lineTo(toX, toY);
  }
  ctx.stroke();
}

// 남은 밀기: 출구 옆 벽 위에 전화기와 눈금. 밀 때마다 한 칸씩 꺼지고, 얼마 안 남으면 깜빡인다
function paintPushes(ctx: Ctx, cell: number, scene: Scene, pushes: { left: number; of: number }) {
  const lane = scene.board.cars[MINE].lane,
    side = cell * SIZE,
    // 출구의 넓은 쪽 옆에 둔다
    isRight = lane < SIZE / 2,
    from = isRight ? (lane + 1) * cell + cell * 0.45 : 0,
    to = isRight ? side : lane * cell - cell * 0.45,
    middleY = -WALL_PAD - cell * GATE_CELLS * 0.5,
    phoneW = cell * 0.24,
    phoneH = cell * 0.42,
    phone = { x: -phoneW / 2, y: -phoneH / 2, w: phoneW, h: phoneH },
    glass = { x: -phoneW * 0.3, y: -phoneH * 0.32, w: phoneW * 0.6, h: phoneH * 0.5 },
    phoneR = cell * 0.06,
    isLow = pushes.left <= PUSHES_LOW,
    blinkPhase = scene.time * 12,
    shakePhase = scene.time * 40,
    blink = 0.6 + Math.sin(blinkPhase) * 0.4,
    shake = Math.sin(shakePhase) * 0.14,
    phoneX = from + phoneW / 2,
    barFrom = from + phoneW + cell * 0.16,
    step = (to - barFrom) / pushes.of,
    third = step * 0.3,
    gap = Math.min(3, third),
    tall = cell * 0.3;
  ctx.save();
  ctx.translate(phoneX, middleY);
  if (isLow) ctx.rotate(shake);
  ctx.fillStyle = INK;
  rounded(ctx, phone, phoneR);
  ctx.fill();
  ctx.fillStyle = LIME;
  ctx.fillRect(glass.x, glass.y, glass.w, glass.h);
  ctx.restore();
  ctx.save();
  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  for (let at = 0; at < pushes.of; at += 1) {
    const x = barFrom + at * step,
      box = { x, y: middleY - tall / 2, w: step - gap, h: tall },
      isLeft = at < pushes.left;
    rounded(ctx, box, 2);
    if (isLeft) {
      ctx.globalAlpha = isLow ? blink : 1;
      ctx.fill();
    } else {
      ctx.globalAlpha = 0.3;
      ctx.stroke();
    }
  }
  ctx.restore();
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
    bump = scene.bump !== null && scene.bump.car === index ? scene.bump : null,
    box = boxOf(cell, car, scene.shown[index]),
    radius = cell * 0.2;
  ctx.save();
  if (bump) {
    // 밀린 쪽으로 크게 튀었다 돌아온다
    const swing = bump.power * Math.PI,
      jolt = Math.sin(swing) * cell * JOLT,
      joltX = bump.dx * jolt,
      joltY = bump.dy * jolt;
    ctx.translate(joltX, joltY);
  }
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
  if (bump) flash(ctx, box, radius, bump.power);
  if (scene.nudge === index) {
    const phase = scene.time * 7,
      pulse = 0.35 + Math.sin(phase) * 0.35;
    flash(ctx, box, radius, pulse);
  }
  ctx.restore();
}

/** 덜컹일 때 튀는 거리(칸) */
const JOLT = 0.16;

// "이 차": 속이 짙어지고 바깥으로 굵은 테두리가 번쩍인다
function flash(ctx: Ctx, box: Box, radius: number, power: number) {
  const grow = 2 + power * 4,
    ring = { x: box.x - grow, y: box.y - grow, w: box.w + grow * 2, h: box.h + grow * 2 };
  ctx.globalAlpha = power * 0.45;
  ctx.fillStyle = INK;
  rounded(ctx, box, radius);
  ctx.fill();
  ctx.globalAlpha = power;
  ctx.strokeStyle = INK;
  ctx.lineWidth = LINE + power * 4;
  const ringR = radius + grow;
  rounded(ctx, ring, ringR);
  ctx.stroke();
  ctx.globalAlpha = 1;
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
