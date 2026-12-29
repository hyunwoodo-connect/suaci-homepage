// 이불 밖은 위험해의 판정: 이불을 뒤집어쓴 채 집게를 뻗어 방 안의 물건 열두 개를 차례로 끌어온다.
// 누르고 있는 동안 집게가 손가락 쪽으로 뻗고, 떼면 그 자리의 물건을 집는다. 멀리 뻗을수록 끝이 흔들리고 오래 걸린다

/** 방 바닥 위의 자리(m): x 는 화면 오른쪽, z 는 아바타 앞쪽(카메라 쪽) */
export interface Spot {
  x: number;
  z: number;
}

/** 물건의 종류(그림을 고른다) */
export type Kind =
  | "remote"
  | "tangerine"
  | "phone"
  | "snack"
  | "charger"
  | "book"
  | "mask"
  | "doll"
  | "tissue"
  | "sock"
  | "roller"
  | "cup"
  | "glasses"
  | "cushion"
  | "tablet"
  | "delivery";

/** 끌어올 물건: 이 순서대로 원한다. 네 개마다 한 고비(고양이가 깨고, 물건이 멀어진다). 판마다 좌우가 뒤집힐 수 있다 */
export const WANTS: readonly (Spot & { kind: Kind })[] = [
  { kind: "remote", x: -0.55, z: 1.05 },
  { kind: "tangerine", x: 0.7, z: 1.25 },
  { kind: "phone", x: -0.15, z: 1.7 },
  { kind: "snack", x: 0.85, z: 0.8 },
  { kind: "charger", x: -0.86, z: 1.9 },
  { kind: "book", x: 0.88, z: 2.05 },
  { kind: "mask", x: 0.25, z: 2.45 },
  { kind: "doll", x: -0.85, z: 2.7 },
  { kind: "tissue", x: -0.9, z: 1.15 },
  { kind: "sock", x: 0.86, z: 2.8 },
  { kind: "roller", x: -0.3, z: 2.2 },
  { kind: "cup", x: 0.55, z: 1.75 },
  { kind: "glasses", x: -0.6, z: 3 },
  { kind: "cushion", x: 0.6, z: 3.05 },
  { kind: "tablet", x: -0.86, z: 2.45 },
  { kind: "delivery", x: 0, z: 3.1 },
];
/** 끌어와야 하는 수 */
export const GOAL = WANTS.length;
/** 한 고비의 물건 수 */
const WAVE = 4;
/** 집게가 나오는 자리(아바타의 손) */
export const HAND: Spot = { x: 0, z: 0.25 };
/** 집게가 가장 멀리 닿는 거리(m) */
export const REACH = 3;
/** 집게 끝이 뻗는 빠르기와 거두는 빠르기(m/s) */
const EXTEND = 2.7,
  RETRACT = 7;
/** 집게 끝이 이 안에 있어야 집힌다(m) */
export const GRAB = 0.2;
/** 멀리 뻗을수록 끝이 흔들린다: 길이의 제곱에 이 값을 곱한 만큼(m) */
const WOBBLE = 0.022;
/** 헛집었을 때·다른 것을 집었을 때·고양이에게 잡혔을 때 집게를 못 쓰는 시간(초) */
const MISS_LOCK = 0.3,
  WRONG_LOCK = 0.7,
  POUNCE_LOCK = 0.9;
/** 물건을 끌어오는 시간(초) */
export const REEL = 0.55;
/** 집게를 닿는 곳의 이 비율 넘게 뻗은 채 이 시간(초)을 버티면 몸이 딸려 나가 이불이 벗겨진다 */
const FAR = 0.88,
  SLIP = 1.5;
/** 이불이 벗겨져 다시 뒤집어쓰는 시간(초) */
export const REWRAP = 1.8;
/** 고양이가 집게 자루에 이만큼 가까이(m) 이 시간(초) 있으면 덮친다 */
const CAT_NEAR = 0.24,
  CAT_WAIT = 0.22;
