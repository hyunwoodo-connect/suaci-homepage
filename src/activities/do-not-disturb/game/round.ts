import type { Kind } from "./kinds";
import { isNice } from "./kinds";
import { EXIT_Y, GRAVITY, launchQueued, leadFor, planWave, rateAt, waveAt } from "./waves";

export { EXIT_Y, GRAVITY, PHONE_Y, capAt, rateAt, waveAt } from "./waves";

// 판정: 폰에서 알림이 포물선으로 튀어 오르고, 손가락이 그은 선분에 닿은 것이 꺼진다. 그리기와 소리는 모른다.
// 자리는 화면에 세운 판(가로 x, 세로 y, m) 위의 값이다 — 폰이 (0, PHONE_Y)에 있다.
// 빨리 끄면 빨리 나온다: 날고 있는 일 알림을 다 끄면 다음 묶음이 앞당겨진다 — 기록은 손이 정한다.
// 가만히 둬도 나오는 빠르기는 뒤로 갈수록 오른다 — 느린 손도 2분 안에 깬다.
// 묶음의 차례(크기·반가운 것)는 판마다 같다 — 기록이 운에 달리지 않게. 무엇이 어디로 나는지만 무작위다.
// 한 묶음은 한꺼번에 부채꼴로 튀어나온다 — 한 획에 꿰면 덤. 반가운 것은 늘 맨 끝 칸에서 가장 높이 난다.
// 30초 안에는 못 깬다: 나온 일 알림의 수는 capAt(시간)을 넘지 못하고, 한 획 덤은 그은 수의 0.4배를 넘지 못한다

/** 0..1 무작위 */
export type Rand = () => number;

/** 반가운 것은 폰 높이로 내려오면 도착한 것이다(m) — 다음 묶음이 튀어나오는 길목에 남지 않는다 */
const NICE_EXIT_Y = 1.05;
/** 첫 알림이 떠서 기다리는 높이(m) */
export const HOVER_Y = 1.95;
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
const BONUS_AT: readonly number[] = [3, 5];
/** 반가운 것을 그으면 되돌아가는 수 */
export const OOPS_LOSS = 5;
/** 반가운 것을 잇달아(OOPS_SPAN 초 안에 또) 그으면 되돌아가는 수가 커진다 — 보지 않고 비비는 손은 손해만 본다. 어쩌다 한 번은 늘 OOPS_LOSS */
const OOPS_AGAIN: readonly number[] = [OOPS_LOSS, 10, 15],
  OOPS_SPAN = 15;
/** 묶음을 다 껐을 때 다음 묶음이 더 빨리 차는 만큼(초당) — 묶음이 다 나온 지 QUICK 초 안에 껐으면 다, SLOW 초를 넘겼으면 0 */
const RUSH = 14,
  QUICK = 0.5,
  SLOW = 0.65;
