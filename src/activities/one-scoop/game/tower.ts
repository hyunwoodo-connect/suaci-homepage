import type { Swing, SwingPlan } from "./swing";
import { swingAt, swingX } from "./swing";

// 쌓기의 판정: 스쿠퍼에서 떨어진 스쿱이 탑 꼭대기의 어디에 얹히나, 탑은 얼마나 휘었고 언제 쏟아지나.
// 그리는 것은 모른다 — 일어난 일(TowerEvent)만 돌려준다. 길이는 m, 시간은 초

/** 스쿱의 반지름과 한 스쿱이 높이는 만큼(m) */
export const SCOOP_RADIUS = 0.42,
  SCOOP_STEP = 0.52;
/** 떨어뜨린 뒤 다음 스쿱이 준비되기까지. 여기에 스쿠퍼가 끝에서 꼭대기 위까지 오는 시간이 더해져
 * '아무리 빨라도 30초'를 지킨다(가장 서두르는 봇으로 잰다 — tower.test) */
export const REFILL = 1.2;
/** 딱을 이으면 다음 스쿱이 빨리 온다: 이어 맞힌 수마다 이만큼(초)씩, 이 수까지 — 좁은 딱을 노릴지 넉넉히 얹을지가 시간의 선택이 된다 */
const QUICK_STEP = 0.02,
  QUICK_MOST = 5;
/** 딱 맞지 않으면 다음 스쿱이 이만큼 늦는다 — 연속으로 맞히는 사람이 빠르다 */
const LATE = 0.85;
/** 이만큼 벗어나도 얹힌다. 더 벗어나면 미끄러지고, GRAZE 안이면 꼭대기를 건드려 같이 떨어진다 */
const HOLD = 0.43,
  GRAZE = 0.8;
/** 오래 걸리는 판은 봐준다: 이때(초)부터 차츰 더 벗어나도 얹히고, 다 차면 이만큼(m) 더 — 서툰 사람도 2분 안에 끝나게 */
const MERCY_FROM = 55,
  MERCY_OVER = 35,
  MERCY_HOLD = 0.16;
/** 건드렸을 때·기울어 쏟아질 때 같이 떨어지는 수 */
/** 이만큼 쌓기 전에는 스쳐도 잃지 않는다 */
const LEARNING = 3;
const GRAZE_LOSS = 1,
  TOPPLE_LOSS = 2;
/** '딱'의 너비(m): 처음과, 이어서 맞힐 때마다 넓어지는 만큼·그 끝 */
const SNAP = 0.085,
  SNAP_GROWTH = 0.012,
  SNAP_MOST = 0.14;
/** 이어서 맞히면 두툼해지는 크기의 끝 */
const SIZE_GROWTH = 0.04,
  SIZE_MOST = 1.2;
/** 탑 무게의 가운데가 콘에서 이만큼 벗어나면 휘청, 더 벗어나면 쏟아진다(m) */
const LEAN_WARN = 0.16,
  LEAN_LIMIT = 0.25;
/** 딱 붙으면 탑이 펴진다: 벗어난 만큼에 곱하는 몫과, 아무리 휘었어도 이 기울기 아래로(쏟아지는 선의 몫) */
const SNAP_STRAIGHTEN = 0.8,
  SNAP_LEAN = 0.85;
/** 빈 콘은 깔때기다: 첫 스쿱은 벗어난 만큼의 이 몫만, 많아도 이만큼만(m) 비껴 앉는다 */
const SEAT_SHARE = 0.25,
  SEAT_MOST = 0.1;
/** 휘청하고 나서 쏟아지기까지(초) — 놀랄 틈 */
const TEETER = 0.55;
/** 쏟아진 것을 보여 주는 시간(초) */
const SPILL_PAUSE = 1,
  MISS_PAUSE = 0.35;
/** 탑이 흔들리는 용수철: 빳빳함과 잦아듦 */
const STIFF = 34,
  DAMP = 2.1;
