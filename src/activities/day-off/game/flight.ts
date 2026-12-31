import type { Course, Pest, Stamp } from "./course";
import { MID, createCourse, extendCourse, trimCourse } from "./course";
import * as R from "./rules";

// 한 판의 판정: 꾹 누르면 오르고 떼면 내려가는 종이비행기가 도장을 모은다. 그리기는 모른다 — 일어난 일을 사건으로 돌려줄 뿐이다.
// 빠르기는 바람(0..1)이 정한다: 도장을 이어 모으면 차고, 놓치거나 부딪히면 빠진다 → 잘 날수록 빨리 끝난다

/** 한 판의 상태 */
export interface Flight {
  course: Course;
  /** 깨려면 모을 수(null 이면 목표 없이 계속 난다) */
  goal: number | null;
  x: number;
  y: number;
  /** 1m 가는 동안 오르는 m */
  slope: number;
  speed: number;
  /** 등 뒤의 바람(0..1) */
  wind: number;
  isHolding: boolean;
  count: number;
  /** 놓치지 않고 이어 모은 수와 그 최고 */
  chain: number;
  bestChain: number;
  golds: number;
  hits: number;
  /** 흘린 도장의 수(모두) */
  dropped: number;
  /** 부딪혀 비틀대는 남은 시간(초) */
  daze: number;
  /** 다시 부딪히지 않는 남은 시간(초) */
  safe: number;
  /** 자동응답이 막아 주는 남은 시간(초) */
  shield: number;
  /** 마지막으로 부딪힌 때(판의 시간, 초) */
  hitAt: number;
  /** 바닥(-1)·천장(1)을 스치는 중(0 이면 아니다) */
  scrape: number;
  time: number;
  isCleared: boolean;
  /** 바람이 한 번 잦아들었다 — 다시 가득 차면 돌풍을 알린다 */
  isLulled: boolean;
}

/** 판정이 알리는 일 */
export type FlightEvent =
  | { type: "stamp"; stamp: Stamp; chain: number }
  | { type: "miss"; stamp: Stamp; broke: number }
  | { type: "hit"; pest: Pest; lost: number }
  | { type: "deflect"; pest: Pest }
  | { type: "shield" }
  | { type: "shieldEnd" }
  | { type: "scrape"; side: number }
  | { type: "gust" }
  | { type: "clear" };

/** 도장 하나가 채우는 바람 — 스물네 개쯤 이으면 가득 찬다 */
const GAIN = 1 / 24;
/** 바람이 이만큼 차면 '바람 탔다' — 가득(1)까지 기다리면 잘하는 손만 본다. 이 아래로 내려가면 잦아든 것이다 */
const GUST_AT = 0.6,
  LULL = 0.25;
/** 도장 하나를 놓치면 빠지는 바람 */
const MISS_COST = 0.14;
/** 스치는 동안 초당 빠지는 바람과 느려지는 비율 */
const SCRAPE_COST = 0.5,
  SCRAPE_DRAG = 0.86;
/** 부딪히면 흘리는 도장의 수 */
const DROP = 6;
/** 부딪힌 뒤 비틀대는 시간·그 빠르기의 비율·다시 부딪히지 않는 시간(초) */
const DAZE_SECONDS = 0.9,
  DAZE_DRAG = 0.6,
  SAFE_SECONDS = 1.7;
/** 이 시간(초) 안에 두 번 부딪히면 자동응답이 켜진다 — 같은 데서 거듭 당하는 손을 봐준다 */
const MERCY_WINDOW = 14;
/** 자동응답이 켜져 있는 시간(초) */
export const SHIELD_SECONDS = 6.5;
/** 빠르기가 바람을 따라가는 빠르기(초당) */
const SPEED_FOLLOW = 1.9;
/** 길을 미리 놓아 두는 거리와 지나간 것을 버리는 거리(m) */
const LAY_AHEAD = 70,
  KEEP_BEHIND = 30;

/** 새 판: 출발선에 떠 있다 */
export function startFlight(goal: number | null, seed = 1): Flight {
  return {
    course: createCourse(seed),
    goal,
    x: 0,
    y: MID,
    slope: 0,
    speed: R.BASE_SPEED,
    wind: 0,
    isHolding: false,
    count: 0,
    chain: 0,
    bestChain: 0,
    golds: 0,
    hits: 0,
    dropped: 0,
    daze: 0,
    safe: 0,
    shield: 0,
    hitAt: -Infinity,
    scrape: 0,
    time: 0,
    isCleared: false,
    isLulled: true,
  };
}

