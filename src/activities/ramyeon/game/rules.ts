// 라면 물 올렸어의 판정: 누르면 센 불, 떼면 약한 불. 냄비의 열을 지금 단계의 알맞은 띠 안에 두어야 익는다.
// 띠보다 세면 거품이 차올라 넘치고, 띠보다 약하면 식어서 그 단계를 처음부터 다시 한다. 세 그릇을 끓이면 끝

/** 끓이는 단계 */
export type Step = "boil" | "noodle" | "soup" | "egg";

/** 단계마다: 알맞은 열의 띠(0..1), 그 안에서 채워야 하는 시간(초), 재료를 넣는 순간 열이 바뀌는 양 */
export interface Stage {
  step: Step;
  low: number;
  high: number;
  need: number;
  jolt: number;
}

/** 한 그릇의 단계. 물 끓이기는 위가 열려 있다(세게만 하면 된다) — 첫 10초는 실패하지 않는다 */
export const STAGES: readonly Stage[] = [
  { step: "boil", low: 0.72, high: 2, need: 2.6, jolt: 0 },
  { step: "noodle", low: 0.5, high: 0.72, need: 3.6, jolt: -0.34 },
  { step: "soup", low: 0.62, high: 0.8, need: 3, jolt: 0.2 },
  { step: "egg", low: 0.24, high: 0.42, need: 2.8, jolt: 0 },
];
/** 알맞은 띠의 맨 위(넘치기 직전)에서 익는 빠르기가 이만큼 더해진다 */
const EAGER = 0.8;
/** 끓여야 하는 그릇 수 */
export const BOWLS = 3;
const LAST = BOWLS - 1;
/** 그릇마다: 띠의 폭(1 = 그대로), 불이 일렁이는 폭 */
const NARROW = [0.9, 0.72, 0.58] as const,
  FLICKER = [0, 0.035, 0.06] as const;
/** 열이 오르고 내리는 빠르기(1/초): 누르면 1.05 로, 떼면 0 으로 다가간다 */
const HEAT_UP = 1.15,
  HEAT_DOWN = 0.95,
  FULL_FLAME = 1.05;
/** 거품: 띠보다 셀 때 차는 빠르기(+ 넘은 만큼), 알맞을 때 가라앉는 빠르기 */
const FOAM_UP = 0.55,
  FOAM_OVER = 2.2,
  FOAM_DOWN = 0.5;
/** 식음: 띠보다 약할 때 차는 빠르기, 알맞을 때 풀리는 빠르기 */
const CHILL_UP = 0.4,
  CHILL_DOWN = 0.35;
/** 넘치거나 식은 뒤 손을 못 쓰는 시간(초), 넘친 뒤 남는 거품 */
export const MESS = 1.3;
const FOAM_LEFT = 0.25;
/** 같은 단계에서 한 번 망치면 띠가 이만큼 넓어지고, 두 번 망치면 바로 한도까지 넓어진다 */
const MERCY = 0.18,
  MERCY_MAX = 1;
/** 첫 그릇의 처음 이 시간(초)은 넘치지 않는다 — 거품이 이 높이(테두리 바로 아래)에서 멈춘다 */
export const CALM = 10;
const CALM_FOAM = 0.6;
/** 그릇마다 물이 끓는 데 드는 시간의 몫 — 둘째·셋째 그릇은 물 끓이기가 짧다 */
const BOIL_SHARE = [1, 0.7, 0.5] as const;
/** 재료를 넣은 직후 이 시간(초)은 거품도 식음도 차지 않는다 — 불을 맞출 틈 */
const GRACE = 1.4;
/** 고비의 종류: 냉동만두가 날아든다(식는다) · 전화가 울려 한눈판다(불이 확 오른다) */
export type TwistKind = "dumpling" | "phone";

