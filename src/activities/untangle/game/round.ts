import type { Point } from "./geometry";
import { markCrossed } from "./geometry";
import type { Knot } from "./knots";
import { KNOTS } from "./knots";
import { clamp, gapOf } from "./maths";
import {
  BEAD_GAP,
  BEAD_SPEED,
  CAT_SWATS,
  CAT_SWAT_AT,
  CAT_TELL_AT,
  DEAL_SECONDS,
  DROP_SECONDS,
  EDGE_PAD,
  HALF_H,
  HALF_W,
  HINT_AGAIN,
  HINT_FIRST,
  HINT_SNAP,
  HINT_SOON,
  MOVE_MIN,
  PICK_REACH,
  SLOW_BASE,
  SLOW_PER_MOVE,
  SNAP_SECONDS,
  WIND_INTRO,
  WIND_RATE,
  WIND_SLACK,
  WIND_TURNS,
} from "./rules";
import type { Rand } from "./shuffle";
import { fewestToRestore, layOut, seeded, settle, swat, tangle } from "./shuffle";

// 한 판의 판정. 그리기를 모른다: 손이 한 일(집기·끌기·놓기·돌리기)과 흐른 시간을 받아 구슬의 자리와 일어난 일(events)을 낸다.
// 흐름: 줄이 쏟아진다(deal) → 푼다(play) → 팽팽히 펴진다(snap) → … 일곱 줄 → 이어폰을 감는다(wind) → 끝(done)

/** 무엇을 하는 중 */
export type Phase = "deal" | "play" | "snap" | "wind" | "done";

/** 구슬 하나 */
export interface Bead extends Point {
  /** 가려는 자리(손가락이 가리키는 곳) */
  goalX: number;
  goalY: number;
  /** 집힌 자리 — 얼마나 옮겼는지 잰다 */
  fromX: number;
  fromY: number;
  isPinned: boolean;
  /** 손을 떠나 가려는 자리로 미끄러지는 중 */
  isGliding: boolean;
}

/** 옮기면 좋은 구슬과 놓을 자리 */
export interface Hint extends Point {
  bead: number;
}

/** 판에서 일어난 일 */
export type RoundEvent =
  | { type: "deal" }
  | { type: "ready" }
  | { type: "grab"; bead: number }
  | { type: "stuck"; bead: number }
  | { type: "miss" }
  | { type: "drop"; bead: number }
  | { type: "tidy"; left: number }
  | { type: "snag"; left: number }
  | { type: "solved"; isNeat: boolean; streak: number }
  | { type: "hint" }
  | { type: "tell" }
  | { type: "swat"; beads: number[] }
  | { type: "shoo" }
  | { type: "wind" }
  | { type: "click"; turns: number }
  | { type: "clear" };

/** 한 판 */
export interface Round {
  rand: Rand;
  /** 목표 없이 끝없이 푸는 판(감기 없이 줄이 이어진다) */
  isEndless: boolean;
  /** 몇 번째 줄(0부터) */
  stageAt: number;
  knot: Knot;
  /** 이번 줄의 풀린 모양 */
  homes: Point[];
  beads: Bead[];
  /** 줄마다: 다른 줄과 겹쳤나 */
  crossed: boolean[];
  /** 겹친 쌍의 수 · 이 줄에서 가장 적었던 수 */
  crossings: number;
  fewest: number;
  phase: Phase;
  phaseTime: number;
  /** 이 줄을 풀기 시작한 뒤 흐른 시간 */
  stageTime: number;
  time: number;
  /** 손에 든 구슬(-1 이면 없다) */
  held: number;
  /** 놓은 구슬이 내려앉기까지 남은 시간 */
  dropLeft: number;
  /** 옮긴 수: 판 전체 · 이 줄 · 이 줄을 군더더기 없이 푸는 수 */
  moves: number;
  stageMoves: number;
  par: number;
  /** 군더더기 없이 이어서 푼 줄 수 */
  streak: number;
  /** 나아지지 않고 흐른 시간 · 반짝임이 켜지는 때 */
  stall: number;
  hintAt: number;
  hint: Hint | null;
  /** 이 줄에서 반짝임을 봤나 · 반짝임을 본 줄 수 */
  isHelped: boolean;
  helped: number;
  /** 고양이: 없다 · 아직 · 발을 내밀었다 · 다녀갔다 */
  cat: "none" | "wait" | "tell" | "gone";
  /** 고양이가 친 구슬 수(판 전체) */
  swats: number;
  /** 감은 바퀴 · 손이 앞서 돌려 둔 바퀴 */
  wound: number;
  spinWant: number;
  /** 이번에 일어난 일들 — 읽은 쪽이 비운다 */
  events: RoundEvent[];
}

