import type { Cat } from "./cat";
import { callCat, isOnCat, startle, stepCat } from "./cat";
import { drain } from "./maths";
import type { Bubble, Sheet, Spot, SheetOrder } from "./sheets";
import { PLAIN_ORDER, apart, bubbleAt, laySheet } from "./sheets";

// 한 판의 판정(그림 없음): 손가락이 지나간 방울은 바로 눌리고, 눌린 차례대로 POP_GAP 마다 하나씩 터진다.
// 그래서 아무리 빨리 문질러도 뽁 소리는 줄줄이 이어질 뿐 한꺼번에 나지 않는다 — 삼백 개에 드는 시간의 바닥이 여기서 나온다.
// 판을 다 터뜨리면 다음 판으로 넘어가고, 목표를 채우면 남은 방울이 덤으로 다 터진다

/** 터지는 사이(초) — 어떤 두 '뽁'도 이보다 가깝지 않다 */
export const POP_GAP = 0.07;
/** 판을 넘기는 시간(초)과, 그 가운데 새 판이 깔리는 때(남은 초) */
export const TURN = 1.2;
const TURN_SWAP = 0.62;
/** 큰 방울을 누르고 있어야 하는 시간(초) */
export const HOLD = 0.5;
/** 테이프가 끝까지 뜯기는 가장 짧은 시간(초)과, 이만큼 당겼으면 놓아도 마저 뜯기는 몫 */
const PEEL = 0.28,
  PEEL_KEEP = 0.6;
/** 테이프 끝을 잡을 수 있는 거리·큰 방울을 누른 것으로 치는 거리(칸) */
const TAB_REACH = 0.75,
  SHOO = 0.7,
  TAPE_WEAR = 8,
  WEAR_REST = 0.5,
  PUFF_LESS = 4,
  CAT_QUITS = 3,
  HOLD_LEAK = 0.04,
  RUB_GAIN = 0.1;
/** 이 안에 이어서 터지면 연속이다(초) */
const CHAIN_KEEP = 0.45;
/** 고양이를 건드리면 도로 부푸는 방울의 수 */
const PUFF_BACK = 12;
/** 깬 뒤 남은 방울이 덤으로 터지는 사이(초) */
const BONUS_GAP = 0.04;
/** 손가락이 지나간 길을 이 간격(칸)으로 잘라 본다 — 빨리 그어도 건너뛰는 방울이 없게 */
const SAMPLE = 0.2;

/** 판에서 일어난 일 */
export type RoundEvent =
  | { type: "start" }
  | { type: "press"; id: number; isByCat: boolean }
  | { type: "squeeze"; id: number }
  | { type: "release"; id: number }
  | { type: "spring"; ids: number[] }
  | { type: "pop"; id: number; chain: number; isBig: boolean; isBonus: boolean }
  | { type: "stuck"; tape: number }
  | { type: "grab"; tape: number }
  | { type: "restick"; tape: number }
  | { type: "ripped"; tape: number }
  | { type: "scold"; lost: number[] }
  | { type: "prowl" }
  | { type: "settle" }
  | { type: "done" }
  | { type: "sheet" }
  | { type: "clear" };

