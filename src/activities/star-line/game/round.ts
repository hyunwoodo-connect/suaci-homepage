import type { Rng } from "./rng";
import { seeded } from "./rng";
import type { Shape } from "./shapes";
import type { PasserKind, Sky } from "./sky";
import { anyShape, buildSky, lineUp, passerAt, restLonger, stageAt, starAt, swatStar } from "./sky";
import type { Arena, Point } from "./view";
import { gap, gapToLine } from "./view";

// 한 판의 판정. 숨 쉬는 별을 누른 채, 다음 별로 손을 떼지 않고 이어 가면 선이 남아 그림이 된다.
// 외울 것은 없다 — 이을 별은 늘 켜져 있고 그다음 별도 희미하게 보인다. 깊이는 '언제 긋느냐'다:
// 하늘을 지나가는 것(고래·비행기·구름·풍선·별똥별)이 긋고 있는 선이나 이번 별자리에서 이미 그은 선에 닿으면
// 그 선이 끊기고, 끊긴 별부터 다시 잇는다. 그래서 지나가길 기다렸다가 틈에 긋는다.
// 이을 별은 켜진 직후 잠깐 가장 밝다. 밝을 때 닿으면 유성 게이지가 차고, 다 차면 유성이 다음 선 하나를 거저 잇는다.
// 유성이 그은 선은 끊기지 않는다. 식은 뒤에 닿아도 이어진다. 손을 떼면 긋던 선만 사라진다(이득도 벌도 없다).
// 엉뚱한 별을 건드리면 손을 놓치고 마지막 한 줄이 풀린다 — 마구 문지르면 풀리기만 한다.
// 시간은 모두 '지금'(ms)으로 받는다 — 판정은 시계를 스스로 보지 않는다

/** 깨는 데 그릴 별자리의 수 */
export const GOAL = 8;
/** 별에 닿았다고 치는 거리(별자리 단위): 이을 별 · 손끝 별을 다시 잡을 때 */
export const HIT = 0.085,
  HIT_GRAB = 0.11;
/** 엉뚱한 별에 닿았다고 치는 거리 — 이을 별보다 좁다(스치기만 한 손은 봐준다) */
export const WRONG_HIT = 0.062;
/** 이을 별이 켜지고 가장 밝은 시간(ms) — 이 안에 닿으면 반짝 */
export const BRIGHT_MS = 1200;
/** 반짝이 이만큼 모이면 유성이 다음 선 하나를 거저 잇는다 */
export const GAUGE_FULL = 4;
/** 엉뚱한 별을 건드려 다시 못 잡는 시간(ms): 같은 별자리에서 거듭할수록 길다 */
export const STUN_MS: readonly number[] = [700, 900, 1100];
/** 선이 끊기고 다시 못 잡는 시간(ms) — 이 동안에는 더 끊기지도 않는다 */
export const CUT_STUN_MS = 550;
/** 같은 별자리에서 선을 끊은 것은 끊을 때마다 이만큼(ms) 더 쉬었다 온다(느린 손도 틈을 얻는다) */
export const MERCY_MS = 3000,
  MERCY_MOST = 6;
/** 긋는 선이 이보다 짧으면(단위) 끊기지 않는다 — 손끝 별을 누른 채 기다리는 손은 안전하다 */
export const SAFE_REACH = 0.07;
/** 별자리가 뜨고 다음 별자리가 나오기까지(ms): 한 번도 안 끊기고 그렸으면 짧다 */
export const NEXT_MS = 800,
  NEXT_CLEAN_MS = 600;
/** 이만큼(ms) 나아가지 못하면 손 모양이 긋는 법을 다시 보여 준다 */
export const HELP_MS = 5000;
/** 고양이는 새 별자리가 뜨고 이만큼(ms) 뒤에 별을 친다 */
export const SWAT_AFTER = 1500;
/** 배우는 별자리에서 엉뚱한 별을 건드렸다는 말을 거듭하지 않는 사이(ms) */
const NUDGE_EVERY = 900;
/** 손가락이 지나간 길을 이 간격(단위)으로 끊어 본다 — 빠르게 그어도 별을 건너뛰지 않게 */
const SWEEP = 0.02;