/** 새 판. isEndless 면 감기 없이 어려운 줄들이 끝없이 이어진다 */
export function startRound(seed: number, isEndless = false): Round {
  const round: Round = {
    rand: seeded(seed),
    isEndless,
    stageAt: 0,
    knot: KNOTS[0],
    homes: [],
    beads: [],
    crossed: [],
    crossings: 0,
    fewest: 0,
    phase: "deal",
    phaseTime: 0,
    stageTime: 0,
    time: 0,
    held: -1,
    dropLeft: 0,
    moves: 0,
    stageMoves: 0,
    par: 0,
    streak: 0,
    stall: 0,
    hintAt: HINT_FIRST,
    hint: null,
    isHelped: false,
    helped: 0,
    cat: "none",
    swats: 0,
    wound: 0,
    spinWant: 0,
    events: [],
  };
  deal(round, 0);
  return round;
}

/** 시계를 처음으로(첫 손길에 부른다 — 그 전에 흐른 시간은 치지 않는다) */
export function resetClock(round: Round) {
  round.time = 0;
  round.stageTime = 0;
  round.stall = 0;
}

/** (x, y) 에서 가장 가까운 구슬을 집는다. 집은 구슬의 번호, 못 집었으면 -1 */
export function grabAt(round: Round, x: number, y: number): number {
  if (round.phase !== "play" || round.held >= 0) return -1;
  let near = -1,
    reach = PICK_REACH;
  round.beads.forEach((bead, i) => {
    const gap = gapOf(bead.x, bead.y, x, y);
    if (gap >= reach) return;
    near = i;
    reach = gap;
  });
  if (near < 0) {
    round.events.push({ type: "miss" });
    return -1;
  }
  const bead = round.beads[near];
  if (bead.isPinned) {
    round.events.push({ type: "stuck", bead: near });
    return -1;
  }
  round.held = near;
  bead.isGliding = false;
  bead.fromX = bead.x;
  bead.fromY = bead.y;
  bead.goalX = bead.x;
  bead.goalY = bead.y;
  round.events.push({ type: "grab", bead: near });
  return near;
}

/** 손에 든 구슬을 (x, y) 로 끈다(판 밖으로는 못 나간다) */
export function dragTo(round: Round, x: number, y: number) {
  if (round.held < 0) return;
  const bead = round.beads[round.held],
    wide = HALF_W - EDGE_PAD,
    deep = HALF_H - EDGE_PAD;
  bead.goalX = clamp(x, -wide, wide);
  bead.goalY = clamp(y, -deep, deep);
}

/** 손에 든 구슬을 놓는다 — 가려던 자리까지 미끄러져 가서 내려앉는다 */
export function release(round: Round) {
  if (round.held < 0) return;
  const bead = round.beads[round.held],
    { hint } = round;
  const isOnHint =
    hint !== null &&
    hint.bead === round.held &&
    gapOf(bead.goalX, bead.goalY, hint.x, hint.y) < HINT_SNAP;
  if (hint && isOnHint) {
    bead.goalX = hint.x;
    bead.goalY = hint.y;
  }
  const moved = gapOf(bead.goalX, bead.goalY, bead.fromX, bead.fromY);
  if (moved >= MOVE_MIN) {
    round.moves += 1;
    round.stageMoves += 1;
    // 반짝임을 보고 옮겼으면 다음 반짝임은 금방 온다
    if (hint) {
      round.hint = null;
      round.stall = 0;
      round.hintAt = HINT_AGAIN;
    }
  }
  bead.isGliding = true;
  round.held = -1;
}

