import type { Kind } from "./kinds";
import { NICE_KINDS, WORK_KINDS, isNice } from "./kinds";

// 판정: 폰에서 알림이 포물선으로 튀어 오르고, 손가락이 그은 선분에 닿은 것이 꺼진다. 그리기와 소리는 모른다.
// 자리는 화면에 세운 판(가로 x, 세로 y, m) 위의 값이다 — 폰이 (0, PHONE_Y)에 있다.
// 30초 안에는 못 깬다: 나오는 일 알림의 수가 시간에 묶여 있고(rateAt), 한 획 덤은 그은 수의 0.4배를 넘지 못한다

/** 0..1 무작위 */
export type Rand = () => number;

/** 알림이 튀어나오는 폰의 높이·사라지는 높이(m) */
export const PHONE_Y = 0.95,
  EXIT_Y = 0.12;
/** 첫 알림이 떠서 기다리는 높이(m) */
export const HOVER_Y = 1.95;
/** 떨어지는 빠르기(m/s²) — 느긋해야 여러 개를 한 획에 꿸 수 있다 */
export const GRAVITY = 3.1;
/** 꼭대기 높이의 범위(m) — 엄지가 닿는 화면 가운데에서 꺾인다 */
const APEX_LOW = 1.85,
  APEX_HIGH = 2.6;
/** 닿았다고 치는 반지름(m): 꺼야 하는 것은 그림보다 넉넉하게, 반가운 것은 그림보다 작게 */
export const WORK_REACH = 0.27,
  NICE_REACH = 0.13;
/** 튀어나온 뒤 이만큼은 닿지 않는다(초) — 폰 앞에 댄 손가락에 걸려 억울하게 꺼지지 않게 */
const WORK_ARM = 0.1,
  NICE_ARM = 0.38;
/** 한 획으로 이어 긋는 사이(초). 이보다 뜸하면 새로 센다 */
export const COMBO_GAP = 0.5;
/** 한 획에 이만큼 끄면 덤 하나씩 */
const BONUS_AT: readonly number[] = [3, 5];
/** 반가운 것을 그으면 되돌아가는 수 */
export const OOPS_LOSS = 3;
/** 나오는 빠르기(초당 일 알림 수): 처음·1초마다 느는 만큼·끝 */
const RATE_START = 0.9,
  RATE_GROW = 0.016,
  RATE_TOP = 2.2;
/** 반가운 알림이 처음 나오는 때(초) — 그 전에는 긋는 것만 익힌다 */
const NICE_FROM = 8;
/** 반가운 것이 같은 묶음의 일 알림보다 늦게 나오는 만큼(초) */
const NICE_LATE = 0.3;
/** 떨어질 자리까지의 거리 가운데 이만큼은 벌어진 채로 튀어나온다 */
const START_SPREAD = 0.34;
/** 한 묶음 안에서 하나씩 튀어나오는 사이(초) */
const STAGGER = 0.11;

/** 날아가는 알림 하나 */
export interface Item {
  id: number;
  kind: Kind;
  isNice: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 도는 빠르기(라디안/초)와 지금 각 */
  spin: number;
  angle: number;
  /** 튀어나온 지(초) */
  age: number;
}

/** 곧 튀어나올 알림 */
interface Queued {
  kind: Kind;
  /** 떨어질 자리(-1..1, 판의 반너비에 곱한다) */
  land: number;
  after: number;
}

/** 한 판의 상태 */
export interface Round {
  /** 끌 수(null 이면 끝없이) */
  goal: number | null;
  count: number;
  time: number;
  items: Item[];
  isCleared: boolean;
  /** 판의 반너비(m) — 화면이 넓으면 넓게 퍼진다 */
  reach: number;
  /** 지금 긋는 획: 이어 끈 수·마지막으로 끈 때·반가운 것을 그어 끊겼나 */
  strokeHits: number;
  strokeAt: number;
  isBladeBroken: boolean;
  /** 기록: 끈 수·놓친 수·그어 버린 반가운 것·한 획에 가장 많이 끈 수 */
  cuts: number;
  missed: number;
  oops: number;
  bestCombo: number;
  /** 나온 일 알림의 수 */
  spawned: number;
  budget: number;
  nextWave: number;
  waves: number;
  hasShownNice: boolean;
  queue: Queued[];
  nextId: number;
  rand: Rand;
}