/** 고비 하나: 그 단계를 share 만큼 채웠을 때 알리고, WARN 초 뒤에 열이 jolt 만큼 바뀐다 */
interface Twist {
  kind: TwistKind;
  stage: number;
  share: number;
  jolt: number;
}

/** 그릇마다의 고비. 첫 그릇은 배우는 그릇이라 없다 */
const TWISTS: readonly (Twist | null)[] = [
  null,
  { kind: "dumpling", stage: 1, share: 0.3, jolt: -0.24 },
  { kind: "phone", stage: 2, share: 0.3, jolt: 0.2 },
];
/** 고비를 알리고 나서 열이 바뀌기까지(초), 바뀐 뒤 벌 없이 봐주는 시간(초) */
export const WARN = 1;
const SPARE = 0.7;
/** 한 그릇을 다 끓이고 담는 시간(초) */
export const SERVE = 1.5;

/** 판의 단계: 첫 손길을 기다림 · 끓이는 중 · 넘치거나 식어 수습 중 · 그릇에 담는 중 · 다 끓였다 */
export type Phase = "ready" | "cook" | "mess" | "serve" | "done";

/** 한 판 */
export interface Round {
  phase: Phase;
  /** 시계(초) — 첫 손길부터 */
  time: number;
  /** 다 끓인 그릇 수(= 지금 끓이는 그릇의 번호) */
  bowl: number;
  /** 그릇마다 재료를 넣는 차례(STAGES 의 번호) — 판마다 섞인다. 첫 그릇은 늘 면 → 스프 → 달걀이다 */
  orders: readonly (readonly number[])[];
  /** 지금 단계의 번호(0 = 물, 그 뒤는 이 그릇의 차례를 따른다)와 채운 시간(초) */
  stage: number;
  cooked: number;
  /** 냄비의 열(0..1 남짓), 거품(0..1), 식음(0..1) */
  heat: number;
  foam: number;
  chill: number;
  /** 지금 단계에서 망친 수(띠를 넓힌다) */
  slips: number;
  /** 단계 안에서 흐른 시간(초) */
  since: number;
  /** 알린 고비(아직 안 닥쳤다)와 닥치기까지 남은 시간(초), 이 그릇의 고비가 지나갔는가 */
  twist: TwistKind | null;
  twistIn: number;
  isTwisted: boolean;
  /** 벌 없이 봐주는 남은 시간(초) */
  spare: number;
  /** 넘친 수와 식힌 수 */
  spills: number;
  colds: number;
  /** 지금 띠 안인가(그림이 쓴다) */
  isRight: boolean;
}

/** 판에서 일어난 일 */
export type RoundEvent =
  | { type: "step"; step: Step }
  | { type: "spill" }
  | { type: "cold" }
  | { type: "back" }
  | { type: "warn"; kind: TwistKind }
  | { type: "twist"; kind: TwistKind }
  | { type: "bowl"; bowl: number; isClean: boolean }
  | { type: "next"; bowl: number }
  | { type: "clear" };

/** 새 판. random: 재료의 차례를 섞는 주사위(0..1) */
export function newRound(random: () => number = Math.random): Round {
  const orders = [RECIPE, shuffled(random), shuffled(random)];
  return {
    phase: "ready",
    orders,
    time: 0,
    bowl: 0,
    stage: 0,
    cooked: 0,
    heat: 0,
    foam: 0,
    chill: 0,
    slips: 0,
    since: 0,
    twist: null,
    twistIn: 0,
    isTwisted: false,
    spare: 0,
    spills: 0,
    colds: 0,
    isRight: false,
  };
}

/** 첫 손길: 시계를 켠다 */
export function begin(round: Round) {
  if (round.phase === "ready") round.phase = "cook";
}

/** 목표 없이 계속 논다: 마지막 그릇을 다시 끓인다 */
export function keepGoing(round: Round) {
  round.bowl = BOWLS - 1;
  restart(round);
}