/** 얹힌 자리가 벗어난 만큼 탑을 미는 세기 */
const KICK = 2.9;
/** 비둘기가 앉는 스쿱(지금 쌓인 수)·바람이 부는 구간 */
const BIRD_AT: readonly number[] = [8, 10],
  WIND_FROM = 12,
  WIND_TO = 17;
const BIRD_PULL = 0.13,
  WIND_PULL = 0.14,
  WIND_PERIOD = 3.6;

/** 쌓인 스쿱 하나 */
export interface Layer {
  id: number;
  /** 바로 아래에서 옆으로 벗어난 만큼(m) */
  offset: number;
  size: number;
}

/** 떨어지는 스쿱 */
export interface Drop {
  id: number;
  /** 스쿠퍼를 떠난 자리와 닿을 자리(m) — 빈 콘에 떨어질 때만 다르다(콘이 가운데로 받아 준다) */
  from: number;
  x: number;
  size: number;
  /** 떨어지기 시작한 지(초)·다 떨어지기까지(초) */
  time: number;
  fall: number;
}

/** play: 스쿠퍼가 오간다 · teeter: 쏟아지기 직전 · spill: 쏟아지는 것을 본다 · done: 목표를 채웠다 */
export type TowerMode = "play" | "teeter" | "spill" | "done";

/** 탑의 지금 */
export interface Tower {
  /** 목표의 수(끝없이 놀 때는 null) */
  goal: number | null;
  /** 이번 판의 스쿠퍼 움직임(없으면 설계 그대로) */
  plan: SwingPlan | undefined;
  layers: Layer[];
  drop: Drop | null;
  mode: TowerMode;
  modeTime: number;
  /** 꼭대기가 흔들려 벗어난 만큼(m)과 그 빠르기 */
  sway: number;
  swaySpeed: number;
  combo: number;
  /** 흘린 스쿱의 수 */
  spilled: number;
  nextId: number;
  swing: Swing;
  /** 스쿠퍼가 떠난 끝(-1·1)과, 준비되기까지 남은 시간·떠난 뒤 지난 시간 */
  side: number;
  refill: number;
  aloft: number;
  /** 꼭대기에 앉은 비둘기의 쪽(0 이면 없다) */
  bird: number;
  /** 바람(-1..1) */
  wind: number;
  /** 첫 스쿱을 놓은 뒤 지난 시간(초) */
  time: number;
  isWarned: boolean;
}

/** 이번 걸음에 일어난 일 */
export type TowerEvent =
  | { type: "drop" }
  | { type: "early" }
  | { type: "land"; id: number; isSnap: boolean; combo: number; off: number }
  | { type: "miss"; id: number; side: number; lost: number[] }
  | { type: "warn"; side: number }
  | { type: "topple"; side: number; lost: number[] }
  | { type: "bird"; side: number }
  | { type: "shoo" }
  | { type: "gust"; side: number }
  | { type: "clear" };

/** 빈 콘에서 시작한다 */
export function startTower(goal: number | null, plan?: SwingPlan): Tower {
  return {
    goal,
    plan,
    layers: [],
    drop: null,
    mode: "play",
    modeTime: 0,
    sway: 0,
    swaySpeed: 0,
    combo: 0,
    spilled: 0,
    nextId: 1,
    swing: swingAt(0, goal ?? 0, plan),
    side: -1,
    refill: 0,
    aloft: 0,
    bird: 0,
    wind: 0,
    time: 0,
    isWarned: false,
  };
}

/** 깬 탑 위에 목표 없이 계속 쌓는다 */
export function keepStacking(tower: Tower) {
  tower.goal = null;
  tower.mode = "play";
  tower.modeTime = 0;
  tower.combo = 0;
  nextScoop(tower, 0.8);
}

/** 스쿠퍼에 스쿱이 들려 있고 떨어뜨릴 수 있나 */
export function isReady(tower: Tower): boolean {
  return tower.mode === "play" && tower.refill <= 0 && tower.drop === null;
}

