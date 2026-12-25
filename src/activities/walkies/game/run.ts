import type { Course, Thing } from "./course";
import { createCourse, isBlock, layCourse } from "./course";
import { countDown } from "./motion";
import { DOG_LEAD, LANES, LANE_WIDTH, laneX } from "./rules";
import type { Move } from "./swipe";

// 산책의 판정: 달리기·줄 바꾸기·뛰기·숙이기, 부딪히기와 줍기. 화면은 모른다 — 일어난 일을 돌려주면 Game 이 보여 준다

/** 일어난 일 */
export type RunEvent =
  | { type: "spawn" | "gone" | "smash" | "pigeons" | "splash" | "bone"; thing: Thing }
  | { type: "ball"; thing: Thing; combo: number }
  | { type: "hit"; thing: Thing; lost: number }
  | { type: "lane"; side: number }
  | { type: "jump" | "duck" | "land" | "up" | "turboEnd" | "clear" };

/** 산책 한 판 */
export interface Run {
  course: Course;
  /** 아직 지나가지 않은 것(가까운 것부터) */
  things: Thing[];
  /** 달린 시간(넘어져 있던 때는 뺀다) */
  time: number;
  s: number;
  speed: number;
  /** 가려는 줄과 지금 x */
  lane: number;
  x: number;
  y: number;
  vy: number;
  /** 숙이기·넘어져 있기·폭주·일어난 뒤 안 부딪히기의 남은 시간(초) */
  duck: number;
  down: number;
  turbo: number;
  grace: number;
  /** 웅덩이에서 미끄러지는 중(초) */
  wet: number;
  /** 땅에 닿으면 하려고 미리 눌러 둔 것과 그 남은 시간 */
  queued: "up" | "down" | null;
  queuedFor: number;
  balls: number;
  /** 부딪히지 않고 이어 주운 수 */
  combo: number;
  hits: number;
  /** 모을 공(null = 목표 없이 계속 놀기) */
  goal: number | null;
}

/** 처음 빠르기와 초마다 붙는 빠르기, 가장 빠를 때(m/초) */
const START_SPEED = 9.5,
  SPEED_GAIN = 0.055,
  TOP_SPEED = 13.5;
/** 다시 빨라지는 정도(m/초²)·일어나 끌려가기 시작하는 빠르기 */
const PULL = 11,
  RESUME_SPEED = 3;
/** 폭주: 빠르기 배수와 시간 */
const TURBO_BOOST = 1.3;
/** 폭주하는 시간(초) */
export const TURBO_SECONDS = 3.2;
/** 넘어져 있는 시간(초) */
export const DOWN_SECONDS = 1.35;
/** 숙이는 시간(초) */
export const DUCK_SECONDS = 0.62;
const JUMP_SPEED = 8.3,
  GRAVITY = 26;
/** 공중에서 아래로 밀면 이만큼 빨리 떨어진다(m/초) */
const DIVE_SPEED = 13;
/** 옆으로 가는 빠르기(m/초) */
const SIDE_SPEED = 10.5;
/** 미리 누른 것을 기억하는 시간(초) */
const QUEUE_SECONDS = 0.22;
const GRACE_SECONDS = 1.1,
  WET_SECONDS = 0.7;
/** 부딪히면 떨어뜨리는 공 */
const DROP = 2;
/** 칸의 가운데에서 이만큼 안이면 닿는다(m) — 칸의 반보다 작아 비키다 스친 것은 봐준다 */
const TOUCH_X = 0.56,
  PICK_X = 0.72;
/** 장애물의 반 두께와 벤치의 높이(m) */
const THICK = 0.34,
  BENCH_HEIGHT = 0.42;
/** 폭주할 때 공이 끌려오는 거리(m) */
const MAGNET = 5;
/** 길을 미리 놓는 거리와, 지나간 것을 치우는 거리(m) */
const LOOK_AHEAD = 78,
  LEAVE_BEHIND = 9;
/** 한 번에 셈하는 길이(초) — 느린 기기에서도 얇은 것을 뚫고 지나가지 않게 */
const SLICE = 1 / 90;