/** 굴러다니는 귤이 좌우로 구르는 폭(m)과 빠르기 */
const ROLL = { wide: 0.34, rate: 1.4 } as const;

/** 고비마다 고양이가 다니는 길(자리들을 차례로 오간다)과 걸음(m/s). 첫 고비는 자고 있다 */
const CAT_PATHS: readonly { speed: number; path: readonly Spot[] }[] = [
  { speed: 0, path: [{ x: 1.1, z: 1.6 }] },
  {
    speed: 0.55,
    path: [
      { x: -1.1, z: 1.35 },
      { x: 1.05, z: 1.55 },
    ],
  },
  {
    speed: 0.95,
    path: [
      { x: -1.05, z: 2.1 },
      { x: 0.2, z: 1.5 },
      { x: 1.05, z: 2.3 },
      { x: 0, z: 2.75 },
    ],
  },
  {
    speed: 1.25,
    path: [
      { x: 0.9, z: 2.9 },
      { x: -0.9, z: 2.6 },
      { x: 0.3, z: 2.1 },
      { x: -0.3, z: 3 },
    ],
  },
];

/** 판의 단계: 첫 손길을 기다림 · 노는 중 · 다 끌어왔다 */
export type Phase = "ready" | "play" | "done";

/** 손: 누르고 있는가와 가리키는 바닥의 자리 */
export interface Hand extends Spot {
  isDown: boolean;
}

/** 한 판 */
export interface Round {
  phase: Phase;
  /** 시계(초) — 첫 손길부터 */
  time: number;
  /** 끌어온 수(= 지금 원하는 물건의 번호) */
  got: number;
  /** 집게 끝(흔들림을 뺀 자리)과 흔들림까지 더한 자리 */
  tip: Spot;
  claw: Spot;
  /** 지난 프레임에 누르고 있었는가 */
  wasDown: boolean;
  /** 집게를 못 쓰는 남은 시간(초)과 그 까닭 */
  lock: number;
  /** 끌어오는 중인 물건의 남은 시간(초). 없으면 0 */
  reel: number;
  /** 이불이 벗겨지려는 정도(초)와 벗겨져 다시 쓰는 남은 시간(초) */
  slip: number;
  rewrap: number;
  /** 고양이: 자리, 가는 길의 번호, 자루 곁에 머문 시간(초) */
  cat: Spot;
  catLeg: number;
  catWait: number;
  /** 이 판의 좌우(1 그대로, -1 뒤집힘) — 판마다 배치가 달라 보이게 */
  flip: number;
  /** 헛집음·다른 것 집음·고양이에게 잡힘·이불 벗겨짐의 수 */
  misses: number;
  wrongs: number;
  pounces: number;
  slips: number;
}

/** 판에서 일어난 일 */
export type RoundEvent =
  | { type: "grab"; index: number }
  | { type: "got"; index: number }
  | { type: "wave"; wave: number }
  | { type: "miss" }
  | { type: "wrong"; index: number }
  | { type: "pounce" }
  | { type: "slip" }
  | { type: "rewrapped" }
  | { type: "clear" };

/** 새 판. flip: 좌우(1 그대로, -1 뒤집힘) */
export function newRound(flip = 1): Round {
  const first = CAT_PATHS[0].path[0],
    start = { x: first.x * flip, z: first.z };
  return {
    flip,
    phase: "ready",
    time: 0,
    got: 0,
    tip: { ...HAND },
    claw: { ...HAND },
    wasDown: false,
    lock: 0,
    reel: 0,
    slip: 0,
    rewrap: 0,
    cat: { ...start },
    catLeg: 0,
    catWait: 0,
    misses: 0,
    wrongs: 0,
    pounces: 0,
    slips: 0,
  };
}

/** 첫 손길: 시계를 켠다 */
export function begin(round: Round) {
  if (round.phase === "ready") round.phase = "play";
}

