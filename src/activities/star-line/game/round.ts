import type { Rng } from "./rng";
import { seeded } from "./rng";
import type { Shape } from "./shapes";
import type { Sky } from "./sky";
import { SWAT_MS, anyShape, buildSky, lineUp, planeAt, stageAt, starAt, swatStar } from "./sky";
import type { Arena, Point } from "./view";
import { gap, gapToLine } from "./view";

// 한 판의 판정. 숨 쉬는 별을 누른 채, 다음 별로 손을 떼지 않고 이어 가면 선이 남아 그림이 된다.
// 세 번째 별자리부터는 다음 별 두세 개가 차례로 잠깐 비치고 꺼진다 — 본 차례를 기억해서 잇는다.
// 엉뚱한 별이나 비행기 불빛을 건드리면 손을 놓치고(잠깐 못 잡는다) 마지막 한 줄이 풀린다. 손을 떼도 한 줄이 풀린다.
// 그래서 가만히 두면 아무 일도 없고, 마구 문지르면 풀리기만 한다. 별똥별을 잡으면 한 줄이 공짜고,
// 쉬지 않고 넷을 이으면 지팡이에서 유성이 나가 다음 별까지 이어 준다.
// 시간은 모두 '지금'(ms)으로 받는다 — 판정은 시계를 스스로 보지 않는다

/** 깨는 데 그릴 별자리의 수 */
export const GOAL = 8;
/** 별에 닿았다고 치는 거리(별자리 단위): 보통 · 연달아 이어 별이 밝아졌을 때 · 손끝 별을 다시 잡을 때 */
export const HIT = 0.085,
  HIT_BRIGHT = 0.1,
  HIT_GRAB = 0.11;
/** 엉뚱한 별·비행기에 닿았다고 치는 거리 — 이을 별보다 좁다(스치기만 한 손은 봐준다) */
export const WRONG_HIT = 0.062,
  PLANE_HIT = 0.05;
/** 별똥별을 잡았다고 치는 거리 */
export const COMET_HIT = 0.11;
/** 이 수만큼 연달아 이으면 별이 밝아진다(닿는 거리가 넓어진다) */
export const BRIGHT_STREAK = 4;
/** 연달아 이은 것으로 치는 사이(ms) */
export const FLOW_MS = 2600;
/** 손을 놓치고 다시 못 잡는 시간(ms): 같은 별자리에서 거듭 놓칠수록 길다 */
export const STUN_MS: readonly number[] = [800, 1100, 1400];
/** 별자리가 뜨고 다음 별자리가 나오기까지(ms): 한 번도 안 놓치고 그렸으면 짧다 */
export const NEXT_MS = 800,
  NEXT_CLEAN_MS = 600;
/** 이만큼(ms) 나아가지 못하면 길을 다시 보여 준다(배우는 둘은 손 모양이, 그 뒤로는 별이 다시 비친다) */
export const HELP_MS = 5000;
/** 비춰 주기: 별 하나가 켜져 있는 시간 · 다음 별이 켜지기까지 · 새 별자리가 뜨고 첫 별이 비치기까지(ms) */
export const PEEK_ON_MS = 420,
  PEEK_STEP_MS = 300,
  PEEK_RISE_MS = 350;
/** 같은 별자리에서 이만큼 놓치면(손을 뗀 것도 센다) 그 별자리는 이을 별을 내내 짚어 준다(못 깨는 사람이 없게) */
export const GUIDE_SLIPS = 2;
/** 손을 놓치고 다시 비춰 주기까지(ms) — 움찔하는 것을 보고 나서 */
export const SLIP_PEEK_MS = 300;
/** 쉬지 않고 이만큼 이을 때마다 유성이 다음 별 하나를 거저 이어 준다 */
export const DASH_EVERY = 4;
/** 고양이는 비춰 주기가 끝나고 이만큼(ms) 뒤에 별을 친다 */
const SWAT_AFTER = 250;
/** 별똥별 비: 처음 오기까지 · 그 뒤의 사이(ms, 밑값과 흔들리는 폭) */
const SHOWER_RUN = { x: 0.26, y: 0.22 },
  SHOWER_CLEAR = 0.1,
  SHOWER_FIRST = 900,
  SHOWER_EVERY = 1500,
  SHOWER_SPREAD = 700;
