import type { Floor } from "./floors";
import { REST_GAP } from "./floors";
import type { Gaze } from "./gaze";
import { gazeAt, isSeeing, reachOf } from "./gaze";

// 한 층의 판정: 누르고 있으면 걷고, 떼면 상자를 쓴다. 걷다가 눈에 띄면 그 눈 앞으로 돌아간다. 보이기(그리기·소리)는 모른다 —
// 무슨 일이 일어났는지는 일(RoundEvent)로 돌려준다

/** 걷는 빠르기(m/초) */
export const WALK_SPEED = 2.7;
/** 아슬아슬하게 숨은 뒤의 빠르기 배수: 처음 · 들키지 않고 이어 갈 때마다 더하는 만큼 · 가장 빠를 때 */
const BOOST_RATE = 1.55,
  BOOST_STEP = 0.12;
/** 아슬아슬을 아무리 이어도 이 배수까지 */
export const BOOST_TOP = 1.9;
/** 눈이 닿기 직전 이 시간(초) 안에 숨으면 아슬아슬한 것이다 */
const CLOSE_CALL = 0.6;
/** 아슬아슬한 뒤 빨리 걷는 시간(초): 처음 · 이어 갈 때마다 더하는 만큼 · 가장 길 때 */
const BOOST_SECONDS = 1.1,
  BOOST_MORE = 0.14,
  BOOST_LONGEST = 1.5;
/** 눈에 띄어도 이 시간(초)까지는 봐준다 — 손을 뗀 순간과 화면이 바뀐 순간이 어긋나도 억울하지 않게. 배우는 층은 넉넉히 */
const GRACE = 0.14,
  LESSON_GRACE = 0.4;
/** 같은 눈에 두 번 들키면 세 번째부터 그 눈이 봐준다: 들킨 횟수가 이것을 넘을 때마다 유예가 이만큼(초)씩 는다(가장 길 때까지) — 못 배우는 사람도 지나간다 */
const MERCY_AFTER = 1,
  MERCY_STEP = 0.3,
  MERCY_MOST = 1.2;
/** 배우는 층에서 보는 토막 앞 이만큼(m)에 멈춰 선다. 눈이 딴 데를 보고 이만큼(초) 지나면 누르고만 있어도 다시 걷는다 */
const BALK_GAP = 0.3,
  BALK_PATIENCE = 0.6;
/** 들킨 뒤 다시 걸을 때까지(초) */
export const CAUGHT_SECONDS = 1.15;

/** 층에서 일어난 일. watcher 는 그 눈의 차례 */
export type RoundEvent =
  | { type: "hide" | "lift" | "balk" | "return" | "arrive" }
  /** chain: 들키지 않고 몇 번째 아슬아슬인가(1 부터) */
  | { type: "dodge"; chain: number }
  | { type: "tell" | "look" | "caught"; watcher: number };

/** 한 층의 지금 */
export interface Round {
  readonly floor: Floor;
  /** 이 층에 들어온 뒤(초, 박자의 빠르기를 곱한 것) */
  time: number;
  /** 복도의 어디까지 왔나(m) */
  s: number;
  mode: "play" | "caught" | "arrived";
  isHidden: boolean;
  /** 숨은 지(초) */
  hiddenFor: number;
  /** 남은 빨리 걷기(초)와 그 빠르기 배수 */
  boost: number;
  boostRate: number;
  /** 들키지 않고 이어 온 아슬아슬의 수 — 층이 바뀌어도 이어진다 */
  chain: number;
  /** 배우는 층에서 보는 토막 앞에 멈춰 섰다(상자 없이 서 있다). 손을 떼거나, 눈이 딴 데를 보고 잠깐 지나면 풀린다 */
  isBalking: boolean;
  /** 멈춰 선 채로 앞이 비어 있은 시간(초) */
  clearFor: number;
  /** 눈마다 이 층에서 들킨 횟수(floor.watchers 와 같은 차례) */
  catches: number[];
  /** 눈에 띈 채로 지난 시간(초) */
  seenFor: number;
  /** 들킨 뒤 남은 시간(초) */
  caughtLeft: number;
  /** 다시 걸으려면 손을 한 번 떼야 한다(들켰을 때 누르고 있던 손이 그대로 걸어 나가지 않게) */
  mustRelease: boolean;
  /** 지금의 눈들(floor.watchers 와 같은 차례) */
  gazes: Gaze[];
}

/** 층의 처음. chain: 앞 층에서 이어 온 아슬아슬의 수 */
export function startRound(floor: Floor, chain = 0): Round {
  return {
    floor,
    time: 0,
    s: 0,
    mode: "play",
    isHidden: true,
    hiddenFor: CLOSE_CALL,
    boost: 0,
    boostRate: BOOST_RATE,
    chain,
    isBalking: false,
    clearFor: 0,
    catches: floor.watchers.map(() => 0),
    seenFor: 0,
    caughtLeft: 0,
    mustRelease: false,
    gazes: floor.watchers.map((w) => gazeAt(w, 0)),
  };
}