/** 판정이 알리는 일 */
export type RoundEvent =
  /** 선 하나가 이어졌다(node: 닿은 순서, 0 은 첫 별). isFree 는 유성이 이어 준 것, isBright 는 밝을 때 닿은 것 */
  | { type: "link"; node: number; star: number; isFree: boolean; isBright: boolean; gauge: number }
  /** 엉뚱한 별을 건드려 손을 놓쳤다. isUndone 이면 마지막 한 줄이 풀렸다 */
  | { type: "slip"; at: Point; isUndone: boolean; star: number }
  /** 지나가던 것에 선이 끊겼다. lost: 사라진 선의 수(긋던 선은 세지 않는다). isFree: 처음이라 봐줬다 */
  | { type: "cut"; by: PasserKind; at: Point; lost: number; isFree: boolean }
  /** 게이지가 다 차서 유성이 나갔다(바로 뒤의 link 가 거저 이어진 선이다) */
  | { type: "dash" }
  /** 고양이가 별 하나를 쳐서 옮겼다 */
  | { type: "swat"; star: number }
  /** 배우는 별자리에서 엉뚱한 별을 건드렸다(벌은 없다) */
  | { type: "nudge"; star: number }
  /** 긋다가 손을 뗐다 */
  | { type: "drop" }
  /** 누른 자리가 잡을 데가 아니다: 아직 못 잡는다 · 첫 별이 아니다 · 손끝 별이 아니다 */
  | { type: "refuse"; why: "stun" | "first" | "tip" }
  /** 별자리를 다 그렸다. isClean 이면 한 번도 안 끊기고 */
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
  /** 이 별자리에서: 엉뚱한 별을 건드린 수 · 선이 끊긴 수 */
  slipsHere: number;
  cutsHere: number;
  /** 한 판에서 놓친 수(엉뚱한 별 + 끊김), 끊긴 수, 무엇에 몇 번 끊겼나 */
  slips: number;
  cuts: number;
  cutsBy: Partial<Record<PasserKind, number>>;
  /** 처음 끊기는 것은 봐준다 — 이미 봤나 */
  hasSeenCut: boolean;
  /** 유성 게이지(0..GAUGE_FULL), 한 판에서 반짝한 수 */
  gauge: number;
  sparks: number;
  /** 유성이 그은 선(긋는 순서에서 그 선이 닿은 별의 차례) — 지나가는 것에 끊기지 않는다 */
  sure: number[];
  /** 유성이 막 지나가서, 다음 별에 닿을 때까지는 긋는 선도 끊기지 않는다 */
  isCoasting: boolean;
  /** 이을 별이 켜진 때 — 여기서 BRIGHT_MS 동안 가장 밝다 */
  brightAt: number;
  /** 이 별자리를 한 번도 안 놓치고 그리고 있나 */
  isClean: boolean;
  phase: "draw" | "named" | "cleared";
  namedAt: number;
  /** 마지막으로 나아간 때 */
  progressAt: number;
  nudgedAt: number;
  /** 고양이가 별을 칠 때와 칠 별(긋는 순서의 몇 번째). 안 치거나 이미 쳤으면 null */
  swatAt: number | null;
  swatNode: number;
  /** 한 번도 안 놓치고 그린 별자리의 수 */
  cleans: number;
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
    sky = buildSky(shape, stage, arena, rng, now);
  const round: Round = {
    goal,
    done: first,
    sky,
    reached: 0,
    isHeld: false,
    finger: null,
    stunUntil: 0,
    slipsHere: 0,
    cutsHere: 0,
    slips: 0,
    cuts: 0,
    cutsBy: {},
    hasSeenCut: first > 0,
    gauge: 0,
    sparks: 0,
    sure: [],
    isCoasting: false,
    brightAt: now,
    isClean: true,
    phase: "draw",
    namedAt: 0,
    progressAt: now,
    nudgedAt: -NUDGE_EVERY,
    swatAt: null,
    swatNode: 0,
    cleans: 0,
    arena,
    queue,
    rng,
  };
  openSky(round, now);
  return round;
}

/** 이을 다음 별(별의 번호) — 늘 켜져 있다. 다 그렸으면 null */
export function targetStar(round: Round): number | null {
  const { path } = round.sky;
  return round.reached < path.length ? path[round.reached] : null;
}

/** 그다음 별(희미하게 미리 보인다). 없으면 null */
export function previewStar(round: Round): number | null {
  const { path } = round.sky,
    after = round.reached + 1;
  return after < path.length ? path[after] : null;
}