/** 시작 전의 손짓이 가리킬 구슬과 자리를 반짝인다(막혀서 본 것으로 치지 않는다) */
export function pointOut(round: Round) {
  showHint(round);
  round.isHelped = false;
  round.events.length = 0;
}

/** 이어폰을 감는 손짓: turns 바퀴만큼 돌렸다 */
export function spin(round: Round, turns: number) {
  if (round.phase !== "wind" || round.phaseTime < WIND_INTRO) return;
  const want = round.spinWant + Math.abs(turns);
  round.spinWant = Math.min(WIND_SLACK, want);
}

/** dt 초가 흐른다 */
export function stepRound(round: Round, dt: number) {
  round.time += dt;
  round.phaseTime += dt;
  if (round.phase === "deal" && round.phaseTime >= DEAL_SECONDS) {
    go(round, "play");
    round.stageTime = 0;
    round.events.push({ type: "ready" });
  } else if (round.phase === "play") play(round, dt);
  else if (round.phase === "snap" && round.phaseTime >= SNAP_SECONDS) advance(round);
  else if (round.phase === "wind") wind(round, dt);
}

/* ─── 내부 ─────────────────────────── */

function go(round: Round, phase: Phase) {
  round.phase = phase;
  round.phaseTime = 0;
}

// 몇 번째 줄인가. 끝없는 판은 구슬 여섯부터의 줄들이 돌아가며 나온다
function knotAt(at: number, isEndless: boolean): Knot {
  const loop = KNOTS.length - 2,
    turn = 2 + (at % loop);
  return isEndless ? KNOTS[turn] : KNOTS[at];
}

// 새 줄을 섞어 탁자에 쏟는다
function deal(round: Round, at: number) {
  const knot = knotAt(at, round.isEndless),
    homes = layOut(knot, round.rand),
    spots = tangle(knot, homes, round.rand);
  round.stageAt = at;
  round.knot = knot;
  round.homes = homes;
  round.beads = spots.map(({ x, y }, i) => ({
    x,
    y,
    goalX: x,
    goalY: y,
    fromX: x,
    fromY: y,
    isPinned: knot.pins.includes(i),
    isGliding: false,
  }));
  round.crossed = [];
  round.crossings = markCrossed(round.beads, knot.cords, round.crossed);
  round.fewest = round.crossings;
  round.held = -1;
  round.dropLeft = 0;
  round.stageMoves = 0;
  round.par = knot.moves;
  round.stall = 0;
  // 앞의 줄에서도 막혔던 사람에게는 반짝임이 일찍 온다
  round.hintAt = round.isHelped ? HINT_SOON : HINT_FIRST;
  round.hint = null;
  round.isHelped = false;
  round.cat = knot.hasCat ? "wait" : "none";
  go(round, "deal");
  round.stageTime = 0;
  round.events.push({ type: "deal" });
}

function play(round: Round, dt: number) {
  round.stageTime += dt;
  moveBeads(round, dt);
  prowl(round);
  const isBusy = round.held >= 0 || round.beads.some((bead) => bead.isGliding);
  if (!isBusy) round.dropLeft -= dt;
  if (round.crossings === 0) {
    if (!isBusy && round.dropLeft <= 0) solve(round);
    return;
  }
  round.stall += dt;
  // 한 줄에 오래 머문 사람에게는 반짝임이 이어서 온다
  const slowAt = SLOW_BASE + SLOW_PER_MOVE * round.par;
  if (round.stageTime >= slowAt) round.hintAt = HINT_AGAIN;
  if (!round.hint && round.stall >= round.hintAt) showHint(round);
}

// 손에 든 구슬과 놓여서 미끄러지는 구슬이 가려는 자리로 간다 — 빠르기에 끝이 있다
function moveBeads(round: Round, dt: number) {
  const step = BEAD_SPEED * dt;
  let hasMoved = false;
  round.beads.forEach((bead, i) => {
    if (i !== round.held && !bead.isGliding) return;
    const dx = bead.goalX - bead.x,
      dy = bead.goalY - bead.y,
      gap = Math.hypot(dx, dy);
    if (gap > 0) hasMoved = true;
    const share = gap > step ? step / gap : 1;
    bead.x += dx * share;
    bead.y += dy * share;
    if (!bead.isGliding || gap > step) return;
    bead.isGliding = false;
    settle(round.beads, i);
    round.dropLeft = DROP_SECONDS;
    round.events.push({ type: "drop", bead: i });
  });
  if (hasMoved) recount(round);
}