/** 목표 없이 계속 논다: 마지막 고비의 물건을 다시 깐다 */
export function keepGoing(round: Round) {
  round.phase = "play";
  round.got = GOAL - WAVE;
  round.reel = 0;
  round.lock = 0;
}

/** 지금 몇 번째 고비인가(0부터) */
export function waveOf(got: number): number {
  const done = got / WAVE,
    wave = Math.floor(done),
    last = CAT_PATHS.length - 1;
  return Math.min(last, wave);
}

/** 물건의 지금 자리(굴러다니는 귤은 움직인다) */
export function spotOf(round: Round, index: number, out: Spot): Spot {
  const want = WANTS[index];
  out.x = want.x * round.flip;
  out.z = want.z;
  if (want.kind !== "roller") return out;
  const phase = round.time * ROLL.rate;
  out.x += Math.sin(phase) * ROLL.wide;
  return out;
}

/** 한 걸음 나아간다 */
export function stepRound(round: Round, dt: number, hand: Hand): RoundEvent[] {
  const events: RoundEvent[] = [];
  if (round.phase !== "play") return events;
  round.time += dt;
  moveCat(round, dt);
  if (round.rewrap > 0) {
    round.rewrap -= dt;
    pull(round, dt);
    if (round.rewrap <= 0) events.push({ type: "rewrapped" });
    round.wasDown = hand.isDown;
    return events;
  }
  if (round.reel > 0) {
    round.reel -= dt;
    pull(round, dt);
    if (round.reel <= 0) take(round, events);
    round.wasDown = hand.isDown;
    return events;
  }
  if (round.lock > 0) {
    round.lock -= dt;
    pull(round, dt);
    round.wasDown = false;
    return events;
  }
  if (hand.isDown) stretch(round, dt, hand, events);
  else {
    if (round.wasDown) release(round, events);
    else pull(round, dt);
    round.slip = 0;
  }
  round.wasDown = hand.isDown && round.lock <= 0 && round.rewrap <= 0;
  return events;
}

/* ─── 내부 ─────────────────────────── */

const there: Spot = { x: 0, z: 0 };

// 누르고 있다: 집게 끝이 손가락 쪽으로 뻗는다(닿는 곳까지만). 멀수록 끝이 흔들린다
function stretch(round: Round, dt: number, hand: Hand, events: RoundEvent[]) {
  const wantX = hand.x - HAND.x,
    wantZ = hand.z - HAND.z,
    far = Math.hypot(wantX, wantZ),
    capped = Math.min(far, REACH),
    scale = far > 0 ? capped / far : 0,
    aimX = HAND.x + wantX * scale,
    aimZ = HAND.z + wantZ * scale;
  const toX = aimX - round.tip.x,
    toZ = aimZ - round.tip.z,
    gap = Math.hypot(toX, toZ),
    stride = EXTEND * dt,
    share = gap > stride ? stride / gap : 1;
  round.tip.x += toX * share;
  round.tip.z += toZ * share;
  sway(round);
  // 멀리 뻗은 채 오래 버티면 이불이 벗겨진다 — 먼 물건은 닿자마자 집어야 한다
  const outX = round.tip.x - HAND.x,
    outZ = round.tip.z - HAND.z,
    long = Math.hypot(outX, outZ);
  round.slip = long > REACH * FAR ? round.slip + dt : 0;
  if (round.slip >= SLIP) {
    round.slip = 0;
    round.rewrap = REWRAP;
    round.slips += 1;
    events.push({ type: "slip" });
    return;
  }
  // 고양이가 자루 곁에 있으면 덮친다
  const near = lineGap(round.cat, round.claw);
  round.catWait = near < CAT_NEAR ? round.catWait + dt : 0;
  if (round.catWait < CAT_WAIT) return;
  round.catWait = 0;
  round.lock = POUNCE_LOCK;
  round.pounces += 1;
  events.push({ type: "pounce" });
}