/** 별똥별: 지나가는 시간 · 처음 오기까지 · 그 뒤의 사이(ms, 밑값과 흔들리는 폭) */
export const COMET_MS = 2200;
const COMET_FIRST = 2500,
  COMET_EVERY = 6500,
  COMET_SPREAD = 4000;
/** 배우는 별자리에서 엉뚱한 별을 건드렸다는 말을 거듭하지 않는 사이(ms) */
const NUDGE_EVERY = 900;
/** 손가락이 지나간 길을 이 간격(단위)으로 끊어 본다 — 빠르게 그어도 별을 건너뛰지 않게 */
const SWEEP = 0.02;

/** 지나가는 별똥별 */
export interface Comet {
  from: Point;
  to: Point;
  bornAt: number;
}

/** 손을 놓친 까닭: 아직 아닌 별 · 비행기 불빛 */
export type Slip = "star" | "plane";

/** 판정이 알리는 일 */
export type RoundEvent =
  /** 선 하나가 이어졌다(node: 닿은 순서, 0 은 첫 별). isFree 는 별똥별이나 유성이 이어 준 것 */
  | { type: "link"; node: number; star: number; streak: number; isFree: boolean }
  /** 손을 놓쳤다. isUndone 이면 마지막 한 줄이 풀렸다. star: 건드린 엉뚱한 별(비행기면 null) */
  | { type: "slip"; why: Slip; at: Point; isUndone: boolean; star: number | null }
  /** 쉬지 않고 이어서 유성이 나갔다(바로 뒤의 link 가 거저 이어진 선이다) */
  | { type: "dash" }
  /** 고양이가 별 하나를 쳐서 옮겼다 */
  | { type: "swat"; star: number }
  /** 배우는 별자리에서 엉뚱한 별을 건드렸다(벌은 없다) */
  | { type: "nudge"; star: number }
  /** 긋다가 손을 뗐다 */
  | { type: "drop"; isUndone: boolean }
  /** 누른 자리가 잡을 데가 아니다: 아직 못 잡는다 · 첫 별이 아니다 · 손끝 별이 아니다 */
  | { type: "refuse"; why: "stun" | "first" | "tip" }
  | { type: "comet"; at: Point }
  /** 별자리를 다 그렸다. isClean 이면 한 번도 안 놓치고 */
  | { type: "named"; shape: Shape; isClean: boolean }
  | { type: "next" }
  | { type: "clear" };

/** 한 판 */
export interface Round {
  /** 깨는 데 그릴 수. null 이면 끝없이 */
  goal: number | null;
  done: number;
  sky: Sky;
  /** 긋는 순서에서 닿은 수(0 이면 아직 첫 별을 안 눌렀다) */
  reached: number;
  isHeld: boolean;
  finger: Point | null;
  /** 이때까지는 다시 못 잡는다 */
  stunUntil: number;
  /** 이 별자리에서 놓친 수 · 뗀 것까지 센 수, 한 판에서 놓친 수(뗀 것도 센다) */
  slipsHere: number;
  missesHere: number;
  slips: number;
  streak: number;
  lastLinkAt: number;
  /** 이 별자리를 한 번도 안 놓치고 그리고 있나 */
  isClean: boolean;
  phase: "draw" | "named" | "cleared";
  namedAt: number;
  /** 마지막으로 나아간 때 */
  progressAt: number;
  comet: Comet | null;
  cometAt: number;
  nudgedAt: number;
  /** 비춰 주기: 긋는 순서의 peekFrom 번째부터 peekCount 개가 peekAt 부터 차례로 비친다 */
  peekFrom: number;
  peekCount: number;
  peekAt: number;
  /** 고양이가 별을 칠 때. 안 치거나 이미 쳤으면 null */
  swatAt: number | null;
  /** 한 번도 안 놓치고 그린 별자리의 수, 잡은 별똥별의 수 */
  cleans: number;
  caught: number;
  arena: Arena;
  queue: Shape[];
  rng: Rng;
}