/** 한 걸음(dt 초): 상태를 고치고, 그사이 일어난 일을 돌려준다 */
export function stepRound(round: Round, isHeld: boolean, dt: number): RoundEvent[] {
  const events: RoundEvent[] = [];
  const before = round.gazes;
  round.time += dt * round.floor.tempo;
  round.gazes = round.floor.watchers.map((w) => gazeAt(w, round.time));
  round.gazes.forEach((gaze, watcher) => {
    if (gaze.state === before[watcher].state) return;
    if (gaze.state === "tell" || gaze.state === "look") events.push({ type: gaze.state, watcher });
  });
  if (!isHeld) {
    round.mustRelease = false;
    round.isBalking = false;
  }
  if (round.mode === "arrived") return events;
  if (round.mode === "caught") {
    round.caughtLeft -= dt;
    if (round.caughtLeft <= 0) {
      comeBack(round);
      events.push({ type: "return" });
    }
    return events;
  }
  const isWalking = isHeld && !round.mustRelease && !round.isBalking;
  // 멈춰 선 동안은 걷지도 숨지도 않는다(상자는 손을 떼야 내려온다)
  const isHidden = !isWalking && !round.isBalking;
  if (isHidden !== round.isHidden) {
    round.isHidden = isHidden;
    round.hiddenFor = 0;
    const type = isHidden ? "hide" : "lift";
    events.push({ type });
  }
  if (round.isHidden) hide(round, before, dt, events);
  else if (isWalking) walk(round, dt, events);
  else wait(round, dt);
  return events;
}

/* ─── 내부 ─────────────────────────── */

// 숨어 있는 동안: 눈이 막 닿았는데 숨은 지 얼마 안 됐으면 아슬아슬했다
function hide(round: Round, before: readonly Gaze[], dt: number, events: RoundEvent[]) {
  round.hiddenFor += dt;
  // 눈이 닿아 있는 동안은 들킨 시간을 지우지 않는다 — 톡톡 두드려 유예만 이어 쓰며 지나가지 못하게
  const isSeen = round.gazes.some((gaze) => isSeeing(gaze, round.s));
  if (!isSeen) round.seenFor = 0;
  const isJustSeen = round.gazes.some(
    (gaze, i) => isSeeing(gaze, round.s) && !isSeeing(before[i], round.s),
  );
  if (!isJustSeen || round.hiddenFor > CLOSE_CALL) return;
  round.chain += 1;
  const more = round.chain - 1,
    rate = BOOST_RATE + BOOST_STEP * more,
    seconds = BOOST_SECONDS + BOOST_MORE * more;
  round.boostRate = Math.min(BOOST_TOP, rate);
  round.boost = Math.min(BOOST_LONGEST, seconds);
  events.push({ type: "dodge", chain: round.chain });
}

function walk(round: Round, dt: number, events: RoundEvent[]) {
  const rate = round.boost > 0 ? round.boostRate : 1;
  const left = round.boost - dt;
  round.boost = Math.max(0, left);
  const next = round.s + WALK_SPEED * rate * dt;
  const stop = balkAt(round, next);
  if (stop !== null) {
    round.s = stop;
    round.isBalking = true;
    round.clearFor = 0;
    round.seenFor = 0;
    events.push({ type: "balk" });
    return;
  }
  round.s = next;
  if (round.s >= round.floor.length) {
    round.s = round.floor.length;
    round.mode = "arrived";
    events.push({ type: "arrive" });
    return;
  }
  const watcher = round.gazes.findIndex((gaze) => isSeeing(gaze, round.s));
  round.seenFor = watcher < 0 ? 0 : round.seenFor + dt;
  if (watcher < 0 || round.seenFor <= graceOf(round, watcher)) return;
  round.catches[watcher] += 1;
  round.mode = "caught";
  round.caughtLeft = CAUGHT_SECONDS;
  round.boost = 0;
  round.chain = 0;
  events.push({ type: "caught", watcher });
}

/** 그 눈이 봐주는 시간(초): 여러 번 들킨 눈일수록 길다 */
export function graceOf(round: Round, watcher: number): number {
  const base = round.floor.isLesson ? LESSON_GRACE : GRACE;
  const over = round.catches[watcher] - MERCY_AFTER,
    more = Math.max(0, over) * MERCY_STEP;
  return base + Math.min(MERCY_MOST, more);
}

// 멈춰 선 동안: 앞의 눈이 딴 데를 보고 잠깐 지나면 저절로 풀린다(누르고만 있는 사람이 영영 서 있지 않게)
function wait(round: Round, dt: number) {
  const step = round.s + 0.01;
  const isBlocked = balkAt(round, step) !== null;
  round.clearFor = isBlocked ? 0 : round.clearFor + dt;
  if (round.clearFor < BALK_PATIENCE) return;
  round.isBalking = false;
  round.clearFor = 0;
}

// 배우는 층: 눈이 보거나 보려는 토막으로 막 들어서려 하면 그 앞에 멈춰 설 자리(m). 아니면 null
function balkAt(round: Round, next: number): number | null {
  if (!round.floor.isLesson) return null;
  for (const gaze of round.gazes) {
    const stop = gaze.from - BALK_GAP;
    const isEntering = round.s <= stop && next > stop;
    if (isEntering && gaze.state !== "rest") return stop;
  }
  return null;
}

// 들킨 자리가 속한 눈의 바로 앞(어떤 눈도 닿지 않는 틈)으로 돌아간다
function comeBack(round: Round) {
  const reaches = round.floor.watchers.map(reachOf);
  const caughtBy = reaches.find((reach) => round.s <= reach.to);
  if (caughtBy) {
    const safe = caughtBy.from - REST_GAP / 2;
    round.s = Math.min(round.s, safe);
  }
  round.mode = "play";
  round.isHidden = true;
  round.hiddenFor = CLOSE_CALL;
  round.seenFor = 0;
  round.mustRelease = true;
}