/** 한 판 */
export interface Round extends Sheet {
  /** 이번 판에 깔리는 판의 차례 */
  order: SheetOrder;
  /** 터뜨릴 수(계속 놀 때는 null) */
  goal: number | null;
  count: number;
  /** 몇 번째 판인가(0부터) */
  sheet: number;
  /** 고양이(없는 판이면 null) */
  prowler: Cat | null;
  /** 이 판에 남은 방울 */
  left: number;
  /** 눌려서 터질 차례를 기다리는 방울들 */
  queue: number[];
  /** 다음 방울이 터질 수 있을 때까지(초) */
  gap: number;
  /** 이어서 터진 수·마지막으로 터진 뒤 지난 시간·가장 길었던 연속 */
  chain: number;
  quiet: number;
  best: number;
  /** 고양이를 건드린 횟수 */
  scolds: number;
  /** play: 터뜨린다 · turn: 판을 넘긴다 · done: 깼다 */
  mode: "play" | "turn" | "done";
  turnFor: number;
  hasStarted: boolean;
  /** 닿아 있는 손가락의 자리(뗐으면 null) */
  finger: Spot | null;
  /** 손에 쥔 테이프·누르고 있는 큰 방울 */
  grab: number | null;
  hold: { id: number; time: number } | null;
  /** 고양이를 건드린 손가락 — 뗐다 다시 댈 때까지 먹지 않는다 */
  isShooed: boolean;
  /** 혼난 손이 다시 먹히기까지 남은 시간(초) — 손을 떼면 바로 풀린다 */
  shooFor: number;
  /** 바로 앞 표본에서 손가락이 밑에 있던 테이프(없으면 null) — 들어올 때만 문지른 것으로 센다 */
  lastTape: number | null;
  /** 이어 터뜨리기를 한 번도 안 끊고 넘긴 판의 수 */
  flows: number;
  /** 이 판에서 고양이를 건드린 횟수 — 거듭 건드릴수록 도로 부푸는 방울이 준다(끝없는 실랑이가 되지 않게) */
  sheetScolds: number;
  seed: number;
}

/** 새 판을 편다. goal: 터뜨릴 수, seed: 고양이의 변덕, order: 이번 판에 깔리는 판의 차례 */
export function startRound(goal: number | null, seed: number, order = PLAIN_ORDER): Round {
  const round: Round = {
    ...laySheet(0, order),
    order,
    goal,
    count: 0,
    sheet: 0,
    prowler: null,
    left: 0,
    queue: [],
    gap: 0,
    chain: 0,
    quiet: 0,
    best: 0,
    scolds: 0,
    mode: "play",
    turnFor: 0,
    hasStarted: false,
    finger: null,
    grab: null,
    hold: null,
    isShooed: false,
    shooFor: 0,
    lastTape: null,
    flows: 0,
    sheetScolds: 0,
    seed,
  };
  round.left = round.bubbles.length;
  return round;
}

/** 깬 뒤에 목표 없이 계속 논다 */
export function keepGoing(round: Round) {
  round.goal = null;
  round.finger = null;
  if (round.left > 0) round.mode = "play";
  else turnSheet(round);
}

/** 손가락이 그 자리에 닿았다(막 댔거나, 댄 채로 옮겼다) */
export function touch(round: Round, spot: Spot): RoundEvent[] {
  const events: RoundEvent[] = [];
  if (round.mode !== "play") return events;
  if (!round.hasStarted) {
    round.hasStarted = true;
    events.push({ type: "start" });
  }
  const from = round.finger ?? spot;
  round.finger = { u: spot.u, v: spot.v };
  if (round.isShooed) return events;
  const far = apart(spot, from),
    pieces = far / SAMPLE,
    steps = pieces > 1 ? Math.ceil(pieces) : 1;
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const at = { u: from.u + (spot.u - from.u) * t, v: from.v + (spot.v - from.v) * t };
    if (round.grab !== null) pull(round, at);
    else rub(round, at, events);
    if (round.isShooed) break;
  }
  return events;
}

/** 손가락을 뗐다 */
export function lift(round: Round): RoundEvent[] {
  const events: RoundEvent[] = [];
  round.finger = null;
  round.lastTape = null;
  round.isShooed = false;
  letGo(round, events);
  return events;
}

/** dt 초를 보낸다 */
export function step(round: Round, dt: number): RoundEvent[] {
  const events: RoundEvent[] = [];
  if (round.mode === "turn") {
    stepTurn(round, dt, events);
    return events;
  }
  round.quiet += dt;
  round.shooFor = drain(round.shooFor, 1, dt);
  if (round.shooFor === 0) round.isShooed = false;
  if (round.mode === "play") {
    peelTapes(round, dt, events);
    squeeze(round, dt, events);
    prowl(round, dt, events);
    rest(round, events);
  }
  burst(round, dt, events);
  return events;
}

