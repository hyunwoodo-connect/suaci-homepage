import { FIRST_SPOT, SPOTS } from "./spots";

// 한 판의 판정: 알람이 박자에 맞춰 솟고, 울리는 만큼 잠이 깎이고, 누르면 꺼진다. 보이기(그리기·소리)는 모른다 —
// 무슨 일이 일어났는지는 일(RoundEvent)로 돌려준다

/** 솟는 것: 탁상 알람(한 번) · 휴대폰(껐는데 다시 울린다) · 도망가는 알람 · 고양이(누르면 안 된다) */
export type ThingKind = "clock" | "phone" | "runner" | "cat";

/** 자리에 솟은 것 하나 */
export interface Thing {
  readonly id: number;
  readonly kind: ThingKind;
  spot: number;
  /** 도망가는 알람이 뛰어 떠나온 자리와, 뛴 정도(0..1 — 1 이면 앉아 있다) */
  hopFrom: number;
  hop: number;
  /** 솟는 중 · 울리는 중(고양이는 앉아 있는 중) · 한 번 껐다(휴대폰) */
  state: "rise" | "ring" | "snooze";
  /** 이 상태로 지난 시간(초) */
  time: number;
  /** 남은 누름 */
  taps: number;
}

/** 일어난 일 */
export type RoundEvent =
  | { type: "rise" | "hop" | "again" | "leave"; thing: Thing }
  | { type: "off"; thing: Thing; combo: number }
  | { type: "snooze"; thing: Thing }
  | { type: "wait"; thing: Thing }
  | { type: "cat"; thing: Thing }
  | { type: "empty" }
  | { type: "flop"; lost: number }
  | { type: "wake" }
  | { type: "clear" };

/** 한 판의 지금 */
export interface Round {
  /** 끌 알람의 수. null 이면 끝없이 */
  goal: number | null;
  mode: "wait" | "play" | "flop" | "clear";
  /** 이 상태로 지난 시간(초) */
  time: number;
  /** 끈 알람 */
  count: number;
  /** 남은 잠(0..1) */
  sleep: number;
  combo: number;
  /** 손이 얼마나 늦나(0 = 솟자마자 끈다, 1 = 한참 뒤에) — 늦을수록 다음 알람도 늦게 온다 */
  pace: number;
  things: Thing[];
  /** 다음 알람까지(초)와 다음 고양이까지(초) */
  nextIn: number;
  catIn: number;
  nextId: number;
  /** 판이 열린 뒤 흐른 시간(초) — 벌떡 일어나도 처음으로 돌아가지 않는다 */
  clock: number;
  /** 곧 솟을 것들: 솟기 조금 전부터 그 자리가 들썩인다 */
  coming: Coming[];
  /** 들썩이는 시간(초) — 한꺼번에 여럿이 솟을수록 길다 */
  tell: number;
  /** 자리마다 마지막으로 비운 때(clock) — 방금 끈 자리에서 바로 또 솟지 않는다 */
  emptied: number[];
  /** 이번 판에 나올 종류의 차례(판마다 섞지만 수는 같다 — 운이 기록을 가르지 않게) */
  bag: ThingKind[];
}

/** 곧 솟을 것 하나 */
export interface Coming {
  spot: number;
  kind: ThingKind;
}

/** 0 이상 1 미만의 무작위 수 */
export type Rand = () => number;

/** 솟는 데 걸리는 시간(초). 다 나오기 전에도 누를 수 있다 */
export const RISE_SECONDS = 0.3;
/** 벌떡 일어났다 도로 눕는 시간(초) */
export const FLOP_SECONDS = 2.5;
/** 도망가는 알람이 앉아 있는 시간과 한 번 뛰는 시간(초) */
const PERCH_SECONDS = 0.72,
  HOP_SECONDS = 0.36;
/** 도망가는 알람이 한 번 앉았다 뛰기까지(초) — 뛰기 직전에 움츠리는 모습을 맞춘다 */
export const HOP_LAP = PERCH_SECONDS + HOP_SECONDS;
/** 휴대폰이 다시 울리기까지(초) */
export const SNOOZE_SECONDS = 1.5;
/** 고양이가 앉았다 가는 시간(초) */
const CAT_SECONDS = 1.9;