/** 판에서 일어난 일 */
export type RoundEvent =
  | { type: "spawn"; item: Item }
  /** 껐다: hits = 이 획에 이어 끈 수, bonus = 덤으로 더 꺼진 수, (dx, dy) = 그은 방향 */
  | { type: "cut"; item: Item; hits: number; bonus: number; dx: number; dy: number }
  /** 반가운 것을 그어 버렸다: lost = 되돌아간 수 */
  | { type: "oops"; item: Item; lost: number; dx: number; dy: number }
  /** 일 알림을 놓쳤다 */
  | { type: "miss"; item: Item }
  /** 반가운 것이 무사히 도착했다 */
  | { type: "safe"; item: Item }
  | { type: "clear" };

/** 새 판. 첫 알림 하나가 폰 위에 떠서 첫 손길을 기다린다 */
export function startRound(goal: number | null, rand: Rand, reach = 0.68): Round {
  const round: Round = {
    goal,
    count: 0,
    time: 0,
    items: [],
    isCleared: false,
    reach,
    strokeHits: 0,
    strokeAt: -9,
    isBladeBroken: false,
    cuts: 0,
    missed: 0,
    oops: 0,
    bestCombo: 0,
    spawned: 1,
    budget: 0,
    nextWave: 1,
    waves: 0,
    hasShownNice: false,
    queue: [],
    nextId: 2,
    rand,
  };
  // 가만히 떠 있다가 시계가 돌면 살짝 솟았다 떨어진다 — 아무 데나 눌러 시작해도 그을 틈이 있다
  round.items.push({
    id: 1,
    kind: "chat",
    isNice: false,
    x: 0,
    y: HOVER_Y,
    vx: 0,
    vy: 1.5,
    spin: 0.5,
    angle: -0.12,
    age: 1,
  });
  return round;
}

/** 첫 손길을 기다리는 동안: 떠 있는 첫 알림이 둥실거린다(time = 기다린 시간) */
export function idleRound(round: Round, time: number) {
  const [first] = round.items;
  if (!first) return;
  const phase = time * 2.6,
    slow = phase * 0.5;
  first.y = HOVER_Y + Math.sin(phase) * 0.045;
  first.angle = -0.12 + Math.sin(slow) * 0.08;
}

/** 그 시각에 일 알림이 나오는 빠르기(초당) */
export function rateAt(time: number): number {
  const grown = RATE_START + RATE_GROW * time;
  return Math.min(RATE_TOP, grown);
}

/** dt 초를 흘린다 */
export function stepRound(round: Round, dt: number): RoundEvent[] {
  const events: RoundEvent[] = [];
  if (round.isCleared) return events;
  round.time += dt;
  round.budget += rateAt(round.time) * dt;
  if (round.budget >= round.nextWave) planWave(round);
  launchQueued(round, dt, events);
  const flying: Item[] = [];
  for (const item of round.items) {
    item.age += dt;
    item.vy -= GRAVITY * dt;
    item.x += item.vx * dt;
    item.y += item.vy * dt;
    item.angle += item.spin * dt;
    const isGone = item.vy < 0 && item.y < EXIT_Y;
    if (!isGone) {
      flying.push(item);
      continue;
    }
    if (item.isNice) events.push({ type: "safe", item });
    else {
      round.missed += 1;
      events.push({ type: "miss", item });
    }
  }
  round.items = flying;
  return events;
}

/** 새 획을 시작한다(손가락이 닿았다) */
export function beginStroke(round: Round) {
  round.strokeHits = 0;
  round.isBladeBroken = false;
}