/* ─── 내부 ─────────────────────────── */

// 가만히 대고 있는 손가락도 누르고 있는 것이다: 그 밑의 방울이 도로 부풀었거나 혼난 손이 풀렸으면 다시 눌린다.
// (자는 고양이 위에 그대로 있는 손은 또 혼내지 않는다 — 움직여서 건드릴 때만 혼난다)
function rest(round: Round, events: RoundEvent[]) {
  const { finger } = round;
  if (!finger || round.isShooed || round.grab !== null) return;
  if (isOnCat(round.prowler, finger)) return;
  // 테이프는 문질러야 닳는다 — 가만히 댄 손이 끝없이 삑삑거리지 않게
  const under = bubbleAt(round, finger);
  if (under && isTaped(round, under)) return;
  rub(round, finger, events);
}

// 0..1 의 고른 수(같은 seed 면 같은 판)
function rand(round: Round): number {
  round.seed = (round.seed * 1664525 + 1013904223) % 4294967296;
  return round.seed / 4294967296;
}

function isTaped(round: Round, bubble: Bubble): boolean {
  if (bubble.tape === null) return false;
  const tape = round.tapes[bubble.tape];
  return !tape.isOff && tape.peel < bubble.along;
}

// 손가락이 한 자리를 문지른다
function rub(round: Round, at: Spot, events: RoundEvent[]) {
  const { prowler } = round,
    cameFrom = round.lastTape;
  round.lastTape = null;
  if (isOnCat(prowler, at)) {
    // 막 누운 고양이는 한 번 봐준다(그 밑의 방울은 못 누른다)
    if (prowler && prowler.grace <= 0) scold(round, prowler, events);
    return;
  }
  const tab = round.tapes.findIndex(
    (tape) => !tape.isOff && Math.hypot(at.u - tape.tab.u, at.v - tape.tab.v) < TAB_REACH,
  );
  if (tab >= 0) {
    letGo(round, events);
    round.grab = tab;
    events.push({ type: "grab", tape: tab });
    return;
  }
  const bubble = bubbleAt(round, at);
  const isOnHeld = bubble !== null && round.hold?.id === bubble.id;
  if (!isOnHeld) letGo(round, events);
  if (!bubble || bubble.state !== "up" || isOnHeld) return;
  if (isTaped(round, bubble)) {
    const index = bubble.tape ?? 0,
      tape = round.tapes[index];
    // 끝을 못 찾고 문지르기만 해도, 여러 번 문지르면 들떠서 떨어진다(밑으로 들어올 때마다 한 번)
    round.lastTape = index;
    // 정신없이 휘갈겨도 빨리 닳지는 않는다 — 한 번 문지르면 잠깐은 더 세지 않는다
    if (cameFrom !== index && tape.rest === 0) {
      tape.wear += 1;
      tape.rest = WEAR_REST;
    }
    if (tape.wear >= TAPE_WEAR) tape.pull = 1;
    events.push({ type: "stuck", tape: index });
    return;
  }
  if (bubble.isBig) {
    // 지나가며 스치기만 해도 조금은 눌린다 — 문지르는 손도 서너 번이면 터뜨린다
    bubble.held += RUB_GAIN;
    round.hold = { id: bubble.id, time: bubble.held };
    events.push({ type: "squeeze", id: bubble.id });
    return;
  }
  press(round, bubble, false, events);
}

function press(round: Round, bubble: Bubble, isByCat: boolean, events: RoundEvent[]) {
  bubble.state = "down";
  // 꾹 눌러 터뜨린 큰 방울은 줄을 서지 않고 다음 차례에 터진다
  if (bubble.isBig) round.queue.unshift(bubble.id);
  else round.queue.push(bubble.id);
  events.push({ type: "press", id: bubble.id, isByCat });
}