/** 조용해진 뒤 다음 알람이 들썩이기까지(초): 처음 몇 개는 금방, 그 뒤는 한 박자 쉬고 */
const EARLY_WAIT = 0.45,
  WAIT = 0.87;
/** 처음 몇 개 — 손이 배우는 동안 */
const EARLY_STAGES = 5;
/** 들썩이는 시간(초): 하나일 때와, 같이 솟는 것 하나마다 더 */
const TELL_SECONDS = 0.5,
  TELL_MORE = 0.3;
/**
 * 다음 알람의 시계는 조용할 때만 제 빠르기로 간다 — 울리는 동안은 이만큼만.
 * 그래서 빨리 끄는 손일수록 다음이 빨리 오고(기록이 손을 따라간다), 내버려 두면 그래도 쌓인다
 */
const FIRST_BUSY = 0.12,
  LAST_BUSY = 0.4;
/** 늦게 끄면 쉬는 박자가 이만큼까지 더 길다. 솟고 PROMPT 초 안에 끄면 가장 빠르고 LATE 초면 가장 느리다 */
const SLACK = 0.5,
  PROMPT_SECONDS = 0.25,
  LATE_SECONDS = 1;
/** 울리기 시작하고 이 시간(초) 안에 끄면 연달아 끈 것이다 */
const QUICK_SECONDS = 1.05;
/** 방금 비운 자리는 이 시간(초) 동안 비워 둔다 */
const SPOT_REST = 1.2;
/** 한꺼번에 울릴 수 있는 알람 */
const MAX_ALARMS = 4;

/** 알람 하나가 1초에 깎는 잠의 처음과 끝, 다 울릴 때까지 걸리는 시간(초) */
const FIRST_DRAIN = 0.07,
  LAST_DRAIN = 0.11,
  LOUD_SECONDS = 1.6;
/** 조용할 때 1초에 돌아오는 잠과, 하나 끌 때 돌아오는 잠 */
const REST_RATE = 0.045,
  OFF_REST = 0.03;
/** 빈 곳을 누르거나 고양이를 누르면 깨는 잠 */
const EMPTY_COST = 0.085,
  CAT_COST = 0.3;
/** 벌떡 일어나면 되돌리는 알람과, 도로 누웠을 때의 잠 */
const FLOP_LOSS = 3,
  FLOP_SLEEP = 1;

/** 판의 처음: 알람 하나가 벌써 울리며 첫 손길을 기다린다 */
export function startRound(goal: number | null): Round {
  const round: Round = {
    goal,
    mode: "wait",
    time: 0,
    count: 0,
    sleep: 1,
    combo: 0,
    pace: 0,
    things: [],
    nextIn: EARLY_WAIT + TELL_SECONDS,
    catIn: 5,
    nextId: 1,
    clock: 0,
    coming: [],
    tell: TELL_SECONDS,
    emptied: SPOTS.map(() => -SPOT_REST),
    bag: [],
  };
  if (goal === null) {
    round.mode = "play";
    return round;
  }
  addThing(round, "clock", FIRST_SPOT);
  return round;
}

/** 한 걸음(dt 초): 상태를 고치고 그사이 일어난 일을 돌려준다 */
export function stepRound(round: Round, dt: number, rand: Rand): RoundEvent[] {
  const events: RoundEvent[] = [];
  round.time += dt;
  round.clock += dt;
  if (round.mode === "clear") return events;
  if (round.mode === "flop") {
    if (round.time < FLOP_SECONDS) return events;
    go(round, "play");
    events.push({ type: "wake" });
    return events;
  }
  for (const thing of [...round.things]) stepThing(round, thing, { dt, rand, events });
  if (round.mode === "wait") return events;
  spawnAlarms(round, dt, rand, events);
  spawnCat(round, dt, rand, events);
  drain(round, dt);
  if (round.sleep <= 0) flop(round, events);
  return events;
}

/** 첫 손길: 시계가 돌기 시작한다 */
export function beginRound(round: Round) {
  if (round.mode !== "wait") return;
  go(round, "play");
  // 기다리던 첫 알람은 이제 막 울린 것으로 친다 — 천천히 시작한 손을 늦었다고 하지 않는다
  for (const thing of round.things) thing.time = 0;
}

