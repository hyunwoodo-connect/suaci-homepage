import { farEnd, lineKey, nextOnRoute } from "./graph";
import type { Rng } from "./rng";
import type { Point, Sky } from "./sky";
import { CORE, REACH, STAGES, drawSky } from "./sky";

// 한 판의 판정. 그림도 시계도 모른다 — 손가락이 어디를 눌렀고 어디로 갔는지(별자리 단위)와 지금 시각(ms)만 받는다.
// 규칙: 별을 눌러 시작하고, 떼지 않은 채 선이 있는 별로만 간다. 그은 선을 되밟는 것은 봐주고(아무 일도 없다),
// 선이 없는 별을 밟거나·일방통행을 거스르거나·갈 선이 없는 별에 갇히거나·다 긋기 전에 떼면 그 별자리를 처음부터 다시 그린다(잠깐 못 누른다).
// 배우는 별자리(STAGES 의 isForgiving)는 틀릴 일이 없다 — 손을 떼도 그은 선이 남아 그 별에서 이어 긋고, 선이 없는 별은 없는 셈 친다

/** 깨려면 그릴 별자리의 수 */
export const GOAL = STAGES.length;
/** 틀리고 나서 다시 누를 수 있기까지(ms) — 길을 안 읽고 긋는 손이 치르는 값. 읽는 데 드는 시간보다 길어야 읽는 쪽이 이긴다 */
export const SLIP_MS = 1400;
/** 다음 별자리가 뜨고 누를 수 있기까지(ms) */
export const NEXT_MS = 500;
/**
 * 한 별자리에서 이만큼(ms) 헤매면 시작할 별과 길을 짚어 준다. 틀린 수가 아니라 벽시계로 잰다 —
 * 빨리 여러 번 틀려서 앞당길 수 없고, 기다렸다 따라 긋는 것은 읽고 긋는 것보다 느리다
 */
export const HELP_MS = 10000;

/** 왜 처음부터인가: 갈 선이 없는 별에 갇혔다 · 선이 없는 별을 밟았다 · 일방통행을 거슬렀다 · 다 긋기 전에 손을 뗐다 */
export type Slip = "stuck" | "astray" | "against" | "dropped";

/** 누른 결과: 긋기 시작 · 다른 손가락이 긋는 중 · 아직 못 누르는 때 · 별이 아닌 곳 · 여기서는 시작 못 한다(알려 준 별이 따로 있다) */
export type Press = "start" | "busy" | "locked" | "miss" | "refused";

/** 한 판 */
export interface Round {
  rng: Rng;
  /** 지금 별자리 */
  sky: Sky;
  /** 미리 지어 둔 다음 별자리(없으면 넘어갈 때 짓는다) */
  upcoming: Sky | null;
  /** 지금 별자리가 몇 번째 틀인가(STAGES 의 자리) */
  stage: number;
  /** 선마다 그었나 */
  taken: boolean[];
  /** 지나온 별(순서대로). 비어 있으면 아직 안 누른 것 */
  trail: number[];
  /** 긋고 있는 손가락(pointerId). 한 번에 하나만 받는다 */
  finger: number | null;
  /** 이 시각(ms)까지는 누를 수 없다 */
  lockedUntil: number;
  /** 지금 별자리가 뜬 시각(ms) — 도는 하늘의 각을 여기서부터 잰다 */
  openedAt: number;
  /** 다 그린 별자리의 수 */
  done: number;
  /** 깬 뒤 목표 없이 계속 노는 중인가 */
  isEndless: boolean;
}

/** 손가락이 한 번 움직여 생긴 일 */
export interface Stroke {
  /** 새로 그은 선(sky.lines 의 자리, 그은 순서) */
  lines: number[];
  /** 틀렸으면 그 까닭 */
  slip: Slip | null;
  /** 틀린 자리의 별(astray·against: 밟은 별, stuck: 갇힌 별) */
  slipStar: number | null;
  /** 이 움직임으로 다 그린 별자리(다음 별자리로 넘어가기 전의 것) */
  finished: Sky | null;
}

/** 새 판 */
export function startRound(rng: Rng, now: number): Round {
  const sky = drawSky(STAGES[0], rng);
  return {
    rng,
    sky,
    upcoming: null,
    stage: 0,
    taken: sky.lines.map(() => false),
    trail: [],
    finger: null,
    lockedUntil: 0,
    openedAt: now,
    done: 0,
    isEndless: false,
  };
}