/** 지금 도장이 손에 닿는 거리(m): 판의 첫머리와 바람이 없을 때 넉넉하다 — 헤매는 손일수록 잘 잡힌다 */
export function pickReach(x: number, wind: number): number {
  const along = x / R.EASY_UNTIL,
    t = R.clamp01(along),
    calm = R.lerp(R.CALM_PICK, R.PICK, wind);
  return R.lerp(R.EASY_PICK, calm, t);
}

/** 떠난 뒤 이만큼(초)은 첫 도장들이 놓인 높이로 끌린다(1초에 이 비율로) — 시연의 어느 순간에 눌렀든 같은 길에서 시작한다 */
const LAUNCH_SECONDS = 0.6,
  LAUNCH_PULL = 5;

/** dt(초)만큼 난다. 일어난 일을 차례대로 돌려준다 */
export function stepFlight(flight: Flight, dt: number): FlightEvent[] {
  const events: FlightEvent[] = [];
  if (flight.isCleared || dt <= 0) return events;
  flight.time += dt;
  const fromX = flight.x,
    fromY = flight.y;
  if (flight.time < LAUNCH_SECONDS) flight.y += (MID - flight.y) * LAUNCH_PULL * dt;
  move(flight, dt, events);
  const ahead = flight.x + LAY_AHEAD;
  extendCourse(flight.course, ahead);
  collect(flight, fromX, fromY, events);
  // 깬 걸음에는 벌이 같이 오지 않는다
  if (flight.isCleared) return events;
  bump(flight, fromX, fromY, events);
  tickTimers(flight, dt, events);
  const behind = flight.x - KEEP_BEHIND;
  trimCourse(flight.course, behind);
  return events;
}

/** 다시 떠오를 때의 높이(m)와, 새 도장이 나오기까지 날아오를 거리(m) */
const RELAUNCH_Y = 1,
  RELAUNCH_RUN = 16;

/** 박스를 닫고 계속 난다: 목표가 사라지고, 낮은 데서 다시 떠올라 곧 새 도장을 만난다 */
export function flyOn(flight: Flight) {
  const { course } = flight,
    laidUntil = course.knots[course.knots.length - 1].x;
  // 깰 때 떠 있던 것은 이미 날려 보냈다 — 그 빈 하늘을 건너뛴다
  course.stamps.length = 0;
  course.pests.length = 0;
  flight.x = laidUntil - RELAUNCH_RUN;
  flight.y = RELAUNCH_Y;
  flight.slope = R.CLIMB;
  flight.speed = R.BASE_SPEED;
  flight.wind = 0;
  flight.isLulled = true;
  flight.chain = 0;
  flight.goal = null;
  flight.isCleared = false;
  flight.safe = SAFE_SECONDS;
}

/* ─── 내부 ─────────────────────────── */

function move(flight: Flight, dt: number, events: FlightEvent[]) {
  const drag = (flight.daze > 0 ? DAZE_DRAG : 1) * (flight.scrape !== 0 ? SCRAPE_DRAG : 1),
    wanted = R.lerp(R.BASE_SPEED, R.TOP_SPEED, flight.wind) * drag,
    chase = SPEED_FOLLOW * dt,
    follow = settle(chase);
  flight.speed += (wanted - flight.speed) * follow;
  const dx = flight.speed * dt,
    aim = flight.isHolding ? R.CLIMB : -R.CLIMB,
    turned = dx / R.TURN,
    turn = settle(turned);
  flight.slope += (aim - flight.slope) * turn;
  flight.x += dx;
  flight.y += flight.slope * dx;
  const low = R.FLOOR + R.BODY,
    high = R.CEIL - R.BODY,
    side = flight.y <= low ? -1 : flight.y >= high ? 1 : 0;
  if (side !== 0) {
    // 죽지 않는다 — 스치며 미끄러진다
    flight.y = side < 0 ? low : high;
    flight.slope = side < 0 ? Math.max(0, flight.slope) : Math.min(0, flight.slope);
    const cost = SCRAPE_COST * dt;
    flight.wind = drained(flight.wind, cost);
  }
  if (side !== 0 && flight.scrape === 0) events.push({ type: "scrape", side });
  flight.scrape = side;
}

// 이번 걸음에 지나온 선분에 닿은 도장을 모으고, 뒤로 넘어간 것은 놓친 것으로 친다
function collect(flight: Flight, fromX: number, fromY: number, events: FlightEvent[]) {
  const { stamps } = flight.course;
  const reach = pickReach(flight.x, flight.wind);
  let i = 0;
  while (i < stamps.length) {
    const stamp = stamps[i];
    if (stamp.x > flight.x + reach) break;
    const gap = gapToPath(stamp, fromX, fromY, flight.x, flight.y);
    if (gap <= reach) {
      stamps.splice(i, 1);
      take(flight, stamp, events);
      if (flight.isCleared) return;
      continue;
    }
    if (stamp.x < flight.x - reach) {
      stamps.splice(i, 1);
      if (!stamp.isOff) lose(flight, stamp, events);
      continue;
    }
    i += 1;
  }
}