/** 스쿠퍼의 자리(m). 준비되는 동안에는 떠날 끝에서 기다린다 */
export function scooperX(tower: Tower): number {
  return swingX(tower.swing, tower.side, tower.aloft);
}

/** 다음 스쿱의 크기 — 이어서 맞힐수록 두툼하다 */
export function nextSize(tower: Tower): number {
  const grown = 1 + tower.combo * SIZE_GROWTH;
  return Math.min(SIZE_MOST, grown);
}

/** '딱'으로 치는 너비(m) */
export function snapWidth(combo: number): number {
  const grown = SNAP + combo * SNAP_GROWTH;
  return Math.min(SNAP_MOST, grown);
}

/** at 번째(0 = 맨 아래) 스쿱의 가로 자리(m): 벗어난 만큼을 쌓고, 위로 갈수록 더 흔들린다 */
export function layerX(tower: Tower, at: number): number {
  let x = 0;
  for (let i = 0; i <= at; i += 1) x += tower.layers[i]?.offset ?? 0;
  return x + tower.sway * bendAt(tower, at);
}

/** 꼭대기의 가로 자리(m). 비었으면 콘의 가운데 */
export function topX(tower: Tower): number {
  const { length } = tower.layers;
  const last = length - 1;
  return length === 0 ? 0 : layerX(tower, last);
}

/** 탑 무게의 가운데가 콘에서 벗어난 만큼(m) */
export function leanOf(layers: readonly Layer[]): number {
  if (layers.length === 0) return 0;
  let x = 0,
    sum = 0;
  for (const layer of layers) {
    x += layer.offset;
    sum += x;
  }
  return sum / layers.length;
}

/** 무너질 정도(0..1) — 1 이면 쏟아진다 */
export function dangerOf(tower: Tower): number {
  const lean = leanOf(tower.layers);
  const share = Math.abs(lean) / LEAN_LIMIT;
  return Math.min(1, share);
}

/** dt 초만큼 나아간다. isDropping: 이번에 톡 눌렀나 */
export function stepTower(tower: Tower, isDropping: boolean, dt: number): TowerEvent[] {
  const events: TowerEvent[] = [];
  // 첫 스쿱을 놓기 전에 기다린 시간은 세지 않는다 — 오래 기다렸다 시작하면 봐주기가 처음부터 커진다
  if (tower.nextId > 1) tower.time += dt;
  tower.modeTime += dt;
  blow(tower, events);
  rock(tower, dt);
  if (tower.mode === "teeter" && tower.modeTime >= TEETER) topple(tower, events);
  if (tower.mode === "spill" && tower.modeTime >= SPILL_PAUSE) setMode(tower, "play");
  if (tower.mode !== "play") return events;

  if (tower.drop) {
    tower.drop.time += dt;
    if (tower.drop.time >= tower.drop.fall) land(tower, tower.drop, events);
  }
  if (tower.refill > 0) tower.refill -= dt;
  else if (!tower.drop) tower.aloft += dt;
  if (isDropping) release(tower, events);
  return events;
}

/* ─── 내부 ─────────────────────────── */

function setMode(tower: Tower, mode: TowerMode) {
  tower.mode = mode;
  tower.modeTime = 0;
}

// 아래는 버티고 위가 흔들린다
function bendAt(tower: Tower, at: number): number {
  const share = (at + 1) / Math.max(1, tower.layers.length);
  return Math.pow(share, 1.4);
}

function release(tower: Tower, events: TowerEvent[]) {
  if (!isReady(tower)) {
    if (tower.refill > 0 && !tower.drop) events.push({ type: "early" });
    return;
  }
  const from = scooperX(tower),
    size = nextSize(tower),
    x = tower.layers.length === 0 ? seatOf(from) : from;
  tower.drop = { id: tower.nextId, from, x, size, time: 0, fall: tower.swing.fall };
  tower.nextId += 1;
  tower.refill = refillOf(tower.combo);
  events.push({ type: "drop" });
}