/** (ax, ay)에서 (bx, by)까지 그었다. 닿은 것이 꺼진다 — 목표를 채우면 그 자리에서 멈춘다 */
export function slashRound(
  round: Round,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): RoundEvent[] {
  const events: RoundEvent[] = [];
  if (round.isCleared || round.isBladeBroken) return events;
  const sx = bx - ax,
    sy = by - ay,
    length = Math.hypot(sx, sy),
    safe = length || 1,
    dx = sx / safe,
    dy = sy / safe;
  // 선분을 따라 먼저 닿는 것부터 — 반가운 것 뒤에 있던 것은 끊긴 획에 꺼지지 않는다
  const touched = round.items
    .filter((item) => isTouched(item, ax, ay, bx, by))
    .sort((a, b) => along(a, ax, ay, dx, dy) - along(b, ax, ay, dx, dy));
  for (const item of touched) {
    round.items = round.items.filter((other) => other !== item);
    if (item.isNice) {
      const lost = Math.min(OOPS_LOSS, round.count);
      round.count -= lost;
      round.oops += 1;
      round.strokeHits = 0;
      round.isBladeBroken = true;
      events.push({ type: "oops", item, lost, dx, dy });
      break;
    }
    const isChained = round.time - round.strokeAt <= COMBO_GAP;
    round.strokeHits = isChained ? round.strokeHits + 1 : 1;
    round.strokeAt = round.time;
    round.bestCombo = Math.max(round.bestCombo, round.strokeHits);
    const bonus = BONUS_AT.includes(round.strokeHits) ? 1 : 0;
    round.cuts += 1;
    round.count += 1 + bonus;
    events.push({ type: "cut", item, hits: round.strokeHits, bonus, dx, dy });
    if (round.goal !== null && round.count >= round.goal) {
      round.count = round.goal;
      round.isCleared = true;
      events.push({ type: "clear" });
      break;
    }
  }
  return events;
}

/* ─── 내부 ─────────────────────────── */

function isTouched(item: Item, ax: number, ay: number, bx: number, by: number): boolean {
  const arm = item.isNice ? NICE_ARM : WORK_ARM;
  if (item.age < arm) return false;
  const reach = item.isNice ? NICE_REACH : WORK_REACH;
  return distanceToSegment(item.x, item.y, ax, ay, bx, by) <= reach;
}

function along(item: Item, ax: number, ay: number, dx: number, dy: number): number {
  return (item.x - ax) * dx + (item.y - ay) * dy;
}

function distanceToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const sx = bx - ax,
    sy = by - ay,
    squared = sx * sx + sy * sy;
  const raw = squared > 0 ? ((px - ax) * sx + (py - ay) * sy) / squared : 0,
    capped = Math.min(1, raw),
    t = Math.max(0, capped);
  const offX = px - ax - sx * t,
    offY = py - ay - sy * t;
  return Math.hypot(offX, offY);
}

// 한 묶음을 짠다: 일 알림 size 개에 반가운 것이 섞인다. 떨어질 자리는 칸을 나눠 서로 겹치지 않게 —
// 반가운 것만 피해서 그을 길이 늘 있다
function planWave(round: Round) {
  const { rand, time } = round;
  const size = round.nextWave;
  round.budget -= size;
  round.spawned += size;
  round.waves += 1;
  const kinds: Kind[] = [];
  for (let i = 0; i < size; i += 1) {
    const work = pick(WORK_KINDS, rand);
    kinds.push(work);
  }
  const niceCount = niceIn(round);
  for (let i = 0; i < niceCount; i += 1) {
    const roll = rand() * (kinds.length + 1),
      at = Math.floor(roll),
      nice = pick(NICE_KINDS, rand);
    kinds.splice(at, 0, nice);
  }
  const slots = kinds.map((_, i) => i);
  shuffle(slots, rand);
  // 우르르(한꺼번에)와 줄줄이(차례로)를 섞는다
  const gap = rand() < 0.45 ? 0.06 : STAGGER;
  kinds.forEach((kind, i) => {
    const cell = 2 / kinds.length,
      jitter = (rand() - 0.5) * 0.5,
      land = -1 + cell * (slots[i] + 0.5 + jitter);
    // 반가운 것은 한 박자 늦게 — 다른 알림에 묻혀 같이 그어지지 않게
    const late = isNice(kind) ? NICE_LATE : 0;
    const after = i * gap + late;
    round.queue.push({ kind, land, after });
  });
  round.nextWave = waveSize(time, rand);
}