// 겹친 줄을 다시 세고, 늘었는지 줄었는지 알린다
function recount(round: Round) {
  const before = round.crossings,
    left = markCrossed(round.beads, round.knot.cords, round.crossed);
  round.crossings = left;
  if (left < before) round.events.push({ type: "tidy", left });
  if (left > before) round.events.push({ type: "snag", left });
  if (left >= round.fewest) return;
  round.fewest = left;
  round.stall = 0;
}

function solve(round: Round) {
  const isNeat = round.stageMoves <= round.par;
  round.streak = isNeat ? round.streak + 1 : 0;
  if (round.isHelped) round.helped += 1;
  if (round.cat === "tell") round.events.push({ type: "shoo" });
  round.cat = round.cat === "none" ? "none" : "gone";
  round.hint = null;
  round.events.push({ type: "solved", isNeat, streak: round.streak });
  go(round, "snap");
}

// 옮기면 좋은 구슬 하나와 그 제자리를 반짝인다. 제자리가 비어 있는 구슬부터
function showHint(round: Round) {
  const { beads, homes } = round;
  const due = fewestToRestore(round.knot, homes, beads);
  if (due.length === 0) return;
  const isOpen = (bead: number) =>
    beads.every(
      (other, i) => i === bead || gapOf(other.x, other.y, homes[bead].x, homes[bead].y) >= BEAD_GAP,
    );
  const bead = due.find(isOpen) ?? due[0];
  round.hint = { bead, x: homes[bead].x, y: homes[bead].y };
  round.isHelped = true;
  round.events.push({ type: "hint" });
}

// 고양이: 발을 내밀어 예고하고, 그때까지 못 풀었으면 구슬을 친다
function prowl(round: Round) {
  if (round.cat === "wait" && round.stageTime >= CAT_TELL_AT) {
    round.cat = "tell";
    round.events.push({ type: "tell" });
  }
  if (round.cat !== "tell" || round.stageTime < CAT_SWAT_AT) return;
  round.cat = "gone";
  // 막혀서 반짝임을 본 사람에게는 고양이도 살살 친다
  const most = round.isHelped ? 1 : CAT_SWATS;
  const struck = swat(round.knot, round.beads, round.held, most, round.rand);
  for (const i of struck) {
    const bead = round.beads[i];
    bead.isGliding = false;
    bead.goalX = bead.x;
    bead.goalY = bead.y;
  }
  round.swats += struck.length;
  round.par += struck.length;
  round.crossings = markCrossed(round.beads, round.knot.cords, round.crossed);
  round.fewest = round.crossings;
  round.stall = 0;
  round.hint = null;
  round.events.push({ type: "swat", beads: struck });
}

// 펴진 줄을 치우고 다음으로: 다음 줄을 쏟거나, 일곱 줄을 다 풀었으면 이어폰을 감는다
function advance(round: Round) {
  const next = round.stageAt + 1;
  if (round.isEndless || next < KNOTS.length) {
    deal(round, next);
    return;
  }
  go(round, "wind");
  round.events.push({ type: "wind" });
}

function wind(round: Round, dt: number) {
  if (round.phaseTime < WIND_INTRO) return;
  const most = WIND_RATE * dt,
    take = Math.min(round.spinWant, most),
    before = round.wound;
  round.spinWant -= take;
  const total = before + take;
  round.wound = Math.min(WIND_TURNS, total);
  // 반 바퀴마다 딸깍
  const halves = round.wound * 2,
    halvesBefore = before * 2,
    clicks = Math.floor(halves),
    clicksBefore = Math.floor(halvesBefore);
  if (clicks > clicksBefore) round.events.push({ type: "click", turns: round.wound });
  if (round.wound < WIND_TURNS) return;
  go(round, "done");
  round.events.push({ type: "clear" });
}
