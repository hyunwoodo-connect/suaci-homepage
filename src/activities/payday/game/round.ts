import type { Course } from "./course";
import { extendCourse, giftGold, startCourse } from "./course";
import { pathAt } from "./fair";
import type { Kind } from "./rules";
import {
  CATCH_Y,
  HAZARD_LANE,
  HERO_LIMIT,
  KINDS,
  LATE_CATCH,
  SPAWN_Y,
  fallSeconds,
  fallSpeed,
} from "./rules";

// 한 판의 판정: 받는 사람이 좌우로 움직이고, 떨어지는 것이 저금통 높이를 지날 때 그 밑에 있으면 받는다(피할 것이면 맞는다).
// 보이기(그리기·소리)는 모른다 — 무슨 일이 일어났는지는 일(RoundEvent)로 돌려준다

/** 받는 사람의 빠르기(m/초) — 손가락을 놓치지 않을 만큼 빠르게. 맞은 직후에는 휘청여서 느리다 */
const HERO_SPEED = 12,
  DAZED_SPEED = 4.5;
/** 맞은 뒤 휘청이는 시간·또 맞지 않는 시간(초) */
const DAZE_SECONDS = 0.45,
  SHIELD_SECONDS = 0.55;
/** 한 번 맞으면 튀어 나가는 동전 수 */
const SPILL_COUNT = 8;
/** 처음 이만큼(초) 안에 맞으면 이만큼만 잃는다 */
const EARLY_SECONDS = 10,
  EARLY_SPILL = 3;
/** 이어 받을수록 동전이 촘촘히 온다: 이만큼 이어 받을 때마다 사이가 이 배수로 줄고, 이 아래로는 줄지 않는다 */
const TEMPO_EVERY = 6,
  TEMPO_STEP = 0.9,
  TEMPO_MIN = 0.5;
/** 빠르기가 바닥에 닿는 단계 — 0.9^7 이 0.5 아래다 */
export const TEMPO_LEVELS = 7;
/** 튀어 나간 동전: 솟는 빠르기(m/초)·퍼지는 빠르기(m/초)·떨어지는 가속(m/초²) */
const SPILL_UP = 5,
  SPILL_SPREAD = 0.4,
  SPILL_GRAVITY = 13;
/** 이만큼(초) 아무것도 못 받으면 연속이 끊긴다 */
const COMBO_KEPT = 3;
/** 연속으로 이만큼 받을 때마다 다음 동전 하나가 금화가 된다 */
export const COMBO_GIFT = 15;
/** 자석이 도는 시간(초)·끌어당기는 거리(m)·받는 폭의 배수 */
export const MAGNET_SECONDS = 6;
const MAGNET_PULL = 1.8,
  MAGNET_REACH = 1.5,
  MAGNET_BELOW = 1.7;
/** 자석이 피할 것을 밀어내는 여유(m)와, 자석이 꺼진 뒤 맞지 않는 시간(초) */
const MAGNET_PUSH = 0.3,
  MAGNET_GRACE = 0.8;
/** 이만큼(초) 한자리(±m)에 서 있으면 다음 피할 것이 머리 위로 온다 — 길에서 떨어져 서 있을 때만 */
const CAMP_SECONDS = 3,
  CAMP_ROOM = 0.4,
  CAMP_OFF_PATH = 1,
  CAMP_AROUND = 0.5,
  CAMP_LONG = 9;
/** 흔들리며 떨어지는 것의 흔들림 빠르기(라디안/초) */
const SWAY_RATE = 2.3;
/** 시작 전에 저금통 위에 떠 있는 동전: 입구에서의 높이(m)와, 첫 손길 뒤 들어가기까지(초) */
const HOVER_HEIGHT = 1.05,
  HOVER_SECONDS = 0.3;
/** 이만큼(초) 앞까지 차례를 짜 둔다 — 가장 느린 것이 나타나서 닿기까지보다 길게 */
const PLAN_AHEAD = 4.5;
/** 피할 것은 입구를 지나 이만큼(m) 내려갈 때까지 저금통 옆구리에 걸린다(그 사이에 들이받으면 맞는다) */
const SIDE_HIT = 0.2;
/** 피할 것이 이만큼(m) 옆을 스치면 아슬아슬했다고 알린다 */
const GRAZE_MARGIN = 0.3;

/** 판에서 일어난 일 */
export type RoundEvent =
  | { type: "catch"; id: number; kind: Kind; x: number; combo: number }
  | { type: "hit"; id: number; kind: Kind; x: number; lost: number }
  | { type: "graze"; id: number; side: number }
  | { type: "floor"; id: number; kind: Kind; x: number }
  | { type: "gift" | "magnetOff" | "bonusOn" | "bonusOff" | "clear" };