/** 끌 것 없는 화면이 이만큼 이어지면 기다리지 않고 다음 묶음을 낸다(초) */
const LULL = 1.0;
/** 아무것도 못 끈 획(헛손질)을 한 묶음에 이만큼 하면 다음 묶음이 앞당겨지지 않는다 — 어쩌다 한 번은 봐준다 */
const WHIFFS_FREE = 2;
/** 헛칠 때마다 빈 화면이 길어지는 만큼과 그 끝(초) */
const WHIFF_LULL = 0.25,
  WHIFF_LULL_TOP = 1;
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
export interface Queued {
  kind: Kind;
  /** 떨어질 자리(-1..1, 판의 반너비에 곱한다) */
  land: number;
  /** 꼭대기 높이(0 낮게 .. 1 높게) */
  lift: number;
  /** 그 높이에 맞는 속도에서 덜어 내는 만큼(m/s) — 조금 늦게 나오는 것이 앞선 것과 나란히 날게 */
  drop: number;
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
  /** 그은 획이 있나(첫 획 앞은 헛손질이 아니다), 이번 묶음에서 헛친 수 */
  hasStroke: boolean;
  whiffs: number;
  /** 기록: 끈 수·놓친 수·그어 버린 반가운 것·한 획에 가장 많이 끈 수 */
  cuts: number;
  missed: number;
  oops: number;
  /** 마지막으로 반가운 것을 그은 때와, 잇달아 그은 수 */
  oopsAt: number;
  oopsRun: number;
  bestCombo: number;
  /** 나온 일 알림의 수 */
  spawned: number;
  budget: number;
  /** 일 알림이 없는 채로 지난 시간(초) */
  lull: number;
  /** 지금까지 나온 묶음의 수 */
  waves: number;
  /** 반가운 것 하나가 낀 묶음이 나온 수 — 가운데·끝 칸을 차례로 돌린다(판마다 다른 데서 시작) */
  singles: number;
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
  /** 다음 묶음이 정해졌다 — 폰이 울린다 */
  | { type: "buzz" }
  | { type: "clear" };

/** 새 판. 첫 알림 하나가 폰 위에 떠서 첫 손길을 기다린다 */
export function startRound(goal: number | null, rand: Rand, reach = 0.68): Round {
  const ceiling = CEILING;
  // 가운데·끝 칸의 차례를 판마다 다른 데서 시작한다
  const roll = rand() * 3,
    singles = Math.floor(roll);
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
    hasStroke: false,
    whiffs: 0,
    cuts: 0,
    missed: 0,
    oops: 0,
    oopsAt: -99,
    oopsRun: 0,
    bestCombo: 0,
    spawned: 1,
    budget: 0,
    lull: 0,
    waves: 0,
    singles,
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
  // 처음 혼자 나온 반가운 것이 떠 있는 동안에는 다음 묶음을 정하지 않는다 — 무엇인지 볼 틈. 도착하면 바로 이어진다
  const before = round.waves > 0 ? round.waves - 1 : 0,
    [lastWork] = waveAt(before),
    pending = round.items.length + round.queue.length,
    isShowing = round.waves > 0 && lastWork === 0 && pending > 0;
  const idle = isShowing ? lullOf(round) : round.lull + dt;
  round.lull = hasWork(round) ? 0 : idle;
  // 화면이 오래 비면 손이 느려도 다음 묶음이 온다
  const isFull = filled >= cost || round.lull >= lullOf(round);
  round.budget = isFull ? cost : filled;
  // 반가운 것만 나오는 묶음은 일 알림이 다 지나간 뒤에 — 처음 보는 순간에 정말 혼자 떠 있게
  const isHeld = isShowing || (work === 0 && hasWork(round));
  const lead = round.budget >= cost && !isHeld ? leadFor(round, work) : null;
  if (lead !== null) {
    planWave(round, lead);
    events.push({ type: "buzz" });
  }
  launchQueued(round, dt, events);
  const flying: Item[] = [];
  for (const item of round.items) {
    item.age += dt;
    item.vy -= GRAVITY * dt;
    item.x += item.vx * dt;
    item.y += item.vy * dt;
    item.angle += item.spin * dt;
    const exit = item.isNice ? NICE_EXIT_Y : EXIT_Y,
      isGone = item.vy < 0 && item.y < exit;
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
  // 앞 획이 아무것도 못 껐으면 헛손질이다. 반가운 것을 그은 획은 이미 값을 치렀다
  const isWhiff = round.hasStroke && round.strokeHits === 0 && !round.isBladeBroken;
  if (isWhiff) round.whiffs += 1;
  round.hasStroke = true;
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
      const isAgain = round.time - round.oopsAt < OOPS_SPAN,
        run = isAgain ? round.oopsRun + 1 : 0,
        last = OOPS_AGAIN.length - 1,
        penalty = OOPS_AGAIN[run < last ? run : last],
        lost = Math.min(penalty, round.count);
      round.oopsRun = run;
      round.oopsAt = round.time;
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
  if (hasWork(round) || round.whiffs >= WHIFFS_FREE) return 0;
  if (round.rush === null) {
    const took = round.time - round.launchedAt,
      quick = (SLOW - took) / (SLOW - QUICK),
      capped = quick < 1 ? quick : 1;
    round.rush = round.hasMissed || capped < 0 ? 0 : RUSH * capped;
  }
  return round.rush;
}

// 빈 화면을 기다려 주는 시간 — 보지 않고 연타하면 길어진다
function lullOf(round: Round): number {
  const added = round.whiffs * WHIFF_LULL;
  return LULL + Math.min(WHIFF_LULL_TOP, added);
}

function hasWork(round: Round): boolean {
  const isFlying = round.items.some((item) => !item.isNice),
    isQueued = round.queue.some((queued) => !isNice(queued.kind));
  return isFlying || isQueued;
}