/** 새 판. first: 굴곡의 몇 번째부터인가(계속 놀 때는 뒤쪽부터) */
export function startRound(
  goal: number | null,
  seed: number,
  arena: Arena,
  now = 0,
  first = 0,
): Round {
  const rng = seeded(seed),
    queue = goal === null ? [] : lineUp(rng);
  const shape = queue.shift() ?? anyShape(rng),
    stage = stageAt(first),
    sky = buildSky(shape, stage, arena, rng);
  const round: Round = {
    goal,
    done: first,
    sky,
    reached: 0,
    isHeld: false,
    finger: null,
    stunUntil: 0,
    slipsHere: 0,
    missesHere: 0,
    slips: 0,
    streak: 0,
    lastLinkAt: 0,
    isClean: true,
    phase: "draw",
    namedAt: 0,
    progressAt: now,
    comet: null,
    cometAt: now + COMET_FIRST + rng() * COMET_SPREAD,
    nudgedAt: -NUDGE_EVERY,
    peekFrom: 1,
    peekCount: 0,
    peekAt: now,
    swatAt: null,
    cleans: 0,
    caught: 0,
    arena,
    queue,
    rng,
  };
  openSky(round, now);
  return round;
}

/** 긋는 순서의 node 번째 별이 비치기 시작하는 때(ms). 이번에 비춰 주는 묶음에 없으면 null */
export function peekTime(round: Round, node: number): number | null {
  const { peekFrom, peekCount, peekAt } = round,
    order = node - peekFrom;
  if (order < 0 || order >= peekCount) return null;
  return peekAt + order * PEEK_STEP_MS;
}

/** 이번 묶음을 다 비춘 때(ms) */
export function peekEnd(round: Round): number {
  const rest = round.peekCount - 1,
    last = Math.max(0, rest);
  return round.peekAt + last * PEEK_STEP_MS + PEEK_ON_MS;
}

/** 지금 눈에 띄게 켜진 별(별의 번호): 눌러야 할 첫 별, 배우는 별자리의 이을 별, 지금 비치는 별 */
export function markedStars(round: Round, now: number): number[] {
  const { sky, reached } = round,
    { path } = sky;
  if (round.phase !== "draw") return [];
  if (reached === 0) return [path[0], ...peeking(round, now)];
  if (sky.stage.peek === 0 || isGuided(round)) return reached < path.length ? [path[reached]] : [];
  return peeking(round, now);
}

/** 같은 별자리에서 거듭 놓쳤다 — 이 별자리는 이을 별을 내내 짚어 준다 */
export function isGuided(round: Round): boolean {
  return round.missesHere >= GUIDE_SLIPS;
}

/** 이을 다음 별(별의 번호). 다 그렸으면 null */
export function targetStar(round: Round): number | null {
  const { path } = round.sky;
  return round.reached < path.length ? path[round.reached] : null;
}

/** 손끝이 걸려 있는 별. 아직 첫 별을 안 눌렀으면 null */
export function tipStar(round: Round): number | null {
  return round.reached > 0 ? round.sky.path[round.reached - 1] : null;
}

/** 별마다: 이미 이은 별인가 */
export function litStars(round: Round): boolean[] {
  const lit = round.sky.stars.map(() => false);
  for (let i = 0; i < round.reached; i += 1) lit[round.sky.path[i]] = true;
  return lit;
}

/** 별이 밝아졌나(연달아 잘 잇는 중) */
export function isBright(round: Round): boolean {
  return round.streak >= BRIGHT_STREAK;
}

/** 지금 손을 놓쳐서 못 잡는 중인가 */
export function isStunned(round: Round, now: number): boolean {
  return now < round.stunUntil;
}

/** 지금 손 모양이 길을 보여 줄 때인가(한참 나아가지 못했다) */
export function needsHelp(round: Round, now: number): boolean {
  const isShown = round.sky.stage.peek === 0 || round.reached === 0;
  return round.phase === "draw" && isShown && !round.isHeld && now - round.progressAt > HELP_MS;
}

/** 지금 별똥별의 자리. 없으면 null */
export function cometAt(round: Round, now: number): Point | null {
  const { comet } = round;
  if (!comet) return null;
  const along = (now - comet.bornAt) / COMET_MS;
  if (along < 0 || along > 1) return null;
  const { from, to } = comet;
  return { x: from.x + (to.x - from.x) * along, y: from.y + (to.y - from.y) * along };
}