/** 깼나(여덟 별자리를 다 그렸나) */
export function isCleared(round: Round): boolean {
  return !round.isEndless && round.done >= GOAL;
}

/** 길을 짚어 주는 중인가: 이 별자리에서 HELP_MS 넘게 헤맸다(배우는 별자리는 짚을 것이 없다) */
export function isGuiding(round: Round, now: number): boolean {
  const { isForgiving } = STAGES[round.stage];
  return !isForgiving && !isCleared(round) && now - round.openedAt >= HELP_MS;
}

/** 시작할 별을 알려 주는 중인가 — 그때는 그 별에서만 시작할 수 있다 */
export function isHinting(round: Round, now: number): boolean {
  return STAGES[round.stage].isHinted || isGuiding(round, now);
}

/** 지금 고리로 알려 줄 별: 긋다 뗀 별자리면 이어 그을 별, 시작 별을 알려 주는 중이면 그 별들 */
export function ringStars(round: Round, now: number): readonly number[] {
  if (round.finger !== null) return [];
  if (round.trail.length > 0) return round.trail.slice(-1);
  return isHinting(round, now) ? round.sky.starts : [];
}

/** 길을 짚어 주는 중이면 지금 별에서 다음에 그을 선(sky.lines 의 자리). 긋는 중이 아니거나 이미 틀린 길이면 null */
export function guideLine(round: Round, now: number): number | null {
  const here = round.trail[round.trail.length - 1];
  if (here === undefined || round.finger === null || !isGuiding(round, now)) return null;
  return nextOnRoute(round.sky.lines, round.sky.oneWay, round.taken, here);
}

/** 손가락을 댔다 */
export function press(round: Round, finger: number, at: Point, now: number): Press {
  if (round.finger !== null) return "busy";
  if (isCleared(round) || now < round.lockedUntil) return "locked";
  const star = round.sky.stars.findIndex((s) => Math.hypot(s.x - at.x, s.y - at.y) <= REACH);
  if (star === -1) return "miss";
  // 배우는 별자리에서 긋다 뗐으면 뗀 그 별에서만 이어 긋는다
  const resume = round.trail[round.trail.length - 1];
  if (resume !== undefined) {
    if (star !== resume) return "refused";
    round.finger = finger;
    return "start";
  }
  if (isHinting(round, now) && !round.sky.starts.includes(star)) return "refused";
  round.finger = finger;
  round.trail = [star];
  return "start";
}

/** 손가락이 from 에서 to 로 갔다(그 사이에 지난 별을 지난 순서대로 본다 — 빨리 그어도 건너뛰지 않는다) */
export function drag(round: Round, finger: number, from: Point, to: Point, now: number): Stroke {
  const stroke: Stroke = { lines: [], slip: null, slipStar: null, finished: null };
  if (round.finger !== finger) return stroke;
  const { sky } = round;
  let since = 0;
  for (;;) {
    const here = round.trail[round.trail.length - 1];
    const next = nextStar(round, here, from, to, since);
    if (!next) return stroke;
    if (next.slip) return slipped(round, stroke, next.slip, next.star, now);
    round.taken[next.line] = true;
    round.trail.push(next.star);
    stroke.lines.push(next.line);
    since = next.along;
    if (round.taken.every(Boolean)) {
      stroke.finished = sky;
      advance(round, now);
      return stroke;
    }
    if (freeLines(round, next.star).length === 0)
      return slipped(round, stroke, "stuck", next.star, now);
  }
}

/** 손가락을 뗐다(화면 밖으로 나가거나 끊긴 것도 뗀 것이다). 긋던 선이 있었으면 "dropped" — 배우는 별자리에서는 선이 남는다 */
export function lift(round: Round, finger: number, now: number): Slip | null {
  if (round.finger !== finger) return null;
  const hadLines = round.trail.length > 1;
  round.finger = null;
  if (hadLines && STAGES[round.stage].isForgiving) return null;
  round.trail = [];
  if (!hadLines) return null;
  restart(round, now);
  return "dropped";
}

/** 깬 뒤 목표 없이 계속 논다: 마지막 틀의 별자리가 이어서 나온다 */
export function goOn(round: Round, now: number) {
  round.isEndless = true;
  open(round, now);
}

