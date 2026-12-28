import type { Rng } from "./rng";
import { seeded } from "./rng";
import type { Shape } from "./shapes";
import type { Sky } from "./sky";
import { anyShape, buildSky, lineUp, planeAt, stageAt, starAt } from "./sky";
import type { Arena, Point } from "./view";
import { gap, gapToLine } from "./view";

// 한 판의 판정. 숨 쉬는 별을 누른 채, 다음 별로 손을 떼지 않고 이어 가면 선이 남아 그림이 된다.
// 엉뚱한 별이나 비행기 불빛을 건드리면 손을 놓치고(잠깐 못 잡는다) 마지막 한 줄이 풀린다. 손을 떼도 한 줄이 풀린다.
// 그래서 가만히 두면 아무 일도 없고, 마구 문지르면 풀리기만 한다. 별똥별을 잡으면 한 줄이 공짜다.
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
export const FLOW_MS = 1500;
/** 손을 놓치고 다시 못 잡는 시간(ms): 같은 별자리에서 거듭 놓칠수록 길다 */
export const STUN_MS: readonly number[] = [900, 1400, 1900];
/** 별자리가 뜨고 다음 별자리가 나오기까지(ms): 한 번도 안 놓치고 그렸으면 짧다 */
export const NEXT_MS = 1700,
  NEXT_CLEAN_MS = 1300;
/** 이만큼(ms) 나아가지 못하면 손 모양이 길을 다시 보여 준다 */
export const HELP_MS = 5000;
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
  /** 선 하나가 이어졌다(node: 닿은 순서, 0 은 첫 별). isFree 는 별똥별이 이어 준 것 */
  | { type: "link"; node: number; star: number; streak: number; isFree: boolean }
  /** 손을 놓쳤다. isUndone 이면 마지막 한 줄이 풀렸다 */
  | { type: "slip"; why: Slip; at: Point; isUndone: boolean }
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
  /** 이 별자리에서 놓친 수, 한 판에서 놓친 수(뗀 것도 센다) */
  slipsHere: number;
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
  return {
    goal,
    done: first,
    sky,
    reached: 0,
    isHeld: false,
    finger: null,
    stunUntil: 0,
    slipsHere: 0,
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
    cleans: 0,
    caught: 0,
    arena,
    queue,
    rng,
  };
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
  return round.phase === "draw" && !round.isHeld && now - round.progressAt > HELP_MS;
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
  round.progressAt = now;
  return [{ type: "drop", isUndone: undo(round) }];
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
  return [];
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
    else slip(round, "star", spot, now, events);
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
  if (round.reached < sky.path.length) return;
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

function slip(round: Round, why: Slip, at: Point, now: number, events: RoundEvent[]) {
  const worst = STUN_MS.length - 1,
    index = Math.min(round.slipsHere, worst);
  round.isHeld = false;
  round.finger = null;
  round.streak = 0;
  round.isClean = false;
  round.slipsHere += 1;
  round.slips += 1;
  round.stunUntil = now + STUN_MS[index];
  round.progressAt = round.stunUntil;
  const isUndone = undo(round);
  events.push({ type: "slip", why, at, isUndone });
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
  round.cometAt = now + COMET_EVERY + round.rng() * COMET_SPREAD;
  events.push({ type: "comet", at });
  reach(round, now, true, events);
  return true;
}

// 별똥별을 띄운다: 아직 안 이은 별을 스치지 않는 길로(잡으러 가다 손을 놓치면 억울하다). 못 찾으면 이번은 거른다
function launchComet(round: Round, now: number) {
  const { sky, arena, rng } = round;
  round.cometAt = now + COMET_EVERY + rng() * COMET_SPREAD;
  const left = sky.path.length - round.reached;
  if (!sky.stage.hasComets || round.reached === 0 || left < 2) return;
  const lit = litStars(round),
    clear = COMET_HIT + WRONG_HIT + sky.stage.drift;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const isLeftward = rng() < 0.5,
      high = { x: arena.w * (0.1 + rng() * 0.3), y: arena.h * rng() * 0.3 },
      low = { x: arena.w * (0.6 + rng() * 0.3), y: arena.h * (0.45 + rng() * 0.4) },
      from = isLeftward ? { x: arena.w - high.x, y: high.y } : high,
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
  round.streak = 0;
  round.isClean = true;
  round.phase = "draw";
  round.progressAt = now;
  round.comet = null;
  round.cometAt = now + COMET_FIRST + round.rng() * COMET_SPREAD;
}