/** 지금 단계 */
export function stageOf(round: Round): Stage {
  if (round.stage === 0) return STAGES[0];
  const index = Math.min(round.bowl, LAST),
    order = round.orders[index];
  return STAGES[order[round.stage - 1]];
}

/** 이 그릇에 이미 넣은 재료들 */
export function addedOf(round: Round): Step[] {
  const index = Math.min(round.bowl, LAST),
    order = round.orders[index];
  return order.slice(0, round.stage).map((at) => STAGES[at].step);
}

/** 지금 단계의 알맞은 띠(자비를 넣은 값) */
export function bandOf(round: Round): { low: number; high: number } {
  const stage = stageOf(round),
    index = Math.min(round.bowl, LAST),
    eased = round.slips >= 2 ? MERCY_MAX : round.slips * MERCY,
    mercy = Math.min(MERCY_MAX, eased),
    mid = (stage.low + stage.high) / 2,
    half = ((stage.high - stage.low) / 2) * NARROW[index] * (1 + mercy);
  // 물 끓이기는 위가 열려 있다
  if (stage.high > 1.5) return { low: stage.low, high: stage.high };
  return { low: mid - half, high: mid + half };
}

/** 지금 단계에서 채워야 하는 시간(초) */
export function needOf(round: Round): number {
  const { need } = stageOf(round),
    index = Math.min(round.bowl, LAST);
  return round.stage === 0 ? need * BOIL_SHARE[index] : need;
}

/** 지금 단계를 채운 정도(0..1) */
export function doneOf(round: Round): number {
  const share = round.cooked / needOf(round);
  return Math.min(1, share);
}

/** 한 걸음 나아간다. isDown: 누르고 있는가(센 불) */
export function stepRound(round: Round, dt: number, isDown: boolean): RoundEvent[] {
  const events: RoundEvent[] = [];
  const { phase } = round;
  if (phase === "ready" || phase === "done") return events;
  round.time += dt;
  round.since += dt;
  if (phase === "serve") {
    burn(round, dt, false);
    if (round.since >= SERVE) advance(round, events);
    return events;
  }
  if (phase === "mess") {
    burn(round, dt, false);
    if (round.since < MESS) return events;
    round.phase = "cook";
    round.since = 0;
    events.push({ type: "back" });
    return events;
  }
  burn(round, dt, isDown);
  tease(round, dt, events);
  const spared = round.spare - dt;
  round.spare = Math.max(0, spared);
  const index = Math.min(round.bowl, LAST),
    phaseAt = round.time * 4.1,
    flicker = Math.sin(phaseAt) * FLICKER[index],
    felt = round.heat + flicker,
    band = bandOf(round);
  round.isRight = felt >= band.low && felt <= band.high;
  if (round.isRight) {
    // 넘치기 직전에 붙들수록 빨리 익는다 — 욕심내는 손과 안전한 손이 갈린다
    const room = band.high - band.low,
      level = (felt - band.low) / room;
    round.cooked += dt * (1 + level * EAGER);
    round.foam -= FOAM_DOWN * dt;
    round.chill -= CHILL_DOWN * dt;
  } else if (round.since < GRACE || round.spare > 0) {
    // 봐주는 틈
  } else if (felt > band.high) {
    const over = felt - band.high;
    round.foam += (FOAM_UP + over * FOAM_OVER) * dt;
  } else if (round.stage > 0) {
    // 물을 끓이는 동안은 식는 벌이 없다
    round.chill += CHILL_UP * dt;
  }
  // 첫 그릇의 처음 얼마 동안은 거품이 테두리 아래에서 멈춘다(넘침을 배우기 전에 벌부터 받지 않게)
  const isCalm = round.bowl === 0 && round.time < CALM,
    roof = isCalm ? CALM_FOAM : 1;
  const held = Math.max(0, round.foam);
  round.foam = Math.min(roof, held);
  round.chill = Math.max(0, round.chill);
  if (round.foam >= 1) return fail(round, "spill", events);
  if (round.chill >= 1) return fail(round, "cold", events);
  if (round.cooked < needOf(round)) return events;
  nextStage(round, events);
  return events;
}