// 쥐고 있던 것을 놓는다: 누르던 큰 방울은 도로 부풀고, 덜 뜯은 테이프는 도로 붙는다
function letGo(round: Round, events: RoundEvent[]) {
  if (round.hold) {
    events.push({ type: "release", id: round.hold.id });
    round.hold = null;
  }
  if (round.grab === null) return;
  const tape = round.tapes[round.grab],
    index = round.grab;
  round.grab = null;
  if (tape.isOff) return;
  if (tape.pull >= PEEL_KEEP) {
    tape.pull = 1;
    return;
  }
  tape.pull = 0;
  tape.peel = 0;
  events.push({ type: "restick", tape: index });
}

// 쥔 테이프를 손가락이 간 데까지 당긴다(되돌아가지는 않는다)
function pull(round: Round, at: Spot) {
  if (round.grab === null) return;
  const tape = round.tapes[round.grab];
  const du = tape.to.u - tape.tab.u,
    dv = tape.to.v - tape.tab.v,
    span = du * du + dv * dv;
  const along = ((at.u - tape.tab.u) * du + (at.v - tape.tab.v) * dv) / span;
  const reached = Math.min(1, along);
  tape.pull = Math.max(tape.pull, reached);
}

function peelTapes(round: Round, dt: number, events: RoundEvent[]) {
  round.tapes.forEach((tape, index) => {
    if (tape.isOff) return;
    tape.rest = drain(tape.rest, 1, dt);
    const next = tape.peel + dt / PEEL;
    tape.peel = Math.min(tape.pull, next);
    if (tape.peel < 1) return;
    tape.isOff = true;
    if (round.grab === index) round.grab = null;
    events.push({ type: "ripped", tape: index });
  });
}

// 큰 방울: 누르고 있는 것은 눌린 시간이 쌓이고, 손이 떠난 것은 천천히 도로 찬다
function squeeze(round: Round, dt: number, events: RoundEvent[]) {
  const { hold } = round,
    heldId = hold && round.finger !== null ? hold.id : -1;
  for (const bubble of round.bubbles) {
    if (!bubble.isBig || bubble.state !== "up") continue;
    if (bubble.id === heldId) bubble.held += dt;
    else bubble.held = drain(bubble.held, HOLD_LEAK, dt);
  }
  if (!hold || heldId < 0) return;
  const squeezed = round.bubbles[heldId];
  hold.time = squeezed.held;
  if (squeezed.held < HOLD) return;
  round.hold = null;
  squeezed.held = 0;
  press(round, squeezed, false, events);
}

function prowl(round: Round, dt: number, events: RoundEvent[]) {
  const { prowler } = round;
  if (!prowler) return;
  const finger = round.isShooed ? null : round.finger;
  const move = stepCat(prowler, round.bubbles, finger, () => rand(round), dt);
  if (move.hasLeft) events.push({ type: "prowl" });
  // 세 번이나 건드리면 고양이도 질려서 상자로 가 버린다 — 끝없는 실랑이가 되지 않게
  if (move.hasLeft && round.sheetScolds >= CAT_QUITS) {
    round.prowler = null;
    return;
  }
  if (move.hasSettled) events.push({ type: "settle" });
  if (!move.paw) return;
  const stepped = bubbleAt(round, move.paw);
  const canPop = stepped !== null && stepped.state === "up" && !stepped.isBig;
  if (canPop && !isTaped(round, stepped)) press(round, stepped, true, events);
}