/** 새 판 */
export function startRun(rand: () => number, goal: number | null): Run {
  return {
    course: createCourse(rand),
    things: [],
    time: 0,
    s: 0,
    speed: RESUME_SPEED,
    lane: 1,
    x: 0,
    y: 0,
    vy: 0,
    duck: 0,
    down: 0,
    turbo: 0,
    grace: 0,
    wet: 0,
    queued: null,
    queuedFor: 0,
    balls: 0,
    combo: 0,
    hits: 0,
    goal,
  };
}

/** 앞의 길을 채운다(첫 화면에도 길이 보이게 시작 전에도 부른다) */
export function fillCourse(run: Run): RunEvent[] {
  const until = run.s + LOOK_AHEAD;
  const laid = layCourse(run.course, until);
  run.things.push(...laid);
  return laid.map((thing) => ({ type: "spawn", thing }));
}

/** 손짓 하나 */
export function command(run: Run, move: Move): RunEvent[] {
  if (move === "left" || move === "right") {
    const side = move === "left" ? -1 : 1,
      lane = run.lane + side;
    if (run.down > 0 || lane < 0 || lane >= LANES) return [];
    run.lane = lane;
    return [{ type: "lane", side }];
  }
  run.queued = move;
  run.queuedFor = QUEUE_SECONDS;
  return obey(run);
}

/** dt 초만큼 달린다 */
export function stepRun(run: Run, dt: number): RunEvent[] {
  const events = fillCourse(run);
  let left = dt;
  while (left > 0 && !hasCleared(events)) {
    const slice = Math.min(SLICE, left);
    left -= slice;
    advance(run, slice, events);
  }
  return events;
}

/** 앞의 reach m 를 치우고 치운 것을 돌려준다(다 모은 뒤 설 자리) */
export function sweepAhead(run: Run, reach: number): Thing[] {
  const swept = run.things.filter((thing) => thing.s < run.s + reach);
  run.things = run.things.filter((thing) => !swept.includes(thing));
  run.course.out -= swept.filter((thing) => thing.kind === "ball").length;
  return swept;
}

/** 이 시각에 달리는 빠르기(폭주는 뺀 것) */
export function cruiseSpeed(time: number): number {
  const wanted = START_SPEED + SPEED_GAIN * time;
  return Math.min(TOP_SPEED, wanted);
}

/** 있을 수 있는 가장 빠른 빠르기(내내 폭주할 때) */
export function maxSpeed(time: number): number {
  return cruiseSpeed(time) * TURBO_BOOST;
}

/* ─── 내부 ─────────────────────────── */

function advance(run: Run, dt: number, events: RunEvent[]) {
  if (run.down > 0) {
    run.down -= dt;
    if (run.down > 0) return;
    run.down = 0;
    run.grace = GRACE_SECONDS;
    run.speed = RESUME_SPEED;
    events.push({ type: "up" });
  }
  run.time += dt;
  moveBody(run, dt, events);
  for (const thing of [...run.things]) {
    meet(run, thing, events);
    if (hasCleared(events)) return;
  }
}

// 다 모은 순간 판은 끝이다 — 같은 프레임에 넘어져 공을 흘리지 않게
function hasCleared(events: readonly RunEvent[]): boolean {
  return events.some((event) => event.type === "clear");
}

function moveBody(run: Run, dt: number, events: RunEvent[]) {
  const wasTurbo = run.turbo > 0;
  run.duck = countDown(run.duck, dt);
  run.grace = countDown(run.grace, dt);
  run.wet = countDown(run.wet, dt);
  run.turbo = countDown(run.turbo, dt);
  if (wasTurbo && run.turbo === 0) {
    run.grace = GRACE_SECONDS;
    events.push({ type: "turboEnd" });
  }
  const pace = run.turbo > 0 ? TURBO_BOOST : run.wet > 0 ? 0.78 : 1,
    wanted = cruiseSpeed(run.time) * pace;
  const most = PULL * dt,
    missing = wanted - run.speed,
    pull = Math.max(-most, missing);
  run.speed += Math.min(most, pull);
  run.s += run.speed * dt;

  const gap = laneX(run.lane) - run.x,
    width = Math.abs(gap),
    reach = SIDE_SPEED * dt,
    side = Math.min(width, reach);
  run.x += Math.sign(gap) * side;

  if (run.y > 0 || run.vy > 0) {
    run.vy -= GRAVITY * dt;
    run.y += run.vy * dt;
    if (run.y <= 0) {
      run.y = 0;
      run.vy = 0;
      events.push({ type: "land" });
    }
  }
  run.queuedFor -= dt;
  if (run.queuedFor <= 0) run.queued = null;
  const obeyed = obey(run);
  events.push(...obeyed);
}

