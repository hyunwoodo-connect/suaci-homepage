import type { Kind } from "./kinds";
import { NICE_KINDS, WORK_KINDS, isNice } from "./kinds";

// 판정: 폰에서 알림이 포물선으로 튀어 오르고, 손가락이 그은 선분에 닿은 것이 꺼진다. 그리기와 소리는 모른다.
// 자리는 화면에 세운 판(가로 x, 세로 y, m) 위의 값이다 — 폰이 (0, PHONE_Y)에 있다.
// 빨리 끄면 빨리 나온다: 날고 있는 일 알림을 다 끄면 다음 묶음이 앞당겨진다 — 기록은 손이 정한다.
// 묶음의 차례(크기·반가운 것)는 판마다 같다 — 기록이 운에 달리지 않게. 무엇이 어디로 나는지만 무작위다.
// 30초 안에는 못 깬다: 나온 일 알림의 수는 capAt(시간)을 넘지 못하고, 한 획 덤은 그은 수의 0.4배를 넘지 못한다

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
/** 꼭대기는 화면 위 단추 줄에서 이만큼 아래(m), 꼭대기 높이의 폭은 적어도 이만큼(m) */
const HEADROOM = 0.35,
  APEX_SPAN = 0.45;
/** 화면 위 단추 줄의 아래 끝(m) — 화면이 알려 주기 전의 값 */
export const CEILING = 3.2;
/** 닿았다고 치는 반지름(m): 꺼야 하는 것은 그림보다 넉넉하게, 반가운 것은 그림보다 작게 */
export const WORK_REACH = 0.27,
  NICE_REACH = 0.13;
/** 튀어나온 뒤 이만큼은 닿지 않는다(초) — 폰 앞에 댄 손가락에 걸려 억울하게 꺼지지 않게 */
const WORK_ARM = 0.26,
  NICE_ARM = 0.38;
/** 한 획으로 이어 긋는 사이(초). 이보다 뜸하면 새로 센다 */
export const COMBO_GAP = 0.5;
/** 한 획에 이만큼 끄면 덤 하나씩 */
const BONUS_AT: readonly number[] = [4];
/** 반가운 것을 그으면 되돌아가는 수 */
export const OOPS_LOSS = 3;
/** 가만히 둬도 나오는 빠르기(초당 일 알림 수): 처음·1초마다 느는 만큼·끝 */
const RATE_START = 0.55,
  RATE_GROW = 0.014,
  RATE_TOP = 1.3;
/** 묶음을 다 껐을 때 다음 묶음이 더 빨리 차는 만큼(초당) — 묶음이 다 나온 지 QUICK 초 안에 껐으면 다, SLOW 초를 넘겼으면 0 */
const RUSH = 12,
  QUICK = 0.5,
  SLOW = 0.9;
/** 그 시각까지 나올 수 있는 일 알림의 상한: 처음 몇 개 + 초당 몇 개 */
const CAP_START = 1,
  CAP_RATE = 1.8;
/** 묶음의 차례 [일 알림 수, 반가운 것 수]: 하나씩 → 반가운 것이 혼자 한 번 → 점점 여럿 */
const OPENING: readonly Wave[] = [
  [1, 0],
  [1, 0],
  [1, 0],
  [2, 0],
  [1, 0],
  [2, 0],
  [0, 1],
  [2, 0],
  [2, 1],
  [3, 0],
  [2, 1],
  [3, 0],
  [3, 1],
  [2, 0],
  [4, 0],
  [3, 1],
];
/** 그 뒤로 되풀이되는 차례 */
const LOOP: readonly Wave[] = [
  [3, 0],
  [4, 1],
  [2, 1],
  [5, 0],
  [3, 1],
  [4, 0],
  [3, 2],
  [5, 1],
];
/** 반가운 것이 혼자 나온 뒤 다음 묶음을 미루는 만큼(알림 수) */
const ALONE = 1;
/** 반가운 것이 같은 묶음의 일 알림보다 늦게 나오는 만큼(초) */
const NICE_LATE = 0.3;
/** 떨어질 자리까지의 거리 가운데 이만큼은 벌어진 채로 튀어나온다 */
const START_SPREAD = 0.7;
/** 한 묶음 안에서 하나씩 튀어나오는 사이(초): 줄줄이·우르르 */
const STAGGER = 0.13,
  BURST = 0.1;

