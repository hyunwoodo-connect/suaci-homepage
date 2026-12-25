import type { Floor } from "./floors";
import { REST_GAP } from "./floors";
import type { Gaze } from "./gaze";
import { gazeAt, isSeeing, reachOf } from "./gaze";

// 한 층의 판정: 누르고 있으면 걷고, 떼면 상자를 쓴다. 걷다가 눈에 띄면 그 눈 앞으로 돌아간다. 보이기(그리기·소리)는 모른다 —
// 무슨 일이 일어났는지는 일(RoundEvent)로 돌려준다

/** 걷는 빠르기(m/초)와, 아슬아슬하게 숨은 뒤의 빠르기 배수 */
const WALK_SPEED = 2.7,
  BOOST_RATE = 1.55;
/** 눈이 닿기 직전 이 시간(초) 안에 숨으면 아슬아슬한 것이고, 그 뒤로 이만큼(초) 빨리 걷는다 */
const CLOSE_CALL = 0.6,
  BOOST_SECONDS = 1.1;
/** 눈에 띄어도 이 시간(초)까지는 봐준다 — 손을 뗀 순간과 화면이 바뀐 순간이 어긋나도 억울하지 않게 */
const GRACE = 0.14;
/** 들킨 뒤 다시 걸을 때까지(초) */
export const CAUGHT_SECONDS = 1.15;

/** 층에서 일어난 일. watcher 는 그 눈의 차례 */
export type RoundEvent =
  | { type: "hide" | "lift" | "dodge" | "return" | "arrive" }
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
  /** 남은 빨리 걷기(초) */
  boost: number;
  /** 눈에 띈 채로 지난 시간(초) */
  seenFor: number;
  /** 들킨 뒤 남은 시간(초) */
  caughtLeft: number;
  /** 다시 걸으려면 손을 한 번 떼야 한다(들켰을 때 누르고 있던 손이 그대로 걸어 나가지 않게) */
  mustRelease: boolean;
  /** 지금의 눈들(floor.watchers 와 같은 차례) */
  gazes: Gaze[];
}

/** 층의 처음 */
export function startRound(floor: Floor): Round {
  return {
    floor,
    time: 0,
    s: 0,
    mode: "play",
    isHidden: true,
    hiddenFor: CLOSE_CALL,
    boost: 0,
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
  if (!isHeld) round.mustRelease = false;
  if (round.mode === "arrived") return events;
  if (round.mode === "caught") {
    round.caughtLeft -= dt;
    if (round.caughtLeft <= 0) {
      comeBack(round);
      events.push({ type: "return" });
    }
    return events;
  }
  const isWalking = isHeld && !round.mustRelease;
  if (isWalking === round.isHidden) {
    round.isHidden = !isWalking;
    round.hiddenFor = 0;
    const type = isWalking ? "lift" : "hide";
    events.push({ type });
  }
  if (round.isHidden) hide(round, before, dt, events);
  else walk(round, dt, events);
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
  round.boost = BOOST_SECONDS;
  events.push({ type: "dodge" });
}

function walk(round: Round, dt: number, events: RoundEvent[]) {
  const rate = round.boost > 0 ? BOOST_RATE : 1;
  const left = round.boost - dt;
  round.boost = Math.max(0, left);
  round.s += WALK_SPEED * rate * dt;
  if (round.s >= round.floor.length) {
    round.s = round.floor.length;
    round.mode = "arrived";
    events.push({ type: "arrive" });
    return;
  }
  const watcher = round.gazes.findIndex((gaze) => isSeeing(gaze, round.s));
  round.seenFor = watcher < 0 ? 0 : round.seenFor + dt;
  if (round.seenFor <= GRACE) return;
  round.mode = "caught";
  round.caughtLeft = CAUGHT_SECONDS;
  round.boost = 0;
  events.push({ type: "caught", watcher });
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