function land(tower: Tower, drop: Drop, events: TowerEvent[]) {
  tower.drop = null;
  const top = topX(tower),
    off = drop.x - top,
    away = Math.abs(off),
    side = Math.sign(off) || 1;
  if (tower.bird !== 0) {
    tower.bird = 0;
    events.push({ type: "shoo" });
  }
  if (away > holdOf(tower) * drop.size) {
    slip(tower, drop, away, side, events);
    return;
  }
  // 첫 스쿱의 '딱'은 스쿠퍼가 있던 자리로 본다(콘이 끌어다 준 것은 치지 않는다)
  const aimed = tower.layers.length === 0 ? Math.abs(drop.from) : away;
  const isSnap = aimed <= snapWidth(tower.combo);
  tower.combo = isSnap ? tower.combo + 1 : 0;
  if (!isSnap) for (const layer of tower.layers) layer.offset *= 0.97;
  const offset = isSnap ? 0 : off,
    before = leanOf(tower.layers);
  tower.layers.push({ id: drop.id, offset, size: drop.size });
  if (isSnap) straighten(tower.layers, before);
  if (isSnap) {
    tower.sway *= 0.35;
    tower.swaySpeed *= 0.25;
  } else tower.swaySpeed += off * KICK;
  events.push({ type: "land", id: drop.id, isSnap, combo: tower.combo, off });
  settle(tower, events);
}

// 얹힌 뒤: 너무 휘었나, 다 쌓았나, 무엇이 찾아오나
function settle(tower: Tower, events: TowerEvent[]) {
  const lean = leanOf(tower.layers),
    side = Math.sign(lean) || 1,
    count = tower.layers.length;
  // 하나뿐이면 쏟을 것이 없다. 휘청을 건너뛰고 쏟아지지는 않는다 — 한 번에 넘었으면 이번은 휘청까지만
  if (count > 1 && Math.abs(lean) >= LEAN_LIMIT && tower.isWarned) {
    tower.combo = 0;
    tower.swaySpeed += side * 1.4;
    events.push({ type: "warn", side });
    setMode(tower, "teeter");
    return;
  }
  const isLeaning = Math.abs(lean) >= LEAN_WARN;
  if (isLeaning && !tower.isWarned) events.push({ type: "warn", side });
  tower.isWarned = isLeaning;
  if (tower.goal !== null && count >= tower.goal) {
    events.push({ type: "clear" });
    setMode(tower, "done");
    return;
  }
  if (tower.goal !== null && BIRD_AT.includes(count)) {
    tower.bird = topX(tower) > 0 ? -1 : 1;
    events.push({ type: "bird", side: tower.bird });
  }
  // 배우는 동안에는 비껴 얹어도 늦지 않는다
  const isPrompt = tower.combo > 0 || count <= LEARNING;
  const rest = tower.refill + (isPrompt ? 0 : LATE);
  nextScoop(tower, rest);
}

// 얹히는 너비(m): 오래 걸린 판일수록 넓다
function holdOf(tower: Tower): number {
  const late = (tower.time - MERCY_FROM) / MERCY_OVER,
    begun = Math.max(0, late),
    mercy = Math.min(1, begun);
  return HOLD + MERCY_HOLD * mercy;
}

// 빈 콘에 떨어진 스쿱이 앉는 자리: 가운데 가까이로 끌려온다
function seatOf(from: number): number {
  const pulled = from * SEAT_SHARE,
    held = Math.min(SEAT_MOST, pulled);
  return Math.max(-SEAT_MOST, held);
}