/** 솟은 것을 눌렀다 */
export function pressThing(round: Round, id: number): RoundEvent[] {
  const thing = round.things.find((each) => each.id === id);
  if (round.mode !== "play" || !thing) return [];
  // 한 번 끈 휴대폰을 또 눌렀다: 벌은 없다. 아직 안 울린다고만 알려 준다
  if (thing.state === "snooze") return [{ type: "wait", thing }];
  if (thing.kind === "cat") {
    remove(round, thing);
    round.combo = 0;
    round.pace = 1;
    const events: RoundEvent[] = [{ type: "cat", thing }];
    wakeBy(round, CAT_COST, events);
    return events;
  }
  const isQuick = thing.state === "rise" || thing.time < QUICK_SECONDS;
  round.combo = isQuick ? round.combo + 1 : 0;
  round.pace = (round.pace + latenessOf(thing)) / 2;
  thing.taps -= 1;
  if (thing.taps > 0) {
    thing.state = "snooze";
    thing.time = 0;
    return [{ type: "snooze", thing }];
  }
  remove(round, thing);
  round.count += 1;
  const rested = round.sleep + OFF_REST;
  round.sleep = Math.min(1, rested);
  const events: RoundEvent[] = [{ type: "off", thing, combo: round.combo }];
  if (round.goal !== null && round.count >= round.goal) {
    go(round, "clear");
    round.things = [];
    round.coming = [];
    events.push({ type: "clear" });
  }
  return events;
}

/** 아무것도 없는 곳을 눌렀다: 제 손으로 잠을 깬다 */
export function pressEmpty(round: Round): RoundEvent[] {
  if (round.mode !== "play") return [];
  round.combo = 0;
  round.pace = 1;
  const events: RoundEvent[] = [{ type: "empty" }];
  wakeBy(round, EMPTY_COST, events);
  return events;
}

/** 곧 솟을 것들이 얼마나 가까이 왔나(0 = 막 들썩이기 시작, 1 = 솟는다) */
export function tellShare(round: Round): number {
  const share = 1 - round.nextIn / round.tell,
    capped = Math.min(1, share);
  return Math.max(0, capped);
}

/** 지금 얼마나 시끄러운가(0 = 조용) — 울리는 알람마다 천천히 커진다 */
export function loudness(round: Round): number {
  return round.things.reduce((sum, thing) => sum + loudOf(thing), 0);
}

/* ─── 내부 ─────────────────────────── */

interface Step {
  dt: number;
  rand: Rand;
  events: RoundEvent[];
}

function go(round: Round, mode: Round["mode"]) {
  round.mode = mode;
  round.time = 0;
}

function loudOf(thing: Thing): number {
  if (thing.kind === "cat" || thing.state !== "ring") return 0;
  const grown = thing.time / LOUD_SECONDS;
  return 0.25 + 0.75 * Math.min(1, grown);
}

// 몇 번째 알람까지 왔나 — 울리는 것까지 센다. 끝없이 놀 때는 끝 무렵의 어려움이 이어진다
function stageOf(round: Round): number {
  const alarms = round.things.filter((thing) => thing.kind !== "cat").length;
  return round.count + alarms;
}

function hardness(round: Round): number {
  const share = stageOf(round) / 30;
  return Math.min(1, share);
}

function stepThing(round: Round, thing: Thing, { dt, rand, events }: Step) {
  thing.time += dt;
  if (thing.state === "rise" && thing.time >= RISE_SECONDS) setState(thing, "ring");
  if (thing.state === "snooze" && thing.time >= SNOOZE_SECONDS) {
    setState(thing, "ring");
    events.push({ type: "again", thing });
  }
  if (thing.kind === "cat" && thing.time >= CAT_SECONDS) {
    remove(round, thing);
    events.push({ type: "leave", thing });
  }
  if (thing.kind === "runner" && thing.state === "ring") run(round, thing, { dt, rand, events });
}

function setState(thing: Thing, state: Thing["state"]) {
  thing.state = state;
  thing.time = 0;
}