/** 누른다 */
export function press(round: Round, at: Point, now: number): RoundEvent[] {
  if (round.phase !== "draw") return [];
  if (isStunned(round, now)) return [{ type: "refuse", why: "stun" }];
  const events: RoundEvent[] = [];
  const tip = tipStar(round);
  if (tip === null) {
    const first = starAt(round.sky, round.sky.path[0], now);
    if (gap(at, first) > HIT_GRAB) return [{ type: "refuse", why: "first" }];
    round.isHeld = true;
    round.finger = at;
    reach(round, now, false, events);
    return events;
  }
  if (catchComet(round, at, now, events)) return events;
  const tipAt = starAt(round.sky, tip, now);
  if (gap(at, tipAt) > HIT_GRAB) return [{ type: "refuse", why: "tip" }];
  round.isHeld = true;
  round.finger = at;
  return events;
}

/** 누른 채 옮긴다 */
export function drag(round: Round, to: Point, now: number): RoundEvent[] {
  const from = round.finger;
  if (!round.isHeld || !from || round.phase !== "draw") return [];
  const events: RoundEvent[] = [];
  const length = gap(from, to),
    ratio = length / SWEEP,
    pieces = Math.ceil(ratio),
    steps = Math.max(1, pieces);
  for (let i = 1; i <= steps && round.isHeld; i += 1) {
    const t = i / steps,
      spot = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    touch(round, spot, now, events);
  }
  if (round.isHeld) round.finger = to;
  return events;
}

/** 손을 뗀다 */
export function lift(round: Round, now: number): RoundEvent[] {
  if (!round.isHeld || round.phase !== "draw") return [];
  round.isHeld = false;
  round.finger = null;
  round.streak = 0;
  if (round.sky.stage.isFree) return [{ type: "drop", isUndone: false }];
  round.isClean = false;
  round.slips += 1;
  round.missesHere += 1;
  round.progressAt = now;
  const isUndone = undo(round);
  const again = now + PEEK_STEP_MS;
  peek(round, again);
  return [{ type: "drop", isUndone }];
}

/** 시간이 흐른다: 별똥별이 오고 가고, 다 그린 별자리 다음에 새 별자리가 뜬다 */
export function tick(round: Round, now: number): RoundEvent[] {
  if (round.phase === "named") {
    const wait = round.isClean ? NEXT_CLEAN_MS : NEXT_MS;
    if (now - round.namedAt < wait) return [];
    nextSky(round, now);
    return [{ type: "next" }];
  }
  if (round.phase !== "draw") return [];
  const { comet } = round;
  if (comet && now - comet.bornAt > COMET_MS) round.comet = null;
  if (!round.comet && now >= round.cometAt) launchComet(round, now);
  // 한참 헤매면 다시 비춰 준다
  const isLost = now - round.progressAt > HELP_MS && now - peekEnd(round) > HELP_MS;
  if (round.sky.stage.peek > 0 && isLost) peek(round, now);
  return swat(round, now);
}

/** 화면이 바뀌어 긋는 자리의 크기가 달라졌다 — 다음 별자리부터 그 크기로 뜬다 */
export function resizeArena(round: Round, arena: Arena) {
  round.arena = arena;
}

/* ─── 내부 ─────────────────────────── */

// 손가락이 지나간 한 점에서 일어나는 일: 별똥별 → 이을 별 → 엉뚱한 별 → 비행기
function touch(round: Round, spot: Point, now: number, events: RoundEvent[]) {
  const { sky } = round;
  if (catchComet(round, spot, now, events)) return;
  const target = targetStar(round);
  if (target === null) return;
  const reachable = isBright(round) ? HIT_BRIGHT : HIT,
    targetAt = starAt(sky, target, now);
  if (gap(spot, targetAt) <= reachable) {
    reach(round, now, false, events);
    return;
  }
  const lit = litStars(round);
  for (let i = 0; i < sky.stars.length; i += 1) {
    if (lit[i] || i === target) continue;
    const wrongAt = starAt(sky, i, now);
    if (gap(spot, wrongAt) > WRONG_HIT) continue;
    if (sky.stage.isFree) nudge(round, i, now, events);
    else slip(round, "star", spot, now, events, i);
    return;
  }
  for (const plane of sky.planes) {
    const planeNow = planeAt(plane, now);
    if (gap(spot, planeNow) > PLANE_HIT) continue;
    slip(round, "plane", spot, now, events);
    return;
  }
}