function take(flight: Flight, stamp: Stamp, events: FlightEvent[]) {
  const worth = stamp.isGold ? R.GOLD_WORTH : 1,
    wasRiding = flight.wind >= GUST_AT;
  flight.count += worth;
  flight.chain += 1;
  flight.bestChain = Math.max(flight.bestChain, flight.chain);
  if (stamp.isGold) flight.golds += 1;
  const filled = flight.wind + GAIN * worth;
  flight.wind = Math.min(1, filled);
  events.push({ type: "stamp", stamp, chain: flight.chain });
  // 한두 개 놓쳤다 되찾을 때마다 알리지는 않는다 — 잦아들었다 다시 탔을 때만
  if (!wasRiding && flight.wind >= GUST_AT && flight.isLulled) {
    flight.isLulled = false;
    events.push({ type: "gust" });
  }
  if (flight.goal === null || flight.count < flight.goal) return;
  flight.isCleared = true;
  events.push({ type: "clear" });
}

function lose(flight: Flight, stamp: Stamp, events: FlightEvent[]) {
  const broke = flight.chain;
  flight.chain = 0;
  // 첫머리에서 놓친 것은 값을 치르지 않는다
  if (stamp.x > R.EASY_UNTIL) flight.wind = drained(flight.wind, MISS_COST);
  if (flight.wind < LULL) flight.isLulled = true;
  events.push({ type: "miss", stamp, broke });
}

function bump(flight: Flight, fromX: number, fromY: number, events: FlightEvent[]) {
  if (flight.safe > 0 && flight.shield <= 0) return;
  const { pests } = flight.course;
  for (let i = 0; i < pests.length; i += 1) {
    const pest = pests[i];
    if (pest.x > flight.x + R.BUMP) break;
    const gap = gapToPath(pest, fromX, fromY, flight.x, flight.y);
    if (gap > R.BUMP) continue;
    pests.splice(i, 1);
    if (flight.shield > 0) events.push({ type: "deflect", pest });
    else crash(flight, pest, events);
    return;
  }
}

function crash(flight: Flight, pest: Pest, events: FlightEvent[]) {
  const lost = Math.min(DROP, flight.count),
    isRepeat = flight.time - flight.hitAt < MERCY_WINDOW;
  flight.count -= lost;
  flight.dropped += lost;
  flight.hits += 1;
  flight.chain = 0;
  flight.wind = 0;
  flight.isLulled = true;
  flight.speed *= DAZE_DRAG;
  flight.daze = DAZE_SECONDS;
  flight.safe = SAFE_SECONDS;
  flight.hitAt = flight.time;
  // 부딪힌 것의 반대쪽으로 튕긴다 — 거기 그대로 비비지 않게
  flight.slope = flight.y >= pest.y ? R.CLIMB * 0.6 : -R.CLIMB * 0.6;
  events.push({ type: "hit", pest, lost });
  if (!isRepeat) return;
  flight.shield = SHIELD_SECONDS;
  flight.hitAt = -Infinity;
  events.push({ type: "shield" });
}

function tickTimers(flight: Flight, dt: number, events: FlightEvent[]) {
  flight.daze = drained(flight.daze, dt);
  flight.safe = drained(flight.safe, dt);
  if (flight.shield <= 0) return;
  flight.shield = drained(flight.shield, dt);
  if (flight.shield === 0) events.push({ type: "shieldEnd" });
}

// 0 아래로는 내려가지 않게 덜어 낸다
function drained(value: number, cost: number): number {
  const left = value - cost;
  return left > 0 ? left : 0;
}

// amount 만큼 지났을 때 목표에 다가간 비율(0..1) — 걸음이 길든 짧든 같은 곡선을 그린다
function settle(amount: number): number {
  return 1 - Math.exp(-amount);
}

// 점 at 에서 선분 (ax, ay)→(bx, by) 까지의 거리
function gapToPath(
  at: { x: number; y: number },
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax,
    dy = by - ay,
    length = dx * dx + dy * dy,
    along = length > 0 ? ((at.x - ax) * dx + (at.y - ay) * dy) / length : 0,
    t = R.clamp01(along);
  const offX = ax + dx * t - at.x,
    offY = ay + dy * t - at.y;
  return Math.hypot(offX, offY);
}
