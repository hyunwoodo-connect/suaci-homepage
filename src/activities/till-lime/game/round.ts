import { aimsAtTwin, openTwins } from "./aim";
import { LIME_TIER, radiusOf } from "./fruits";
import type { Body, World, WorldEvent } from "./physics";
import {
  CRATE_HEIGHT,
  STEP,
  addFruit,
  clampInside,
  emptyWorld,
  removeBodies,
  stepWorld,
  wakeAll,
} from "./physics";
import type { Supply } from "./supply";
import { openSupply, roll, takeNext } from "./supply";

// 한 판의 규칙: 떨어뜨리기·합치기의 연쇄·라임 세기·흔들기·넘침·빗맞힘. 그림과 소리는 모르고 일어난 일만 돌려준다.
// 빗맞힘: 손에 든 과일의 짝이 드러나 있는데 딴 데 놓아 합쳐지지 않으면 그 과일은 튕겨 나가고 손이 한참 빈다.
// 겨누지 않고 두드리기만 하면 이 벌이 쌓여, 보고 놓는 사람보다 뚜렷하게 늦는다(근거는 round.test.ts 의 '연타')

/** 과일이 손을 떠나는 높이(가운데의 y, m) */
export const DROP_Y = CRATE_HEIGHT + 0.52;
/** 다음 과일을 놓을 수 있기까지(초) — 마구 눌러도 이보다 빨리 떨어지지 않는다. 30초 하한이 여기서 나온다 */
export const DROP_GAP = 1.02;
/** 빗맞히면 손이 비는 시간(초): 처음·한 번 더 빗맞힐 때마다 느는 만큼·가장 길 때 */
export const MISS_GAP = 2;
const MISS_GAP_STEP = 0.7,
  MISS_GAP_MAX = 6;
/** 처음 이만큼은 빗맞혀도 봐준다 — 짝에 놓으면 합쳐진다는 것을 배우는 동안이다 */
const LEARNING_DROPS = 4;
/** 닿고 나서 이만큼(초) 안에 짝과 합쳐지면 빗맞힌 것이 아니다(굴러서 닿은 것도 봐준다) */
const JUDGE_SECONDS = 0.25;
/** 한 판에 상자를 흔들 수 있는 수 */
export const SHAKES = 2;
/** 선을 넘은 채 이만큼(초) 있으면 밑판이 열린다 */
export const OVERFLOW_SECONDS = 1.4;

/** 상자를 흔드는 시간·밑판이 열려 손을 놓는 시간(초) */
const SHAKE_SECONDS = 0.42,
  SPILL_SECONDS = 2.4;
/** 연쇄로 이어 주는 틈(초) */
const CHAIN_SECONDS = 0.9;
/** 라임이 상자에 머무는 시간(초) */
const LIME_STAY = 0.62;
/** 쏟은 뒤 남길 만큼(상자 넓이에 대한 비율) */
const KEEP_AREA = 0.6;
/** 이 단계까지는 밑판이 열리면 늘 쏟아진다 */
const SMALL_TIER = 2;
/** 막 떨어진 과일은 선을 넘어도 넘침으로 치지 않는다(초) */
const SETTLE_SECONDS = 0.7;
const CRATE_AREA = 2.4 * CRATE_HEIGHT;

/** 한 판 */
export interface Round {
  world: World;
  supply: Supply;
  /** 손에 든 과일과 그다음 */
  held: number;
  next: number;
  /** 다시 놓을 수 있기까지(초) */
  gap: number;
  /** 놓을 수 있게 되면 바로 놓을 자리(미리 누른 것) */
  queued: number | null;
  limes: number;
  drops: number;
  spills: number;
  shakes: number;
  shakeLeft: number;
  /** 선을 넘은 채로 있은 시간(초) */
  brim: number;
  /** 지금 이어지는 연쇄와 그 남은 틈·가장 길었던 연쇄 */
  chain: number;
  chainLeft: number;
  bestChain: number;
  /** 이 판에서 빗맞힌 수 */
  misses: number;
  /** 빗맞힐지 지켜보는 과일(짝을 두고 딴 데 놓은 것)과 그것이 닿고 지난 시간(아직 안 닿았으면 null) */
  watched: { body: Body; landedFor: number | null } | null;
  /** 아직 못 쓴 시간(한 걸음보다 짧은 나머지) */
  spare: number;
}