// 도망가는 알람: 잠깐 앉았다가 이불 위의 다른 빈자리로 뛴다
function run(round: Round, thing: Thing, { dt, rand, events }: Step) {
  if (thing.hop < 1) {
    const ahead = thing.hop + dt / HOP_SECONDS;
    thing.hop = Math.min(1, ahead);
    return;
  }
  const before = thing.time - dt;
  const lapsBefore = before / HOP_LAP,
    laps = thing.time / HOP_LAP;
  const isTurn = Math.floor(lapsBefore) !== Math.floor(laps);
  if (!isTurn) return;
  const next = freeSpot(round, rand, (kind) => kind === "blanket");
  if (next === null) return;
  thing.hopFrom = thing.spot;
  thing.spot = next;
  thing.hop = 0;
  events.push({ type: "hop", thing });
}

function spawnAlarms(round: Round, dt: number, rand: Rand, events: RoundEvent[]) {
  const alarms = round.things.filter((thing) => thing.kind !== "cat"),
    left = round.goal === null ? Infinity : round.goal - round.count - alarms.length;
  if (left <= 0) return;
  const isRinging = alarms.some((thing) => thing.state !== "snooze");
  const busy = FIRST_BUSY + (LAST_BUSY - FIRST_BUSY) * hardness(round);
  round.nextIn -= isRinging ? dt * busy : dt;
  const stage = stageOf(round),
    group = groupOf(stage),
    wanted = Math.min(left, group);
  if (alarms.length + wanted > MAX_ALARMS) return;
  if (round.nextIn <= round.tell && round.coming.length === 0) foretell(round, wanted, rand);
  if (round.nextIn > 0) return;
  for (const { spot, kind } of round.coming) {
    const thing = addThing(round, kind, spot);
    events.push({ type: "rise", thing });
  }
  round.coming = [];
  const wait = waitOf(round);
  schedule(round, wait);
}

// 솟을 자리와 종류를 미리 정한다 — 그 자리가 들썩이는 동안 손이 먼저 가 있을 수 있다
function foretell(round: Round, wanted: number, rand: Rand) {
  const stage = stageOf(round);
  for (let i = 0; i < wanted; i += 1) {
    const order = stage + i,
      kind = kindOf(round, order, rand),
      isBlanketOnly = kind === "runner";
    const spot = freeSpot(round, rand, (place) => !isBlanketOnly || place === "blanket");
    if (spot !== null) round.coming.push({ spot, kind });
  }
}

// 다음 것까지: 조용히 쉬는 박자(wait) 뒤에 들썩임이 온다
function schedule(round: Round, wait: number) {
  const stage = stageOf(round),
    group = groupOf(stage);
  round.tell = TELL_SECONDS + TELL_MORE * (group - 1);
  round.nextIn = wait + round.tell;
}

// 쉬는 박자: 솟자마자 끄는 손에게 가장 짧다. 가장 짧은 박자를 다 더해도 30초가 넘는다(테스트가 지킨다)
function waitOf(round: Round): number {
  if (stageOf(round) <= EARLY_STAGES) return EARLY_WAIT;
  return WAIT * (1 + SLACK * round.pace);
}

// 솟은 뒤(다시 울린 휴대폰은 다시 울린 뒤) 얼마나 늦게 눌렀나(0..1)
function latenessOf(thing: Thing): number {
  const isAgain = thing.kind === "phone" && thing.taps === 1,
    risen = isAgain ? 0 : RISE_SECONDS,
    age = thing.state === "rise" ? thing.time : risen + thing.time,
    late = (age - PROMPT_SECONDS) / (LATE_SECONDS - PROMPT_SECONDS),
    capped = Math.min(1, late);
  return Math.max(0, capped);
}

// 한꺼번에 솟는 수: 뒤로 갈수록 둘씩, 마지막은 셋이 같이
function groupOf(stage: number): number {
  if (stage === 27) return 3;
  return stage >= 15 && stage % 3 === 0 ? 2 : 1;
}