/* ─── 내부 ─────────────────────────── */

// 면 → 스프 → 달걀
const RECIPE: readonly number[] = [1, 2, 3];

// 재료의 차례를 섞는다
function shuffled(random: () => number): number[] {
  const order = [...RECIPE];
  for (let last = order.length - 1; last > 0; last -= 1) {
    const roll = random() * (last + 1),
      pick = Math.floor(roll),
      held = order[last];
    order[last] = order[pick];
    order[pick] = held;
  }
  return order;
}

// 불: 누르면 세지고 떼면 약해진다
function burn(round: Round, dt: number, isDown: boolean) {
  const goal = isDown ? FULL_FLAME : 0,
    rate = isDown ? HEAT_UP : HEAT_DOWN,
    step = rate * dt,
    share = Math.min(1, step);
  round.heat += (goal - round.heat) * share;
}

// 고비: 그 단계를 얼마쯤 채웠을 때 알리고, 조금 뒤에 열을 바꾼다. 그릇마다 한 번뿐이다
function tease(round: Round, dt: number, events: RoundEvent[]) {
  const index = Math.min(round.bowl, LAST),
    plan = TWISTS[index];
  if (!plan || round.isTwisted) return;
  if (round.twist === null) {
    if (round.stage !== plan.stage || doneOf(round) < plan.share) return;
    round.twist = plan.kind;
    round.twistIn = WARN;
    events.push({ type: "warn", kind: plan.kind });
    return;
  }
  round.twistIn -= dt;
  if (round.twistIn > 0) return;
  const jolted = round.heat + plan.jolt;
  round.heat = Math.max(0, jolted);
  round.twist = null;
  round.isTwisted = true;
  round.spare = SPARE;
  events.push({ type: "twist", kind: plan.kind });
}

// 넘쳤다·식었다: 이 단계를 처음부터 다시 한다
function fail(round: Round, type: "spill" | "cold", events: RoundEvent[]): RoundEvent[] {
  round.phase = "mess";
  round.since = 0;
  round.cooked = 0;
  round.slips += 1;
  round.foam = type === "spill" ? FOAM_LEFT : 0;
  round.chill = 0;
  round.isRight = false;
  if (type === "spill") round.spills += 1;
  else round.colds += 1;
  events.push({ type });
  return events;
}

// 한 단계를 다 채웠다: 다음 재료를 넣거나 그릇에 담는다
function nextStage(round: Round, events: RoundEvent[]) {
  round.cooked = 0;
  round.slips = 0;
  round.since = 0;
  round.foam *= 0.5;
  round.chill = 0;
  if (round.stage < STAGES.length - 1) {
    round.stage += 1;
    const stage = stageOf(round),
      jolted = round.heat + stage.jolt;
    round.heat = Math.max(0, jolted);
    events.push({ type: "step", step: stage.step });
    return;
  }
  round.phase = "serve";
  const isClean = round.spills + round.colds === 0;
  events.push({ type: "bowl", bowl: round.bowl, isClean });
}

// 그릇에 담았다: 다음 그릇으로, 다 끓였으면 끝
function advance(round: Round, events: RoundEvent[]) {
  round.bowl += 1;
  if (round.bowl >= BOWLS) {
    round.phase = "done";
    events.push({ type: "clear" });
    return;
  }
  restart(round);
  events.push({ type: "next", bowl: round.bowl });
}

// 새 물을 올린다
function restart(round: Round) {
  round.phase = "cook";
  round.stage = 0;
  round.cooked = 0;
  round.heat = 0.1;
  round.foam = 0;
  round.chill = 0;
  round.slips = 0;
  round.since = 0;
  round.twist = null;
  round.twistIn = 0;
  round.isTwisted = false;
  round.spare = 0;
  round.isRight = false;
}