/** 판에서 일어난 일 */
export type RoundEvent =
  | { type: "drop"; body: Body }
  | { type: "land"; body: Body; speed: number }
  | { type: "merge"; body: Body; from: readonly [Body, Body]; chain: number }
  | { type: "lime"; body: Body }
  | { type: "pick"; body: Body }
  | { type: "miss"; body: Body; twins: readonly Body[] }
  | { type: "shake" }
  | { type: "spill"; bodies: readonly Body[] };

/** 새 판 */
export function startRound(seed: number): Round {
  const supply = openSupply(seed);
  const held = takeNext(supply),
    next = takeNext(supply);
  return {
    world: emptyWorld(),
    supply,
    held,
    next,
    gap: 0,
    queued: null,
    limes: 0,
    drops: 0,
    spills: 0,
    shakes: SHAKES,
    shakeLeft: 0,
    brim: 0,
    chain: 0,
    chainLeft: 0,
    bestChain: 0,
    misses: 0,
    watched: null,
    spare: 0,
  };
}

/** x 에서 손을 놓는다. 아직 다음 과일을 집는 중이면 집자마자 놓는다 */
export function dropAt(round: Round, x: number) {
  const r = radiusOf(round.held);
  round.queued = clampInside(x, r);
}

/** 상자를 흔든다. 남은 것이 없거나 이미 흔들리는 중이면 false */
export function shakeCrate(round: Round): boolean {
  if (round.shakes === 0 || round.shakeLeft > 0) return false;
  round.shakes -= 1;
  round.shakeLeft = SHAKE_SECONDS;
  wakeAll(round.world);
  for (const b of round.world.bodies) {
    const hop = 1.5 + roll(round.supply) * 1.5;
    const heft = b.r / 0.3;
    b.vy += hop / Math.sqrt(heft);
  }
  return true;
}

/** dt 초를 보낸다(잘게 나눠서) */
export function stepRound(round: Round, dt: number): RoundEvent[] {
  const events: RoundEvent[] = [];
  round.spare += dt;
  while (round.spare >= STEP) {
    round.spare -= STEP;
    stepOnce(round, events);
  }
  return events;
}

/** 지금 빗맞히면 손이 비는 시간(초) — 빗맞힐수록 길어진다 */
export function missGapOf(round: Round): number {
  const grown = MISS_GAP + MISS_GAP_STEP * round.misses;
  return Math.min(MISS_GAP_MAX, grown);
}

/** 선을 넘을 듯한 정도(0..1) — 1 이면 밑판이 열린다 */
export function brimOf(round: Round): number {
  const filled = round.brim / OVERFLOW_SECONDS;
  return Math.min(1, filled);
}

/* ─── 내부 ─────────────────────────── */

function stepOnce(round: Round, events: RoundEvent[]) {
  const { world } = round;
  const gap = round.gap - STEP;
  round.gap = Math.max(0, gap);
  if (round.queued !== null && round.gap === 0) letGo(round, round.queued, events);
  if (round.shakeLeft > 0) rock(round);
  // 라임끼리는 합칠 것이 없다
  for (const event of stepWorld(world, (tier) => tier < LIME_TIER)) relay(round, event, events);
  round.chainLeft -= STEP;
  if (round.chainLeft <= 0) round.chain = 0;
  pickLimes(round, events);
  judgeAim(round, events);
  watchBrim(round, events);
}

function letGo(round: Round, x: number, events: RoundEvent[]) {
  // 한 치도 어긋나지 않으면 과일이 외줄로 쌓인다 — 손끝만큼 흔들린다
  const at = x + (roll(round.supply) - 0.5) * 0.02;
  const hasTwin = openTwins(round.world, round.held).length > 0,
    isAimed = aimsAtTwin(round.world, round.held, at);
  const body = addFruit(round.world, round.held, at, DROP_Y);
  const isLearning = round.drops < LEARNING_DROPS;
  round.watched = hasTwin && !isAimed && !isLearning ? { body, landedFor: null } : null;
  body.vy = -1.5;
  round.queued = null;
  round.gap = DROP_GAP;
  round.drops += 1;
  round.held = round.next;
  round.next = takeNext(round.supply);
  events.push({ type: "drop", body });
}

function rock(round: Round) {
  const left = round.shakeLeft - STEP;
  round.shakeLeft = Math.max(0, left);
  const phase = (round.shakeLeft / SHAKE_SECONDS) * Math.PI * 4,
    sway = Math.sin(phase) * 24;
  for (const b of round.world.bodies) b.vx += sway * STEP;
}