// 뗐다: 집게 끝에 있는 물건을 집는다
function release(round: Round, events: RoundEvent[]) {
  let best = -1,
    bestGap = GRAB;
  for (let index = round.got; index < GOAL; index += 1) {
    const spot = spotOf(round, index, there),
      offX = spot.x - round.claw.x,
      offZ = spot.z - round.claw.z,
      gap = Math.hypot(offX, offZ);
    if (gap > bestGap) continue;
    best = index;
    bestGap = gap;
  }
  if (best === round.got) {
    round.reel = REEL;
    events.push({ type: "grab", index: best });
    return;
  }
  if (best < 0) {
    round.lock = MISS_LOCK;
    round.misses += 1;
    events.push({ type: "miss" });
    return;
  }
  round.lock = WRONG_LOCK;
  round.wrongs += 1;
  events.push({ type: "wrong", index: best });
}

// 끌어왔다
function take(round: Round, events: RoundEvent[]) {
  const index = round.got;
  round.got += 1;
  round.reel = 0;
  events.push({ type: "got", index });
  if (round.got >= GOAL) {
    round.phase = "done";
    events.push({ type: "clear" });
    return;
  }
  if (round.got % WAVE === 0) {
    const wave = waveOf(round.got);
    events.push({ type: "wave", wave });
  }
}

// 집게를 거둔다
function pull(round: Round, dt: number) {
  const toX = HAND.x - round.tip.x,
    toZ = HAND.z - round.tip.z,
    gap = Math.hypot(toX, toZ),
    stride = RETRACT * dt,
    share = gap > stride ? stride / gap : 1;
  round.tip.x += toX * share;
  round.tip.z += toZ * share;
  sway(round);
}

// 끝의 흔들림: 자루에 수직으로, 길수록 크게(시계에 묶여 있다)
function sway(round: Round) {
  const alongX = round.tip.x - HAND.x,
    alongZ = round.tip.z - HAND.z,
    long = Math.hypot(alongX, alongZ);
  if (long < 0.001) {
    round.claw.x = round.tip.x;
    round.claw.z = round.tip.z;
    return;
  }
  const phase = round.time * 5.3,
    wide = Math.sin(phase) * WOBBLE * long * long,
    sideX = -alongZ / long,
    sideZ = alongX / long;
  round.claw.x = round.tip.x + sideX * wide;
  round.claw.z = round.tip.z + sideZ * wide;
}

// 고양이가 이번 고비의 길을 오간다
function moveCat(round: Round, dt: number) {
  const wave = waveOf(round.got),
    { speed, path } = CAT_PATHS[wave];
  if (speed === 0) return;
  const goal = path[round.catLeg % path.length],
    goalX = goal.x * round.flip,
    toX = goalX - round.cat.x,
    toZ = goal.z - round.cat.z,
    gap = Math.hypot(toX, toZ),
    stride = speed * dt;
  if (gap <= stride) {
    round.cat.x = goalX;
    round.cat.z = goal.z;
    round.catLeg += 1;
    return;
  }
  round.cat.x += (toX / gap) * stride;
  round.cat.z += (toZ / gap) * stride;
}

// 자루(손 → 집게 끝)와 한 점 사이의 거리
function lineGap(point: Spot, end: Spot): number {
  const alongX = end.x - HAND.x,
    alongZ = end.z - HAND.z,
    long2 = alongX * alongX + alongZ * alongZ;
  const fromX = point.x - HAND.x,
    fromZ = point.z - HAND.z;
  if (long2 < 0.0001) return Math.hypot(fromX, fromZ);
  const dot = fromX * alongX + fromZ * alongZ,
    share = dot / long2,
    capped = Math.min(1, share),
    ratio = Math.max(0, capped),
    nearX = HAND.x + alongX * ratio,
    nearZ = HAND.z + alongZ * ratio;
  const gapX = point.x - nearX,
    gapZ = point.z - nearZ;
  return Math.hypot(gapX, gapZ);
}