// 눌러 둔 것을 할 수 있으면 한다. 공중에서 숙이면 내리꽂아 바로 미끄러진다
function obey(run: Run): RunEvent[] {
  if (!run.queued || run.down > 0) return [];
  const isAloft = run.y > 0 || run.vy > 0;
  if (isAloft) {
    if (run.queued === "down") {
      run.vy = Math.min(run.vy, -DIVE_SPEED);
      run.queuedFor = QUEUE_SECONDS;
    }
    return [];
  }
  const isJump = run.queued === "up";
  run.queued = null;
  if (isJump) {
    run.vy = JUMP_SPEED;
    run.duck = 0;
    return [{ type: "jump" }];
  }
  run.duck = DUCK_SECONDS;
  return [{ type: "duck" }];
}

function meet(run: Run, thing: Thing, events: RunEvent[]) {
  const ahead = thing.s - run.s;
  if (ahead > MAGNET + DOG_LEAD) return;
  if (ahead < -LEAVE_BEHIND) {
    drop(run, thing);
    if (thing.kind === "ball") run.course.out -= 1;
    events.push({ type: "gone", thing });
    return;
  }
  const offset = laneX(thing.lane) - run.x,
    aside = Math.abs(offset);
  if (thing.kind === "ball" || thing.kind === "bone") pickUp(run, thing, ahead, aside, events);
  else if (thing.kind === "pigeons") {
    if (ahead > DOG_LEAD || ahead < 0 || aside > LANE_WIDTH * 0.75) return;
    drop(run, thing);
    events.push({ type: "pigeons", thing });
  } else if (thing.kind === "puddle") {
    if (Math.abs(ahead) > 0.5 || aside > TOUCH_X || run.y > 0.12 || run.turbo > 0) return;
    drop(run, thing);
    run.wet = WET_SECONDS;
    events.push({ type: "splash", thing });
  } else bump(run, thing, ahead, aside, events);
}

function pickUp(run: Run, thing: Thing, ahead: number, aside: number, events: RunEvent[]) {
  const isPulled = run.turbo > 0 && ahead < MAGNET && ahead > -1;
  const middle = run.y + (run.duck > 0 ? 0.35 : 0.7);
  const isNear =
    Math.abs(ahead) < 0.55 && aside < PICK_X && (thing.kind === "bone" || isLevel(thing, middle));
  if (!isPulled && !isNear) return;
  drop(run, thing);
  if (thing.kind === "bone") {
    run.turbo = TURBO_SECONDS;
    events.push({ type: "bone", thing });
    return;
  }
  run.balls += 1;
  run.combo += 1;
  events.push({ type: "ball", thing, combo: run.combo });
  if (run.goal !== null && run.balls === run.goal) events.push({ type: "clear" });
}

function isLevel(thing: Thing, middle: number): boolean {
  const above = thing.y - middle;
  return Math.abs(above) < 1.05;
}

function bump(run: Run, thing: Thing, ahead: number, aside: number, events: RunEvent[]) {
  if (run.turbo > 0) {
    // 폭주하는 강아지가 앞에서 날려 버린다
    if (ahead > DOG_LEAD + 0.6 || aside > LANE_WIDTH * 0.8) return;
    drop(run, thing);
    events.push({ type: "smash", thing });
    return;
  }
  if (run.grace > 0 || Math.abs(ahead) > THICK || aside > TOUCH_X) return;
  const isCleared =
    !isBlock(thing.kind) && (thing.kind === "bench" ? run.y > BENCH_HEIGHT : run.duck > 0);
  if (isCleared) return;
  drop(run, thing);
  const lost = Math.min(DROP, run.balls);
  Object.assign(run, { down: DOWN_SECONDS, y: 0, vy: 0, duck: 0, wet: 0, speed: 0, combo: 0 });
  run.queued = null;
  run.balls -= lost;
  run.course.out -= lost;
  run.hits += 1;
  events.push({ type: "hit", thing, lost });
}

function drop(run: Run, thing: Thing) {
  const at = run.things.indexOf(thing);
  if (at >= 0) run.things.splice(at, 1);
}