/** 이을 별이 지금 얼마나 밝은가(1 = 막 켜졌다 … 0 = 식었다). 첫 별은 누르기 전이라 늘 0 */
export function glow(round: Round, now: number): number {
  if (round.phase !== "draw" || round.reached === 0) return 0;
  const left = 1 - (now - round.brightAt) / BRIGHT_MS,
    warm = Math.max(0, left);
  return Math.min(1, warm);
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

/** 지금 손을 놓쳐서 못 잡는 중인가 */
export function isStunned(round: Round, now: number): boolean {
  return now < round.stunUntil;
}

/** 지금 손 모양이 긋는 법을 보여 줄 때인가(한참 나아가지 못했다) */
export function needsHelp(round: Round, now: number): boolean {
  return round.phase === "draw" && !round.isHeld && now - round.progressAt > HELP_MS;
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
    round.finger = spot;
    touch(round, spot, now, events);
    sever(round, now, events);
  }
  return events;
}

/** 손을 뗀다: 긋던 선만 사라진다 */
export function lift(round: Round): RoundEvent[] {
  if (!round.isHeld || round.phase !== "draw") return [];
  round.isHeld = false;
  round.finger = null;
  round.isCoasting = false;
  return [{ type: "drop" }];
}

/** 시간이 흐른다: 지나가는 것이 선을 끊고, 고양이가 별을 치고, 다 그린 별자리 다음에 새 별자리가 뜬다 */
export function tick(round: Round, now: number): RoundEvent[] {
  if (round.phase === "named") {
    const wait = round.isClean ? NEXT_CLEAN_MS : NEXT_MS;
    if (now - round.namedAt < wait) return [];
    nextSky(round, now);
    return [{ type: "next" }];
  }
  if (round.phase !== "draw") return [];
  const events = swat(round, now);
  sever(round, now, events);
  return events;
}

/** 화면이 바뀌어 긋는 자리의 크기가 달라졌다 — 다음 별자리부터 그 크기로 뜬다 */
export function resizeArena(round: Round, arena: Arena) {
  round.arena = arena;
}

/* ─── 내부 ─────────────────────────── */

// 손가락이 지나간 한 점에서 일어나는 일: 이을 별 → 엉뚱한 별
function touch(round: Round, spot: Point, now: number, events: RoundEvent[]) {
  const { sky } = round,
    target = targetStar(round);
  if (target === null) return;
  const targetAt = starAt(sky, target, now);
  if (gap(spot, targetAt) <= HIT) {
    reach(round, now, false, events);
    return;
  }
  const lit = litStars(round);
  for (let i = 0; i < sky.stars.length; i += 1) {
    if (lit[i] || i === target) continue;
    const wrongAt = starAt(sky, i, now);
    if (gap(spot, wrongAt) > WRONG_HIT) continue;
    if (sky.stage.isFree) nudge(round, i, now, events);
    else slip(round, spot, now, events, i);
    return;
  }
}

// 다음 별에 닿았다
function reach(round: Round, now: number, isFree: boolean, events: RoundEvent[]) {
  const { sky } = round,
    node = round.reached,
    isBright = node > 0 && !isFree && now - round.brightAt <= BRIGHT_MS;
  round.reached += 1;
  round.isCoasting = isFree;
  round.brightAt = now;
  round.progressAt = now;
  if (isBright) {
    const filled = round.gauge + 1;
    round.gauge = Math.min(GAUGE_FULL, filled);
    round.sparks += 1;
  }
  events.push({ type: "link", node, star: sky.path[node], isFree, isBright, gauge: round.gauge });
  if (round.reached < sky.path.length) {
    // 게이지가 다 차면 유성이 다음 별을 거저 이어 준다(마지막 별은 손으로 닿는다)
    const left = sky.path.length - round.reached;
    if (round.gauge < GAUGE_FULL || left < 2) return;
    round.gauge = 0;
    events.push({ type: "dash" });
    round.sure.push(round.reached);
    reach(round, now, true, events);
    return;
  }
  round.done += 1;
  round.isHeld = false;
  round.finger = null;
  round.namedAt = now;
  if (round.isClean) round.cleans += 1;
  events.push({ type: "named", shape: sky.shape, isClean: round.isClean });
  const isCleared = round.goal !== null && round.done >= round.goal;
  round.phase = isCleared ? "cleared" : "named";
  if (isCleared) events.push({ type: "clear" });
}

function slip(round: Round, at: Point, now: number, events: RoundEvent[], star: number) {
  const worst = STUN_MS.length - 1,
    index = Math.min(round.slipsHere, worst);
  letGo(round);
  round.slipsHere += 1;
  round.slips += 1;
  round.stunUntil = now + STUN_MS[index];
  round.brightAt = round.stunUntil;
  round.progressAt = round.stunUntil;
  const isUndone = round.reached > 1;
  if (isUndone) round.reached -= 1;
  round.sure = round.sure.filter((node) => node < round.reached);
  events.push({ type: "slip", at, isUndone, star });
}