/** 한 묶음: [일 알림 수, 반가운 것 수] */
type Wave = readonly [number, number];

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
  /** 꼭대기 높이(0 낮게 .. 1 높게) */
  lift: number;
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
  /** 화면 위 단추 줄의 아래 끝(m) — 꼭대기가 그 밑으로 들어가지 않는다 */
  ceiling: number;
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
  /** 지금까지 나온 묶음의 수 */
  waves: number;
  /** 이번 묶음에서 놓친 것이 있나 */
  hasMissed: boolean;
  /** 이번 묶음의 마지막 알림이 튀어나온 때, 이번 묶음을 다 꺼서 얻은 재촉(초당). 아직 날고 있으면 null */
  launchedAt: number;
  rush: number | null;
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
  const ceiling = CEILING;
  const round: Round = {
    goal,
    count: 0,
    time: 0,
    items: [],
    isCleared: false,
    reach,
    ceiling,
    strokeHits: 0,
    strokeAt: -9,
    isBladeBroken: false,
    cuts: 0,
    missed: 0,
    oops: 0,
    bestCombo: 0,
    spawned: 1,
    budget: 0,
    waves: 0,
    launchedAt: 0,
    hasMissed: false,
    rush: null,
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
    vy: 1,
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

/** 그 시각에 일 알림이 저절로 나오는 빠르기(초당) */
export function rateAt(time: number): number {
  const grown = RATE_START + RATE_GROW * time;
  return Math.min(RATE_TOP, grown);
}

/** 그 시각까지 나올 수 있는 일 알림의 상한 — 아무리 빨리 꺼도 이보다 많이 나오지 않는다 */
export function capAt(time: number): number {
  return CAP_START + CAP_RATE * time;
}

/** n 번째(0부터) 묶음 */
export function waveAt(index: number): Wave {
  if (index < OPENING.length) return OPENING[index];
  return LOOP[(index - OPENING.length) % LOOP.length];
}

/** dt 초를 흘린다 */
export function stepRound(round: Round, dt: number): RoundEvent[] {
  const events: RoundEvent[] = [];
  if (round.isCleared) return events;
  round.time += dt;
  const [work] = waveAt(round.waves),
    cost = work || 1;
  // 날고 있는 일 알림을 다 껐으면 다음 묶음을 앞당긴다
  const rate = rateAt(round.time) + rushOf(round),
    filled = round.budget + rate * dt;
  round.budget = filled < cost ? filled : cost;
  const room = capAt(round.time) - round.spawned;
  // 반가운 것만 나오는 묶음은 일 알림이 다 지나간 뒤에 — 처음 보는 순간에 정말 혼자 떠 있게
  const isHeld = work === 0 && hasWork(round);
  if (round.budget >= cost && room >= work && !isHeld) planWave(round);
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
      round.hasMissed = true;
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
      // 방해 금지가 켜졌다: 날던 것도 나오려던 것도 판에서 사라진다(그림은 따로 스러진다)
      round.items = [];
      round.queue = [];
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

// 이번 묶음을 다 껐으면 다음 묶음을 재촉한다 — 빨리 껐을수록 세게. 놓쳐서 빈 판은 재촉하지 않는다
function rushOf(round: Round): number {
  if (hasWork(round)) return 0;
  if (round.rush === null) {
    const took = round.time - round.launchedAt,
      quick = (SLOW - took) / (SLOW - QUICK),
      capped = quick < 1 ? quick : 1;
    round.rush = round.hasMissed || capped < 0 ? 0 : RUSH * capped;
  }
  return round.rush;
}

function hasWork(round: Round): boolean {
  const isFlying = round.items.some((item) => !item.isNice),
    isQueued = round.queue.some((queued) => !isNice(queued.kind));
  return isFlying || isQueued;
}

// 한 묶음을 짠다. 떨어질 자리는 칸을 나눠 서로 겹치지 않게 — 반가운 것만 피해서 그을 길이 늘 있다
function planWave(round: Round) {
  const { rand } = round;
  const [work, nice] = waveAt(round.waves);
  // 반가운 것이 혼자 나온 뒤에는 잠깐 조용하다 — 무엇인지 볼 틈
  round.budget = work > 0 ? 0 : -ALONE;
  round.rush = work > 0 ? null : 0;
  round.hasMissed = false;
  round.spawned += work;
  round.waves += 1;
  const kinds: Kind[] = [];
  for (let i = 0; i < work; i += 1) {
    const kind = pick(WORK_KINDS, rand);
    kinds.push(kind);
  }
  for (let i = 0; i < nice; i += 1) {
    const roll = rand() * (kinds.length + 1),
      at = Math.floor(roll),
      kind = pick(NICE_KINDS, rand);
    kinds.splice(at, 0, kind);
  }
  const slots = kinds.map((_, i) => i);
  shuffle(slots, rand);
  // 우르르(한꺼번에)와 줄줄이(차례로)를 섞는다. 넷부터는 늘 차례로 — 한 덩어리로 뭉치지 않게
  const isBurst = kinds.length < 4 && rand() < 0.45,
    gap = isBurst ? BURST : STAGGER,
    cell = 2 / kinds.length;
  kinds.forEach((kind, i) => {
    const jitter = (rand() - 0.5) * 0.5,
      land = -1 + cell * (slots[i] + 0.5 + jitter);
    // 반가운 것은 한 박자 늦게 — 다른 알림에 묻혀 같이 그어지지 않게
    const late = isNice(kind) && work > 0 ? NICE_LATE : 0;
    const after = i * gap + late;
    // 먼저 나온 것이 더 높이 오른다 — 뒤따르는 것이 따라잡아 겹치지 않게
    const lift = 1 - (i + rand() * 0.6) / kinds.length;
    round.queue.push({ kind, land, lift, after });
  });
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
    if (!item.isNice) round.launchedAt = round.time;
    round.items.push(item);
    events.push({ type: "spawn", item });
  }
  round.queue = waiting;
}

// 폰에서 쏘아 올린다: 꼭대기 높이와 떨어질 자리를 정하고 거기 맞는 속도를 준다
function launch(round: Round, { kind, land, lift }: Queued): Item {
  const { rand } = round;
  // 오르는 높이로 속도를, 꼭대기에서 화면 아래까지의 거리로 떨어지는 시간을 구한다
  const roof = round.ceiling - HEADROOM,
    high = roof < APEX_HIGH ? roof : APEX_HIGH,
    floor = high - APEX_SPAN,
    low = floor < APEX_LOW ? floor : APEX_LOW;
  const apex = low + lift * (high - low),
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