/** 떨어지는 것 하나 */
export interface Item {
  id: number;
  kind: Kind;
  x: number;
  y: number;
  /** 저금통 높이에 닿는 자리와 때 */
  landX: number;
  landAt: number;
  speed: number;
  /** 저금통에서 튀어 나온 동전인가(던져진 것처럼 날아간다) */
  isSpill: boolean;
  vx: number;
  vy: number;
  /** 저금통 높이를 지났다(피할 것은 더 맞지 않는다) */
  isPast: boolean;
  /** 길 밖에 놓인 덤인가 */
  isBait: boolean;
}

/** 한 판의 지금 */
export interface Round {
  /** 모을 동전 수. null 이면 목표 없이 논다 */
  goal: number | null;
  mode: "wait" | "play" | "done";
  /** 첫 손길부터(초) */
  time: number;
  heroX: number;
  count: number;
  combo: number;
  comboAt: number;
  /** 한자리에 서 있기 시작한 자리와 때 */
  campX: number;
  campAt: number;
  /** 남은 자석·휘청임·안 맞는 시간(초) */
  magnet: number;
  daze: number;
  shield: number;
  isBonus: boolean;
  items: Item[];
  nextId: number;
  course: Course;
  /** 끝 화면의 한 줄에 쓰는 것: 맞은 수·가장 긴 연속 */
  hits: number;
  best: number;
  events: RoundEvent[];
}

/** 판의 처음: 저금통 위에 동전 하나가 떠 있다 */
export function startRound(goal: number | null, seed: number): Round {
  const hover: Item = {
    id: 0,
    kind: "coin",
    x: 0,
    y: CATCH_Y + HOVER_HEIGHT,
    landX: 0,
    landAt: HOVER_SECONDS,
    speed: HOVER_HEIGHT / HOVER_SECONDS,
    isSpill: false,
    vx: 0,
    vy: 0,
    isPast: false,
    isBait: false,
  };
  return {
    goal,
    mode: "wait",
    time: 0,
    heroX: 0,
    count: 0,
    combo: 0,
    comboAt: 0,
    campX: 0,
    campAt: 0,
    magnet: 0,
    daze: 0,
    shield: 0,
    isBonus: false,
    items: [hover],
    nextId: 1,
    course: startCourse(seed),
    hits: 0,
    best: 0,
    events: [],
  };
}

/** 첫 손길: 시계가 돌고 떠 있던 동전이 떨어진다 */
export function beginRound(round: Round) {
  if (round.mode === "wait") round.mode = "play";
}

/** 깬 뒤 목표 없이 이어 논다(저금통은 비었다) */
export function keepGoing(round: Round) {
  round.goal = null;
  round.mode = "play";
  round.count = 0;
  round.combo = 0;
}

/** 한 걸음(dt 초): wantedX 로 움직이고, 그사이 일어난 일을 돌려준다(돌려준 배열은 다음 걸음에 다시 쓴다) */
export function stepRound(round: Round, wantedX: number, dt: number): readonly RoundEvent[] {
  const { events } = round;
  events.length = 0;
  moveHero(round, wantedX, dt);
  if (round.mode === "wait") {
    // 시작 전의 동전은 저금통 위에 떠서 따라다닌다
    for (const item of round.items) {
      item.x = round.heroX;
      item.landX = round.heroX;
    }
    return events;
  }
  round.time += dt;
  round.magnet = tickDown(round, round.magnet, dt, "magnetOff");
  round.daze = countDown(round.daze, dt);
  round.shield = countDown(round.shield, dt);
  if (round.combo > 0 && round.time - round.comboAt > COMBO_KEPT) round.combo = 0;
  round.course.tempo = tempoOf(round.combo);
  const wasPlaying = round.mode === "play";
  if (wasPlaying) release(round);
  for (let i = round.items.length - 1; i >= 0; i -= 1) {
    const item = round.items[i];
    const before = item.y;
    advance(round, item, dt);
    const isGone = round.mode === "play" ? judge(round, item, before) : false;
    if (isGone || item.y <= 0) {
      if (!isGone) land(round, item);
      round.items.splice(i, 1);
    }
    // 깬 그 걸음에서는 멈춘다 — 같은 걸음에 고지서까지 맞지 않게(그 뒤로는 남은 것이 그냥 떨어진다)
    if (wasPlaying && round.mode === "done") break;
  }
  return events;
}

/** 깬 뒤: 공중에 남은 피할 것을 판에서 걷어 돌려준다(잔치 위에 고지서가 떠 있지 않게 — 그리는 쪽이 날려 보낸다) */
export function sweepBad(round: Round): Item[] {
  const swept = round.items.filter((item) => KINDS[item.kind].isBad);
  round.items = round.items.filter((item) => !KINDS[item.kind].isBad);
  return swept;
}