// 딱 붙으면 탑이 곧게 펴진다 — 딱 맞히고도 쏟아지는 일이 없게 많이 휜 탑은 쏟아지는 선 아래까지 펴고,
// 새 스쿱이 얹힌 뒤의 기울기가 얹기 전(before)보다 커지지 않게 한다
function straighten(layers: Layer[], before: number) {
  const tilt = leanOf(layers),
    lean = Math.abs(tilt);
  if (lean === 0) return;
  const safe = (LEAN_LIMIT * SNAP_LEAN) / lean,
    calmer = (Math.abs(before) * SNAP_STRAIGHTEN) / lean,
    share = Math.min(SNAP_STRAIGHTEN, safe, calmer);
  for (const layer of layers) layer.offset *= share;
}

// 떨어뜨린 뒤 다음 스쿱이 준비되기까지(초): 딱을 이을수록 짧다
function refillOf(combo: number): number {
  const streak = Math.min(QUICK_MOST, combo);
  return REFILL - streak * QUICK_STEP;
}

function nextScoop(tower: Tower, refill: number) {
  const count = tower.layers.length;
  tower.swing = swingAt(count, tower.goal ?? 0, tower.plan);
  tower.side = -tower.side;
  tower.aloft = 0;
  tower.refill = refill;
}

// 미끄러진다: 꼭대기를 스쳤으면 위의 몇 개도 데려간다
function slip(tower: Tower, drop: Drop, away: number, side: number, events: TowerEvent[]) {
  const isGraze = away <= GRAZE * drop.size;
  // 배우는 동안(처음 몇 스쿱)에는 스쳐도 쌓은 것을 잃지 않는다
  const toll = tower.layers.length < LEARNING ? 0 : GRAZE_LOSS;
  const lost = isGraze ? shed(tower, toll) : [];
  tower.spilled += 1 + lost.length;
  tower.combo = 0;
  tower.swaySpeed += side * (isGraze ? 1.3 : 0.3);
  events.push({ type: "miss", id: drop.id, side, lost });
  const rest = tower.refill + MISS_PAUSE;
  nextScoop(tower, rest);
}

function topple(tower: Tower, events: TowerEvent[]) {
  const lean = leanOf(tower.layers),
    side = Math.sign(lean) || 1;
  const lost = shed(tower, TOPPLE_LOSS);
  tower.spilled += lost.length;
  tower.isWarned = false;
  // 덜어 낸 탑은 제 몸을 추스른다
  for (const layer of tower.layers) layer.offset *= 0.4;
  tower.swaySpeed = -side * 1.1;
  events.push({ type: "topple", side, lost });
  nextScoop(tower, 0.35);
  setMode(tower, "spill");
}

// 위에서 most 개까지 덜어 낸다. 맨 아래 하나는 콘에 박혀 있다
function shed(tower: Tower, most: number): number[] {
  const loose = tower.layers.length - 1,
    spare = Math.max(0, loose),
    count = Math.min(most, spare),
    kept = tower.layers.length - count;
  const lost = tower.layers.splice(kept, count);
  return lost.map((layer) => layer.id);
}

function blow(tower: Tower, events: TowerEvent[]) {
  const count = tower.layers.length,
    isWindy = tower.goal !== null && count >= WIND_FROM && count < WIND_TO;
  const was = tower.wind;
  const phase = (tower.time / WIND_PERIOD) * Math.PI * 2;
  tower.wind = isWindy ? Math.sin(phase) : 0;
  const hasTurned = isWindy && Math.abs(was) < 0.5 && Math.abs(tower.wind) >= 0.5;
  const side = Math.sign(tower.wind);
  if (hasTurned) events.push({ type: "gust", side });
}

// 꼭대기는 용수철: 바람과 비둘기가 당기는 쪽으로 쏠리며 흔들리다 잦아든다
function rock(tower: Tower, dt: number) {
  const share = tower.layers.length / 12;
  const height = Math.min(1, share);
  const pull = (tower.wind * WIND_PULL + tower.bird * BIRD_PULL) * height;
  const looseness = 1 + height * 0.9;
  const spring = ((pull - tower.sway) * STIFF) / looseness;
  tower.swaySpeed += (spring - tower.swaySpeed * DAMP) * dt;
  tower.sway += tower.swaySpeed * dt;
}