// 고양이를 건드렸다: 누르던 것은 다 튀어 오르고, 고양이 곁의 터진 방울 몇 개가 도로 부푼다(같은 판에서 거듭 건드리면 넷씩 덜)
function scold(round: Round, cat: Cat, events: RoundEvent[]) {
  startle(cat);
  round.scolds += 1;
  round.isShooed = true;
  round.shooFor = SHOO;
  round.chain = 0;
  letGo(round, events);
  if (round.queue.length > 0) {
    for (const id of round.queue) round.bubbles[id].state = "up";
    events.push({ type: "spring", ids: round.queue });
    round.queue = [];
  }
  const flat = round.bubbles.filter((bubble) => bubble.state === "flat" && !bubble.isBig);
  flat.sort((a, b) => apart(a, cat) - apart(b, cat) || a.id - b.id);
  const puffs = PUFF_BACK - round.sheetScolds * PUFF_LESS,
    count = puffs > 0 ? puffs : 0,
    lost = flat.slice(0, count);
  round.sheetScolds += 1;
  for (const bubble of lost) bubble.state = "up";
  round.left += lost.length;
  round.count -= lost.length;
  events.push({ type: "scold", lost: lost.map((bubble) => bubble.id) });
}

// 눌린 방울을 차례대로 터뜨린다
function burst(round: Round, dt: number, events: RoundEvent[]) {
  if (round.queue.length === 0) {
    round.gap = drain(round.gap, 1, dt);
    return;
  }
  round.gap -= dt;
  while (round.gap <= 0 && round.queue.length > 0) {
    const id = round.queue.shift() ?? 0,
      bubble = round.bubbles[id],
      isBonus = round.mode === "done";
    bubble.state = "flat";
    round.left -= 1;
    round.chain = round.quiet <= CHAIN_KEEP ? round.chain + 1 : 1;
    round.quiet = 0;
    round.gap += isBonus ? BONUS_GAP : POP_GAP;
    events.push({ type: "pop", id, chain: round.chain, isBig: bubble.isBig, isBonus });
    if (isBonus) continue;
    round.count += 1;
    round.best = Math.max(round.best, round.chain);
    // 깬 그 자리에서 멈춘다 — 같은 프레임에 판 넘기기나 다른 일이 겹치지 않게
    if (round.goal !== null && round.count >= round.goal) return clear(round, bubble, events);
    if (round.left === 0) return finishSheet(round, events);
  }
}

// 깼다: 남은 방울이 마지막 방울에서 번져 가며 덤으로 터진다
function clear(round: Round, last: Bubble, events: RoundEvent[]) {
  round.mode = "done";
  round.finger = null;
  round.hold = null;
  round.grab = null;
  round.isShooed = false;
  round.prowler = null;
  // 남은 테이프도 떨어져 나간다 — 다 터진 판 위에 붙어 있지 않게
  round.tapes.forEach((tape, index) => {
    if (tape.isOff) return;
    tape.isOff = true;
    events.push({ type: "ripped", tape: index });
  });
  const rest = round.bubbles.filter((bubble) => bubble.state !== "flat");
  rest.sort((a, b) => apart(a, last) - apart(b, last) || a.id - b.id);
  for (const bubble of rest) bubble.state = "down";
  round.queue = rest.map((bubble) => bubble.id);
  events.push({ type: "clear" });
}

function finishSheet(round: Round, events: RoundEvent[]) {
  if (round.chain >= round.bubbles.length) round.flows += 1;
  turnSheet(round);
  events.push({ type: "done" });
}

function turnSheet(round: Round) {
  round.mode = "turn";
  round.sheetScolds = 0;
  // 새 판은 새 가락으로 — 이어 터뜨린 수를 다시 센다
  round.chain = 0;
  round.turnFor = TURN;
  round.finger = null;
  round.hold = null;
  round.grab = null;
  round.isShooed = false;
  round.prowler = null;
}

function stepTurn(round: Round, dt: number, events: RoundEvent[]) {
  const before = round.turnFor;
  round.turnFor -= dt;
  if (before > TURN_SWAP && round.turnFor <= TURN_SWAP) {
    round.sheet += 1;
    const sheet: Sheet = laySheet(round.sheet, round.order);
    Object.assign(round, sheet);
    round.left = sheet.bubbles.length;
    round.queue = [];
    round.prowler = sheet.cat ? callCat(sheet.cat) : null;
    events.push({ type: "sheet" });
  }
  if (round.turnFor <= 0) round.mode = "play";
}