function relay(round: Round, event: WorldEvent, events: RoundEvent[]) {
  const { watched } = round;
  if (event.type === "land") {
    if (watched?.body === event.body) watched.landedFor = 0;
    events.push(event);
    return;
  }
  if (watched && event.from.includes(watched.body)) round.watched = null;
  round.chain += 1;
  round.chainLeft = CHAIN_SECONDS;
  round.bestChain = Math.max(round.bestChain, round.chain);
  const { body, from } = event;
  events.push({ type: "merge", body, from, chain: round.chain });
  nudge(round.world, body, 0.55);
  if (body.tier !== LIME_TIER) return;
  round.limes += 1;
  events.push({ type: "lime", body });
}

// 다 자란 라임은 잠깐 뽐내다 상자를 떠나고, 그 자리에서 둘레가 튕긴다
function pickLimes(round: Round, events: RoundEvent[]) {
  const { world } = round;
  const ripe = world.bodies.find((b) => b.tier === LIME_TIER && b.age > LIME_STAY);
  if (!ripe) return;
  const gone = new Set([ripe]);
  removeBodies(world, gone);
  nudge(world, ripe, 3.4);
  events.push({ type: "pick", body: ripe });
}

// at 둘레의 과일을 바깥으로 민다(가까울수록 세게)
function nudge(world: World, at: Body, power: number) {
  const reach = radiusOf(at.tier) + 0.7;
  for (const b of world.bodies) {
    if (b === at) continue;
    const dx = b.x - at.x,
      dy = b.y - at.y,
      apart = Math.hypot(dx, dy) || 1e-6;
    const near = 1 - (apart - b.r) / reach;
    if (near <= 0) continue;
    b.isAsleep = false;
    b.stillFor = 0;
    b.vx += (dx / apart) * power * near;
    b.vy += (dy / apart) * power * near + power * near * 0.35;
  }
}

// 짝을 두고 딴 데 놓은 과일이 닿고도 합쳐지지 않았다 → 튕겨 나가고 손이 한참 빈다
function judgeAim(round: Round, events: RoundEvent[]) {
  const { watched, world } = round;
  if (!watched || watched.landedFor === null) return;
  watched.landedFor += STEP;
  if (watched.landedFor < JUDGE_SECONDS) return;
  round.watched = null;
  const { body } = watched;
  if (!world.bodies.includes(body)) return;
  const twins = openTwins(world, body.tier).filter((b) => b !== body);
  const gone = new Set([body]);
  removeBodies(world, gone);
  round.gap += missGapOf(round) - DROP_GAP;
  round.misses += 1;
  events.push({ type: "miss", body, twins });
}

function watchBrim(round: Round, events: RoundEvent[]) {
  const isOver = round.world.bodies.some(
    (b) => b.hasLanded && b.age > SETTLE_SECONDS && b.y + b.r > CRATE_HEIGHT,
  );
  const wanted = isOver ? round.brim + STEP : round.brim - STEP * 3;
  round.brim = Math.max(0, wanted);
  if (round.brim < OVERFLOW_SECONDS) return;
  round.brim = 0;
  round.spills += 1;
  round.gap = SPILL_SECONDS;
  round.watched = null;
  // 쏟은 사람에게는 흔들기를 하나 돌려준다
  const returned = round.shakes + 1;
  round.shakes = Math.min(SHAKES, returned);
  const bodies = pourOut(round.world);
  events.push({ type: "spill", bodies });
}

// 작은 것부터 쏟는다: 작은 과일은 모두, 그래도 비좁으면 그다음 작은 것까지. 적어도 하나는 쏟는다
function pourOut(world: World): readonly Body[] {
  const inOrder = [...world.bodies].sort((a, b) => a.tier - b.tier || a.id - b.id);
  const gone = new Set<Body>();
  let filled = inOrder.reduce((sum, b) => sum + Math.PI * b.r * b.r, 0);
  for (const b of inOrder) {
    if (b.tier === LIME_TIER) continue;
    const isSmall = b.tier <= SMALL_TIER,
      isRoomy = filled <= CRATE_AREA * KEEP_AREA;
    // 큰 것만 남아 선을 넘었으면 그중 가장 작은 하나는 보낸다 — 아무것도 안 쏟으면 밑판만 여닫힌다
    if (!isSmall && isRoomy && gone.size > 0) continue;
    gone.add(b);
    filled -= Math.PI * b.r * b.r;
  }
  removeBodies(world, gone);
  return [...gone];
}