/** 이어 받아 빨라진 단계(0..TEMPO_LEVELS) — 화면의 빠르기 표시가 쓴다 */
export function tempoLevel(combo: number): number {
  const ratio = combo / TEMPO_EVERY,
    steps = Math.floor(ratio);
  return Math.min(TEMPO_LEVELS, steps);
}

/* ─── 내부 ─────────────────────────── */

// 이어 받은 수에 따른 동전 사이의 배수
function tempoOf(combo: number): number {
  const tempo = TEMPO_STEP ** tempoLevel(combo);
  return Math.max(TEMPO_MIN, tempo);
}

// 바닥에 닿았다. 길 위의 받을 것을 놓쳤으면 이어 받기가 끊긴다(덤과 튀어 나간 동전은 놓쳐도 그만이다)
function land(round: Round, item: Item) {
  round.events.push({ type: "floor", id: item.id, kind: item.kind, x: item.x });
  const isMissed =
    round.mode === "play" && !KINDS[item.kind].isBad && !item.isSpill && !item.isBait;
  if (isMissed) round.combo = 0;
}

function moveHero(round: Round, wantedX: number, dt: number) {
  const speed = round.daze > 0 ? DAZED_SPEED : HERO_SPEED,
    most = speed * dt;
  const inField = Math.min(HERO_LIMIT, wantedX),
    target = Math.max(-HERO_LIMIT, inField);
  const gap = target - round.heroX,
    capped = Math.min(most, gap);
  round.heroX += Math.max(-most, capped);
  const strayed = round.heroX - round.campX;
  if (Math.abs(strayed) < CAMP_ROOM) return;
  round.campX = round.heroX;
  round.campAt = round.time;
}

// 피할 것이 나타날 자리: 한자리에 눌러앉은 사람에게는 머리 위로 온다.
// 눌러앉았다 = 지금의 길에서도, 그것이 닿을 무렵의 길에서도 떨어져 있다 — 기둥을 받느라 서 있는 사람이나 곧 돌아올 자리는 건드리지 않는다
function aimOf(round: Round, kind: Kind, x: number, at: number): number {
  const stayed = round.time - round.campAt;
  if (!KINDS[kind].isBad || stayed < CAMP_SECONDS) return x;
  const { course, heroX, time } = round;
  // 길이 한자리에 이렇게 오래 머무는 일은 없다 — 길 위든 아니든 서 있기만 하는 사람이다
  if (stayed >= CAMP_LONG) return heroX;
  for (const when of [time, at - CAMP_AROUND, at, at + CAMP_AROUND]) {
    const offPath = heroX - pathAt(course, when);
    if (Math.abs(offPath) < CAMP_OFF_PATH) return x;
  }
  return heroX;
}

function tickDown(round: Round, left: number, dt: number, ended: "magnetOff"): number {
  if (left <= 0) return 0;
  const next = left - dt;
  if (next > 0) return next;
  round.events.push({ type: ended });
  // 자석이 끌어다 놓은 동전이 아직 떨어지는 중이다 — 그 자리에 서 있다고 맞지 않게 잠깐 봐준다
  round.shield = Math.max(round.shield, MAGNET_GRACE);
  return 0;
}

// 자석은 종이를 밀어낸다: 도는 동안에는 피할 것이 저금통을 비켜 떨어진다
// (동전이 끌려오면 사람은 길을 벗어나 서 있게 된다 — 길 밖의 고지서에 맞으면 억울하다)
function repel(round: Round, item: Item, dt: number) {
  if (item.y > CATCH_Y + MAGNET_BELOW) return;
  const aside = item.landX - round.heroX,
    side = aside < 0 ? -1 : 1,
    clear = KINDS[item.kind].reach + KINDS[item.kind].sway + MAGNET_PUSH,
    short = clear - Math.abs(aside);
  if (short > 0) item.landX += side * short * ease(14, dt);
}

// 때가 된 것을 내보내고, 보너스 타임이 시작하고 끝나는 것을 알린다
function release(round: Round) {
  const { course, time } = round;
  const until = time + PLAN_AHEAD;
  extendCourse(course, until);
  const { drops } = course;
  for (let i = drops.length - 1; i >= 0; i -= 1) {
    const drop = drops[i];
    if (drop.at - fallSeconds(drop.kind, drop.at) > time) continue;
    drops.splice(i, 1);
    const speed = fallSpeed(drop.kind, drop.at),
      x = aimOf(round, drop.kind, drop.x, drop.at);
    round.items.push({
      id: round.nextId,
      kind: drop.kind,
      x,
      y: SPAWN_Y,
      landX: x,
      landAt: drop.at,
      speed,
      isSpill: false,
      vx: 0,
      vy: 0,
      isPast: false,
      isBait: drop.isBait === true,
    });
    round.nextId += 1;
  }
  const isBonus = time >= course.bonusFrom && time < course.bonusTo;
  if (isBonus === round.isBonus) return;
  round.isBonus = isBonus;
  const type = isBonus ? "bonusOn" : "bonusOff";
  round.events.push({ type });
}