/** 새로 나오는 것은 늘 혼자 처음 보여 준다(휴대폰은 다섯 번째, 도망가는 알람은 열 번째) */
const OPENING: readonly ThingKind[] = [
  ...["clock", "clock", "clock", "clock", "phone"],
  ...["clock", "clock", "phone", "clock", "runner"],
] as ThingKind[];
/** 그 뒤 열여섯은 섞어서 — 휴대폰 여섯, 도망가는 알람 넷, 탁상 알람 여섯 */
const MIDDLE: readonly ThingKind[] = [
  ...["phone", "phone", "phone", "phone", "phone", "phone"],
  ...["runner", "runner", "runner", "runner"],
  ...["clock", "clock", "clock", "clock", "clock", "clock"],
] as ThingKind[];
/** 마지막 넷에는 휴대폰이 없다 — 다 끄고도 다시 울리기를 기다리는 일이 없게 */
const CLOSING: readonly ThingKind[] = ["clock", "clock", "runner", "clock"];

function kindOf(round: Round, stage: number, rand: Rand): ThingKind {
  if (round.bag.length === 0) round.bag = [...OPENING, ...shuffled(MIDDLE, rand), ...CLOSING];
  if (stage < round.bag.length) return round.bag[stage];
  // 끝없이 놀 때
  const dice = rand();
  if (dice > 0.78) return "runner";
  return dice > 0.52 ? "phone" : "clock";
}

function shuffled<T>(list: readonly T[], rand: Rand): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const dice = rand() * (i + 1),
      at = Math.floor(dice);
    [out[i], out[at]] = [out[at], out[i]];
  }
  return out;
}

function spawnCat(round: Round, dt: number, rand: Rand, events: RoundEvent[]) {
  if (stageOf(round) < 6) return;
  round.catIn -= dt;
  if (round.catIn > 0) return;
  const spot = freeSpot(round, rand, () => true);
  round.catIn = 4.4 - 1.4 * hardness(round) + rand() * 2;
  if (spot === null || round.things.some((thing) => thing.kind === "cat")) return;
  const thing = addThing(round, "cat", spot);
  events.push({ type: "rise", thing });
}

function drain(round: Round, dt: number) {
  const loud = loudness(round);
  if (loud === 0) {
    const rested = round.sleep + REST_RATE * dt;
    round.sleep = Math.min(1, rested);
    return;
  }
  const rate = FIRST_DRAIN + (LAST_DRAIN - FIRST_DRAIN) * hardness(round);
  round.sleep -= rate * loud * dt;
}

function wakeBy(round: Round, cost: number, events: RoundEvent[]) {
  round.sleep -= cost;
  if (round.sleep <= 0) flop(round, events);
}

// 벌떡 일어났다 도로 눕는다: 울리던 것은 모두 숨고 알람 몇 개를 되돌린다
function flop(round: Round, events: RoundEvent[]) {
  const lost = Math.min(FLOP_LOSS, round.count);
  round.count -= lost;
  round.sleep = FLOP_SLEEP;
  round.combo = 0;
  round.pace = 1;
  round.things = [];
  round.coming = [];
  schedule(round, 0.5);
  go(round, "flop");
  events.push({ type: "flop", lost });
}

function addThing(round: Round, kind: ThingKind, spot: number): Thing {
  const thing: Thing = {
    id: round.nextId,
    kind,
    spot,
    hopFrom: spot,
    hop: 1,
    state: "rise",
    time: 0,
    taps: kind === "phone" ? 2 : 1,
  };
  round.nextId += 1;
  round.things.push(thing);
  return thing;
}

function remove(round: Round, thing: Thing) {
  round.things = round.things.filter((each) => each !== thing);
  round.emptied[thing.spot] = round.clock;
}

type PlaceFilter = (kind: (typeof SPOTS)[number]["kind"]) => boolean;

// 빈자리 하나: 곧 솟을 자리와 방금 비운 자리는 뺀다(다 그런 자리뿐이면 방금 비운 자리라도 쓴다)
function freeSpot(round: Round, rand: Rand, canUse: PlaceFilter): number | null {
  const taken = new Set(round.things.map((thing) => thing.spot));
  for (const { spot } of round.coming) taken.add(spot);
  const free = SPOTS.map((_, i) => i).filter((i) => !taken.has(i) && canUse(SPOTS[i].kind));
  const rested = free.filter((i) => round.clock - round.emptied[i] >= SPOT_REST),
    open = rested.length > 0 ? rested : free;
  if (open.length === 0) return null;
  const dice = rand() * open.length,
    at = Math.floor(dice);
  return open[at];
}