// 다음 별에 닿았다
function reach(round: Round, now: number, isFree: boolean, events: RoundEvent[]) {
  const { sky } = round,
    node = round.reached,
    isFlowing = node > 0 && now - round.lastLinkAt <= FLOW_MS;
  round.reached += 1;
  round.streak = isFlowing ? round.streak + 1 : 1;
  round.lastLinkAt = now;
  round.progressAt = now;
  events.push({ type: "link", node, star: sky.path[node], streak: round.streak, isFree });
  if (round.reached < sky.path.length) {
    if (round.reached >= round.peekFrom + round.peekCount) peek(round, now);
    // 쉬지 않고 이으면 유성이 다음 별을 거저 이어 준다(마지막 별은 손으로 닿는다)
    const left = sky.path.length - round.reached,
      isDash = !isFree && round.streak % DASH_EVERY === 0 && left >= 2;
    if (!isDash) return;
    events.push({ type: "dash" });
    reach(round, now, true, events);
    return;
  }
  round.done += 1;
  round.isHeld = false;
  round.finger = null;
  round.comet = null;
  round.namedAt = now;
  if (round.isClean) round.cleans += 1;
  events.push({ type: "named", shape: sky.shape, isClean: round.isClean });
  const isCleared = round.goal !== null && round.done >= round.goal;
  round.phase = isCleared ? "cleared" : "named";
  if (isCleared) events.push({ type: "clear" });
}

function slip(
  round: Round,
  why: Slip,
  at: Point,
  now: number,
  events: RoundEvent[],
  star: number | null = null,
) {
  const worst = STUN_MS.length - 1,
    index = Math.min(round.slipsHere, worst);
  round.isHeld = false;
  round.finger = null;
  round.streak = 0;
  round.isClean = false;
  round.slipsHere += 1;
  round.missesHere += 1;
  round.slips += 1;
  round.stunUntil = now + STUN_MS[index];
  round.progressAt = round.stunUntil;
  const isUndone = undo(round);
  // 못 잡는 동안 그 자리부터 다시 비춰 준다(다시 잡을 때는 이미 본 뒤다)
  const again = now + SLIP_PEEK_MS;
  peek(round, again);
  events.push({ type: "slip", why, at, isUndone, star });
}

// 지금 닿은 데부터 다음 몇 개를 차례로 비춘다(배우는 별자리는 비추지 않는다 — 이을 별이 내내 숨 쉰다)
function peek(round: Round, at: number) {
  const { sky } = round,
    from = Math.max(1, round.reached),
    left = sky.path.length - from;
  round.peekFrom = from;
  round.peekCount = Math.min(sky.stage.peek, left);
  round.peekAt = at;
}

// 지금 비치는 별들
function peeking(round: Round, now: number): number[] {
  const shown: number[] = [];
  for (let i = 0; i < round.peekCount; i += 1) {
    const node = round.peekFrom + i,
      since = now - round.peekAt - i * PEEK_STEP_MS;
    if (node >= round.reached && since >= 0 && since < PEEK_ON_MS) shown.push(round.sky.path[node]);
  }
  return shown;
}

// 새 별자리가 떴다: 조금 뒤 첫 묶음을 비추고, 고양이가 있는 단이면 그 묶음이 끝난 뒤 별 하나를 친다
function openSky(round: Round, now: number) {
  const { stage } = round.sky;
  const risen = now + PEEK_RISE_MS;
  peek(round, risen);
  round.swatAt = stage.hasCat ? peekEnd(round) + SWAT_AFTER : null;
}