/** 다음 별자리를 미리 지어 둔다 — 짓는 데 수십 ms 가 걸릴 수 있어, 넘어가는 순간이 아니라 손이 쉬는 때에 부른다 */
export function prepare(round: Round) {
  const next = round.done + 1,
    isLast = !round.isEndless && next >= GOAL;
  if (round.upcoming || isLast) return;
  const last = GOAL - 1,
    stage = Math.min(next, last);
  round.upcoming = drawSky(STAGES[stage], round.rng);
}

/** 별에서 갈 수 있는, 아직 안 그은 선들(sky.lines 의 자리). 일방통행을 거스르는 선은 뺀다 */
export function freeLines(round: Round, star: number): number[] {
  const { lines, oneWay } = round.sky;
  return lines.flatMap((line, index) => {
    const isOpen = !round.taken[index] && farEnd(line, oneWay[index], star) !== null;
    return isOpen ? [index] : [];
  });
}

/* ─── 내부 ─────────────────────────── */

interface Entered {
  star: number;
  /** 그 별로 가는 안 그은 선. 갈 수 없는 별이면 -1 */
  line: number;
  /** 갈 수 없는 별이면 그 까닭 */
  slip: Slip | null;
  /** from→to 의 어디에서 닿았나(0..1) */
  along: number;
}

// since 뒤로 가장 먼저 닿는 별. 그은 선으로 이어진 별은 없는 셈 친다(되밟기는 봐준다)
function nextStar(
  round: Round,
  here: number,
  from: Point,
  to: Point,
  since: number,
): Entered | null {
  const { stars, lines, oneWay } = round.sky,
    { isForgiving } = STAGES[round.stage];
  const lineOf = new Map(lines.map(([a, b], index) => [lineKey(a, b), index] as const));
  let first: Entered | null = null;
  stars.forEach((center, star) => {
    if (star === here) return;
    const key = lineKey(here, star),
      index = lineOf.get(key);
    if (index !== undefined && round.taken[index]) return;
    const canGo = index !== undefined && farEnd(lines[index], oneWay[index], here) !== null,
      line = canGo ? index : -1,
      isOpen = line !== -1;
    // 배우는 별자리에서는 갈 수 없는 별을 밟아도 아무 일이 없다
    if (!isOpen && isForgiving) return;
    // 갈 수 없는 별은 한가운데를 밟아야 틀린 것이다(스친 것은 봐준다)
    const radius = isOpen ? REACH : CORE;
    const along = entryAlong(from, to, center, radius, since);
    if (along === null || (first && first.along <= along)) return;
    const wrong: Slip = index === undefined ? "astray" : "against";
    first = { star, line, slip: isOpen ? null : wrong, along };
  });
  return first;
}

// 선분 from→to 가 since 뒤로 원(center, radius)에 처음 들어서는 자리(0..1). 안 닿으면 null
function entryAlong(
  from: Point,
  to: Point,
  center: Point,
  radius: number,
  since: number,
): number | null {
  const dx = to.x - from.x,
    dy = to.y - from.y,
    fx = from.x - center.x,
    fy = from.y - center.y;
  const a = dx * dx + dy * dy,
    b = 2 * (fx * dx + fy * dy),
    c = fx * fx + fy * fy - radius * radius;
  if (a === 0) return c <= 0 ? since : null;
  const inside = b * b - 4 * a * c;
  if (inside < 0) return null;
  const root = Math.sqrt(inside),
    enter = (-b - root) / (2 * a),
    leave = (-b + root) / (2 * a);
  if (leave < since) return null;
  const along = Math.max(enter, since);
  return along <= 1 ? along : null;
}

function slipped(round: Round, stroke: Stroke, slip: Slip, star: number, now: number): Stroke {
  stroke.slip = slip;
  stroke.slipStar = star;
  restart(round, now);
  return stroke;
}

// 이 별자리를 처음부터: 그은 선을 지우고 잠깐 못 누르게 한다
function restart(round: Round, now: number) {
  round.taken.fill(false);
  round.trail = [];
  round.finger = null;
  round.lockedUntil = now + SLIP_MS;
}

function advance(round: Round, now: number) {
  round.done += 1;
  round.finger = null;
  if (isCleared(round)) return;
  open(round, now);
}

function open(round: Round, now: number) {
  const last = GOAL - 1;
  round.stage = Math.min(round.done, last);
  round.sky = round.upcoming ?? drawSky(STAGES[round.stage], round.rng);
  round.upcoming = null;
  round.taken = round.sky.lines.map(() => false);
  round.trail = [];
  round.finger = null;
  round.lockedUntil = now + NEXT_MS;
  round.openedAt = now;
}