// 놓쳤다: 손이 풀리고 게이지가 빈다
function letGo(round: Round) {
  round.isHeld = false;
  round.finger = null;
  round.gauge = 0;
  round.isClean = false;
}

// 지나가는 것이 선에 닿았나: 이미 그은 선은 앞의 것부터, 그다음 긋고 있는 선. 못 잡는 동안에는 더 끊기지 않는다
function sever(round: Round, now: number, events: RoundEvent[]) {
  if (round.phase !== "draw" || round.reached === 0 || isStunned(round, now)) return;
  const { sky } = round,
    { path } = sky;
  for (const passer of sky.passers) {
    const at = passerAt(passer, now);
    if (!at) continue;
    let broken = -1;
    for (let i = 0; i < round.reached - 1 && broken < 0; i += 1) {
      const far = i + 1,
        a = starAt(sky, path[i], now),
        b = starAt(sky, path[far], now);
      if (!round.sure.includes(far) && gapToLine(at, a, b) < passer.r) broken = i;
    }
    const tip = path[round.reached - 1],
      tipAt = starAt(sky, tip, now),
      { finger } = round,
      isLoose = round.isHeld && !round.isCoasting && finger !== null,
      isPulling = isLoose && finger !== null && gap(tipAt, finger) > SAFE_REACH,
      isSnapped =
        broken < 0 && isPulling && finger !== null && gapToLine(at, tipAt, finger) < passer.r;
    if (broken < 0 && !isSnapped) continue;
    const kept = broken < 0 ? round.reached : broken + 1,
      lost = round.reached - kept,
      isFree = !round.hasSeenCut;
    round.reached = kept;
    round.sure = round.sure.filter((node) => node < kept);
    round.hasSeenCut = true;
    round.isHeld = false;
    round.finger = null;
    round.brightAt = now;
    round.progressAt = now;
    events.push({ type: "cut", by: passer.kind, at, lost, isFree });
    if (isFree) return;
    letGo(round);
    round.cutsHere += 1;
    round.cuts += 1;
    round.slips += 1;
    round.cutsBy[passer.kind] = (round.cutsBy[passer.kind] ?? 0) + 1;
    round.stunUntil = now + CUT_STUN_MS;
    round.brightAt = round.stunUntil;
    round.progressAt = round.stunUntil;
    const mercy = Math.min(round.cutsHere, MERCY_MOST) * MERCY_MS;
    restLonger(sky, now, mercy);
    return;
  }
}

// 새 별자리가 떴다: 고양이가 있는 단이면 조금 뒤에 아직 먼 별 하나를 친다(한 번만 지나는 별로 고른다)
function openSky(round: Round, now: number) {
  const { stage, path } = round.sky;
  round.swatAt = null;
  if (!stage.hasCat) return;
  for (let node = 2; node < path.length; node += 1) {
    const star = path[node],
      isOnce = path.indexOf(star) === node && path.lastIndexOf(star) === node;
    if (!isOnce) continue;
    round.swatAt = now + SWAT_AFTER;
    round.swatNode = node;
    return;
  }
}

// 고양이가 별을 친다(그 별을 아직 안 이었을 때만)
function swat(round: Round, now: number): RoundEvent[] {
  if (round.swatAt === null || now < round.swatAt) return [];
  round.swatAt = null;
  const { sky } = round,
    node = round.swatNode;
  if (node < round.reached || !swatStar(sky, node, now, round.rng)) return [];
  return [{ type: "swat", star: sky.path[node] }];
}

function nudge(round: Round, star: number, now: number, events: RoundEvent[]) {
  if (now - round.nudgedAt < NUDGE_EVERY) return;
  round.nudgedAt = now;
  events.push({ type: "nudge", star });
}

function nextSky(round: Round, now: number) {
  const shape = round.queue.shift() ?? anyShape(round.rng),
    stage = stageAt(round.done);
  round.sky = buildSky(shape, stage, round.arena, round.rng, now);
  round.reached = 0;
  round.sure = [];
  round.isHeld = false;
  round.finger = null;
  round.slipsHere = 0;
  round.cutsHere = 0;
  round.isClean = true;
  round.phase = "draw";
  round.progressAt = now;
  round.brightAt = now;
  openSky(round, now);
}