// 고양이가 방금 비춘 묶음의 마지막 별을 친다(그 별이 한 번만 지나는 별이고 아직 안 이었을 때만)
function swat(round: Round, now: number): RoundEvent[] {
  if (round.swatAt === null || now < round.swatAt) return [];
  round.swatAt = null;
  const { sky } = round,
    { path } = sky,
    last = round.peekFrom + round.peekCount - 1,
    first = Math.max(1, round.reached);
  for (let node = last; node >= first; node -= 1) {
    const star = path[node],
      isOnce = path.indexOf(star) === node && path.lastIndexOf(star) === node;
    if (!isOnce || !swatStar(sky, node, now, round.rng)) continue;
    // 미끄러지는 것을 보고 다시 겨눌 틈
    const settled = now + SWAT_MS;
    round.progressAt = Math.max(round.progressAt, settled);
    return [{ type: "swat", star }];
  }
  return [];
}

function nudge(round: Round, star: number, now: number, events: RoundEvent[]) {
  if (now - round.nudgedAt < NUDGE_EVERY) return;
  round.nudgedAt = now;
  events.push({ type: "nudge", star });
}

// 마지막 한 줄을 푼다(첫 별은 남긴다)
function undo(round: Round): boolean {
  if (round.reached <= 1) return false;
  round.reached -= 1;
  return true;
}

function catchComet(round: Round, spot: Point, now: number, events: RoundEvent[]): boolean {
  const at = cometAt(round, now);
  if (!at || round.reached === 0 || gap(spot, at) > COMET_HIT) return false;
  round.comet = null;
  round.caught += 1;
  round.cometAt = now + cometGap(round, false);
  events.push({ type: "comet", at });
  reach(round, now, true, events);
  return true;
}

// 별똥별을 띄운다: 아직 안 이은 별을 스치지 않는 길로(잡으러 가다 손을 놓치면 억울하다). 못 찾으면 이번은 거른다
function launchComet(round: Round, now: number) {
  const { sky, arena, rng } = round;
  round.cometAt = now + cometGap(round, false);
  const left = sky.path.length - round.reached;
  if (!sky.stage.hasComets || round.reached === 0 || left < 2) return;
  // 별똥별 비는 짧게 여러 번 떨어진다 — 별 사이의 틈으로도 지나간다
  const lit = litStars(round),
    { isShower } = sky.stage,
    room = isShower ? SHOWER_CLEAR : COMET_HIT + WRONG_HIT,
    clear = room + sky.stage.drift,
    tries = isShower ? 80 : 12;
  for (let attempt = 0; attempt < tries; attempt += 1) {
    const isLeftward = rng() < 0.5,
      wide = isShower ? { x: arena.w * rng() * 0.75, y: arena.h * rng() * 0.75 } : null,
      high = wide ?? { x: arena.w * (0.1 + rng() * 0.3), y: arena.h * rng() * 0.3 },
      far = wide
        ? { x: wide.x + SHOWER_RUN.x, y: wide.y + SHOWER_RUN.y }
        : { x: arena.w * (0.6 + rng() * 0.3), y: arena.h * (0.45 + rng() * 0.4) },
      start = high,
      low = far,
      from = isLeftward ? { x: arena.w - start.x, y: start.y } : start,
      to = isLeftward ? { x: arena.w - low.x, y: low.y } : low;
    const isNearStar = sky.stars.some((star, i) => !lit[i] && gapToLine(star, from, to) < clear);
    if (isNearStar) continue;
    round.comet = { from, to, bornAt: now };
    return;
  }
}

function nextSky(round: Round, now: number) {
  const shape = round.queue.shift() ?? anyShape(round.rng),
    stage = stageAt(round.done);
  round.sky = buildSky(shape, stage, round.arena, round.rng);
  round.reached = 0;
  round.isHeld = false;
  round.finger = null;
  round.slipsHere = 0;
  round.missesHere = 0;
  round.streak = 0;
  round.isClean = true;
  round.phase = "draw";
  round.progressAt = now;
  round.comet = null;
  round.cometAt = now + cometGap(round, true);
  openSky(round, now);
}

// 다음 별똥별까지(ms). 별똥별 비가 오는 단에서는 훨씬 잦다
function cometGap(round: Round, isFirst: boolean): number {
  const roll = round.rng();
  if (round.sky.stage.isShower)
    return isFirst ? SHOWER_FIRST + roll * SHOWER_SPREAD : SHOWER_EVERY + roll * SHOWER_SPREAD;
  return isFirst ? COMET_FIRST + roll * COMET_SPREAD : COMET_EVERY + roll * COMET_SPREAD;
}