// 이 묶음에 섞일 반가운 것의 수. 처음 하나는 혼자 천천히 나온다(무엇인지 보라고)
function niceIn(round: Round): number {
  const { rand, time } = round;
  if (time < NICE_FROM) return 0;
  if (!round.hasShownNice) {
    round.hasShownNice = true;
    return 1;
  }
  const grown = 0.3 + (time - NICE_FROM) * 0.006,
    chance = Math.min(0.55, grown);
  if (rand() >= chance) return 0;
  return time > 35 && rand() < 0.25 ? 2 : 1;
}

// 묶음의 크기: 처음엔 하나씩, 갈수록 여럿이 같이 튀어나온다(큰 묶음 앞에는 쉬는 틈이 길다)
function waveSize(time: number, rand: Rand): number {
  const roll = rand();
  if (time < 5) return 1;
  if (time < 12) return roll < 0.5 ? 1 : 2;
  if (time < 26) return roll < 0.25 ? 1 : roll < 0.65 ? 2 : 3;
  if (roll < 0.2) return 2;
  if (roll < 0.55) return 3;
  return roll < 0.85 ? 4 : 5;
}

function launchQueued(round: Round, dt: number, events: RoundEvent[]) {
  const waiting: Queued[] = [];
  for (const queued of round.queue) {
    queued.after -= dt;
    if (queued.after > 0) {
      waiting.push(queued);
      continue;
    }
    const item = launch(round, queued);
    round.items.push(item);
    events.push({ type: "spawn", item });
  }
  round.queue = waiting;
}

// 폰에서 쏘아 올린다: 꼭대기 높이와 떨어질 자리를 정하고 거기 맞는 속도를 준다
function launch(round: Round, { kind, land }: Queued): Item {
  const { rand } = round;
  // 오르는 높이로 속도를, 꼭대기에서 화면 아래까지의 거리로 떨어지는 시간을 구한다
  const apex = APEX_LOW + rand() * (APEX_HIGH - APEX_LOW),
    upSquared = 2 * GRAVITY * (apex - PHONE_Y),
    downSquared = (2 * (apex - EXIT_Y)) / GRAVITY;
  const vy = Math.sqrt(upSquared),
    air = vy / GRAVITY + Math.sqrt(downSquared);
  const nice = isNice(kind),
    turn = nice ? 1.2 : 2.6;
  // 폰 위에서 이미 조금 벌어져 나온다 — 한 점에 뭉쳐 서로를 가리지 않게
  const target = land * (round.reach - 0.12),
    from = target * START_SPREAD;
  const item: Item = {
    id: round.nextId,
    kind,
    isNice: nice,
    x: from,
    y: PHONE_Y,
    vx: (target - from) / air,
    vy,
    spin: (rand() - 0.5) * turn,
    angle: (rand() - 0.5) * 0.8,
    age: 0,
  };
  round.nextId += 1;
  return item;
}

function pick<T>(from: readonly T[], rand: Rand): T {
  const roll = rand() * from.length,
    at = Math.floor(roll),
    last = from.length - 1;
  return from[at < last ? at : last];
}

function shuffle(list: number[], rand: Rand) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const roll = rand() * (i + 1),
      j = Math.floor(roll);
    [list[i], list[j]] = [list[j], list[i]];
  }
}