function advance(round: Round, item: Item, dt: number) {
  if (item.isSpill) {
    item.vy -= SPILL_GRAVITY * dt;
    item.x += item.vx * dt;
    item.y += item.vy * dt;
    if (Math.abs(item.x) > HAZARD_LANE) {
      item.x = Math.sign(item.x) * HAZARD_LANE;
      item.vx = -item.vx;
    }
    return;
  }
  const rule = KINDS[item.kind],
    gap = round.heroX - item.landX;
  const isPulled =
    round.magnet > 0 &&
    !rule.isBad &&
    item.y < CATCH_Y + MAGNET_BELOW &&
    gap < MAGNET_PULL &&
    gap > -MAGNET_PULL;
  if (isPulled) item.landX += gap * ease(7, dt);
  if (round.magnet > 0 && rule.isBad) repel(round, item, dt);
  const left = item.landAt - round.time;
  item.y = CATCH_Y + item.speed * left;
  const phase = left * SWAY_RATE,
    swing = left > 0 ? Math.sin(phase) * rule.sway : 0;
  item.x = item.landX + swing;
}

// 저금통 높이를 지나는 것을 가린다. 받았거나 맞아서 사라졌으면 true
function judge(round: Round, item: Item, before: number): boolean {
  if (item.y > CATCH_Y) return false;
  const rule = KINDS[item.kind];
  const aside = item.x - round.heroX,
    off = Math.abs(aside);
  if (rule.isBad) {
    if (item.isPast) return false;
    if (off <= rule.reach && round.shield <= 0 && round.magnet <= 0) return takeHit(round, item);
    if (item.y < CATCH_Y - SIDE_HIT) item.isPast = true;
    if (before > CATCH_Y && off <= rule.reach + GRAZE_MARGIN) {
      const side = item.x < round.heroX ? -1 : 1;
      round.events.push({ type: "graze", id: item.id, side });
    }
    return false;
  }
  const isFalling = !item.isSpill || item.vy < 0;
  const reach = round.magnet > 0 ? rule.reach * MAGNET_REACH : rule.reach;
  if (!isFalling || item.y < CATCH_Y - LATE_CATCH || off > reach) return false;
  takeCatch(round, item);
  return true;
}

function takeCatch(round: Round, item: Item) {
  const { events } = round;
  round.count += KINDS[item.kind].value;
  round.combo += 1;
  round.comboAt = round.time;
  round.best = Math.max(round.best, round.combo);
  if (item.kind === "magnet") round.magnet = MAGNET_SECONDS;
  events.push({ type: "catch", id: item.id, kind: item.kind, x: item.x, combo: round.combo });
  if (round.goal !== null && round.count >= round.goal) {
    round.count = round.goal;
    round.mode = "done";
    events.push({ type: "clear" });
    return;
  }
  if (round.combo % COMBO_GIFT === 0 && giftGold(round.course)) events.push({ type: "gift" });
}

function takeHit(round: Round, item: Item): boolean {
  // 막 시작한 사람은 조금만 잃는다 — 열 개 모아 여덟 개를 잃으면 다시 할 마음이 안 난다
  const most = round.time < EARLY_SECONDS ? EARLY_SPILL : SPILL_COUNT,
    lost = Math.min(most, round.count);
  round.count -= lost;
  round.combo = 0;
  round.hits += 1;
  round.daze = DAZE_SECONDS;
  round.shield = SHIELD_SECONDS;
  const { rand } = round.course;
  for (let i = 0; i < lost; i += 1) {
    // 가운데로는 튀지 않는다 — 가만히 서서 도로 받지 못하게
    const slot = i - (lost - 1) / 2,
      side = slot || rand() - 0.5,
      fan = slot + Math.sign(side) * 1.2;
    round.items.push({
      id: round.nextId,
      kind: "coin",
      x: round.heroX,
      y: CATCH_Y + 0.1,
      landX: round.heroX,
      landAt: 0,
      speed: 0,
      isSpill: true,
      vx: fan * SPILL_SPREAD + (rand() - 0.5) * 0.5,
      vy: SPILL_UP + rand() * 1.4,
      isPast: false,
      isBait: false,
    });
    round.nextId += 1;
  }
  round.events.push({ type: "hit", id: item.id, kind: item.kind, x: item.x, lost });
  return true;
}

// 남은 시간을 줄인다(0 아래로는 내려가지 않는다)
function countDown(left: number, dt: number): number {
  return left > dt ? left - dt : 0;
}

// 프레임 길이에 상관없이 같은 빠르기로 다가가는 비율
function ease(rate: number, dt: number): number {
  const power = -rate * dt;
  return 1 - Math.exp(power);
}
