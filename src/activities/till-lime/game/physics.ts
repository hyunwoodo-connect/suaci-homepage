import { FRUITS, radiusOf } from "./fruits";

// 상자 속 원들의 물리. 잘게 나눈 걸음마다 자리를 먼저 고치고(파고든 만큼 밀어낸다) 빠르기를 그 결과에서 다시 구한다 —
// 겹침을 푸는 힘이 빠르기로 남지 않아 쌓여도 떨리지 않는다. 같은 입력이면 늘 같은 결과라 테스트로 지킨다

/** 상자의 안쪽 너비와 넘침 선의 높이(m). 바닥은 y = 0, 가운데는 x = 0 */
export const CRATE_WIDTH = 2.4,
  CRATE_HEIGHT = 2.62;
/** 한 걸음(초) — 가장 빠른 과일도 한 걸음에 제 반지름보다 훨씬 적게 간다 */
export const STEP = 1 / 240;

const HALF = CRATE_WIDTH / 2;
const GRAVITY = 15;
const MAX_SPEED = 11,
  MAX_RISE = 1.4;
/** 자리를 고치는 되풀이 */
const ITERATIONS = 3;
const FRICTION = 0.38,
  BOUNCE = 0.18;
/** 이보다 느리게 부딪치면 튀지 않는다(m/초) */
const BOUNCE_FROM = 0.5;
/** 닿아 구르는 동안 회전이 잦아드는 빠르기(초당) */
const ROLL_DRAG = 1.6;
/** 이만큼(초) 거의 멈춰 있으면 잠든다·잠에서 깨는 이웃의 빠르기(m/초) */
const SLEEP_AFTER = 0.5,
  SLEEP_SPEED = 0.05,
  WAKE_SPEED = 0.22;
/** 닿은 것으로 치는 틈(m) */
const TOUCH = 0.006;
/** 갓 나온 과일이 다 자라기까지·다시 합쳐질 수 있기까지(초) — 연쇄가 한 박자씩 보인다 */
const GROW_SECONDS = 0.2,
  RIPE_SECONDS = 0.13;

/** 과일 하나(원) */
export interface Body {
  id: number;
  tier: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 구른 각·그 빠르기(라디안, 반시계가 +) */
  angle: number;
  spin: number;
  /** 지금 반지름 — 갓 합쳐진 것은 짧은 동안 자란다 */
  r: number;
  grownFrom: number;
  age: number;
  isAsleep: boolean;
  stillFor: number;
  /** 무엇에든 닿은 적이 있나 */
  hasLanded: boolean;
}

/** 상자와 그 속의 과일들 */
export interface World {
  bodies: Body[];
  nextId: number;
}

/** 물리가 알리는 일: 처음 닿음 · 둘이 합쳐짐 */
export type WorldEvent =
  | { type: "land"; body: Body; speed: number }
  | { type: "merge"; body: Body; from: readonly [Body, Body] };

/** 빈 상자 */
export function emptyWorld(): World {
  return { bodies: [], nextId: 1 };
}

/** 과일 하나를 놓는다(기본은 다 자란 크기) */
export function addFruit(world: World, tier: number, x: number, y: number): Body {
  const r = radiusOf(tier);
  const body: Body = {
    id: world.nextId,
    tier,
    x: clampInside(x, r),
    y,
    vx: 0,
    vy: 0,
    angle: 0,
    spin: 0,
    r,
    grownFrom: r,
    age: 0,
    isAsleep: false,
    stillFor: 0,
    hasLanded: false,
  };
  world.nextId += 1;
  world.bodies.push(body);
  return body;
}

/** 과일을 치우고 남은 것을 깨운다(받치던 것이 없어졌을 수 있다) */
export function removeBodies(world: World, gone: ReadonlySet<Body>) {
  world.bodies = world.bodies.filter((b) => !gone.has(b));
  wakeAll(world);
}

/** 모두 깨운다 */
export function wakeAll(world: World) {
  for (const b of world.bodies) wake(b);
}

/** 상자 안에 들어가는 x */
export function clampInside(x: number, r: number): number {
  const room = HALF - r;
  const fromLeft = Math.max(-room, x);
  return Math.min(room, fromLeft);
}

/** 반지름 r 인 과일을 x 에서 곧게 떨어뜨리면 닿는 높이(가운데의 y) */
export function landingY(world: World, x: number, r: number): number {
  let top = r;
  for (const b of world.bodies) {
    const reach = b.r + r,
      dx = b.x - x;
    if (Math.abs(dx) >= reach) continue;
    const square = reach * reach - dx * dx,
      rest = b.y + Math.sqrt(square);
    top = Math.max(top, rest);
  }
  return top;
}

/** 한 걸음(STEP). 합치기는 한 과일에 한 번, 한 쌍씩이다. canMerge 가 아니면 닿아도 그대로다 */
export function stepWorld(world: World, canMerge: (tier: number) => boolean): WorldEvent[] {
  const { bodies } = world;
  const events: WorldEvent[] = [];
  for (const b of bodies) advance(b);
  contactCount = 0;
  for (let round = 0; round < ITERATIONS; round += 1) solvePositions(bodies, round === 0);
  for (const b of bodies) {
    if (b.isAsleep) continue;
    b.vx = (b.x - before(b.id).x) / STEP;
    b.vy = (b.y - before(b.id).y) / STEP;
  }
  for (let i = 0; i < contactCount; i += 1) solveVelocity(contacts[i], events);
  for (const b of bodies) rest(b);
  mergePairs(world, canMerge, events);
  return events;
}

/* ─── 내부 ─────────────────────────── */

/** 닿은 한 쌍(b 가 null 이면 벽·바닥). 법선은 a 에서 b 로 */
interface Contact {
  a: Body;
  b: Body | null;
  nx: number;
  ny: number;
  /** 풀기 전의 다가오는 빠르기(+ 가 다가옴)·밀어낸 양 */
  closing: number;
  push: number;
}

// 걸음마다 새로 만들지 않고 되쓴다
const contacts: Contact[] = [];
let contactCount = 0;
const previous = new Map<number, { x: number; y: number }>();

function before(id: number): { x: number; y: number } {
  const known = previous.get(id);
  if (known) return known;
  // 지난 판의 자리가 쌓이지 않게
  if (previous.size > 400) previous.clear();
  const spot = { x: 0, y: 0 };
  previous.set(id, spot);
  return spot;
}

// 무게는 크기를 따라가되 넓이만큼 벌리지 않는다 — 라임이 블루베리를 눌러 바닥에 박지 않게
function lightness(b: Body): number {
  return b.isAsleep ? 0 : 1 / (b.r * b.r * 0.4 + b.r * 0.6);
}

function wake(b: Body) {
  b.isAsleep = false;
  b.stillFor = 0;
}

function advance(b: Body) {
  b.age += STEP;
  const growing = b.age / GROW_SECONDS,
    grown = Math.min(1, growing),
    full = FRUITS[b.tier].r;
  b.r = b.grownFrom + (full - b.grownFrom) * grown * (2 - grown);
  const spot = before(b.id);
  spot.x = b.x;
  spot.y = b.y;
  if (b.isAsleep) return;
  b.vy -= GRAVITY * STEP;
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > MAX_SPEED) {
    b.vx *= MAX_SPEED / speed;
    b.vy *= MAX_SPEED / speed;
  }
  // 튕겨 오른 과일이 상자를 벗어나 사람까지 날아가지 않게 선 위에서는 기운이 빠진다
  if (b.y > CRATE_HEIGHT && b.vy > MAX_RISE) b.vy = MAX_RISE;
  b.x += b.vx * STEP;
  b.y += b.vy * STEP;
  b.angle += b.spin * STEP;
}

function solvePositions(bodies: readonly Body[], isFirst: boolean) {
  for (let i = 0; i < bodies.length; i += 1) {
    const a = bodies[i];
    for (let j = i + 1; j < bodies.length; j += 1) {
      const b = bodies[j];
      if (a.isAsleep && b.isAsleep) continue;
      const reach = a.r + b.r,
        dx = b.x - a.x,
        dy = b.y - a.y;
      if (dx > reach || dx < -reach || dy > reach || dy < -reach) continue;
      const square = dx * dx + dy * dy;
      if (square >= reach * reach) continue;
      const apart = Math.sqrt(square) || 1e-6,
        nx = dx / apart,
        ny = dy / apart,
        deep = reach - apart;
      touch(a, b, nx, ny, deep, isFirst);
    }
    if (a.isAsleep) continue;
    const left = a.r - HALF - a.x,
      right = a.x + a.r - HALF,
      floor = a.r - a.y;
    if (left > 0) touch(a, null, -1, 0, left, isFirst);
    if (right > 0) touch(a, null, 1, 0, right, isFirst);
    if (floor > 0) touch(a, null, 0, -1, floor, isFirst);
  }
}

// 파고든 만큼 가벼운 쪽을 더 밀어내고, 빠르기를 풀 때 쓰게 적어 둔다
function touch(a: Body, b: Body | null, nx: number, ny: number, deep: number, isFirst: boolean) {
  const closing = (a.vx - (b?.vx ?? 0)) * nx + (a.vy - (b?.vy ?? 0)) * ny;
  if (b && isFirst && closing > WAKE_SPEED) {
    if (a.isAsleep) wake(a);
    if (b.isAsleep) wake(b);
  }
  const wa = lightness(a),
    wb = b ? lightness(b) : 0;
  if (wa + wb === 0) return;
  const push = deep / (wa + wb);
  a.x -= nx * push * wa;
  a.y -= ny * push * wa;
  if (b) {
    b.x += nx * push * wb;
    b.y += ny * push * wb;
  }
  const known = findContact(a, b, nx);
  if (known) {
    known.push += push;
    return;
  }
  const spare = contacts[contactCount];
  if (spare) Object.assign(spare, { a, b, nx, ny, closing, push });
  else contacts.push({ a, b, nx, ny, closing, push });
  contactCount += 1;
}

function findContact(a: Body, b: Body | null, nx: number): Contact | null {
  for (let i = 0; i < contactCount; i += 1) {
    const c = contacts[i];
    if (c.a === a && c.b === b && (b || c.nx === nx)) return c;
  }
  return null;
}

// 법선 쪽은 튀는 만큼만 남기고, 접선 쪽은 마찰로 미끄러짐을 줄이며 굴린다
function solveVelocity(c: Contact, events: WorldEvent[]) {
  const { a, b, nx, ny } = c;
  const wa = lightness(a),
    wb = b ? lightness(b) : 0;
  if (wa + wb === 0) return;
  const bvx = b?.vx ?? 0,
    bvy = b?.vy ?? 0;
  const closing = (a.vx - bvx) * nx + (a.vy - bvy) * ny;
  const wanted = c.closing > BOUNCE_FROM ? -c.closing * BOUNCE : 0;
  const normal = (closing - wanted) / (wa + wb);
  shove(a, b, nx, ny, normal, wa, wb);
  // 접선: 법선을 90도 돌린 쪽. 원의 겉면 빠르기에는 회전이 더해진다
  const tx = -ny,
    ty = nx;
  const slide =
    (a.vx - (b?.vx ?? 0)) * tx + (a.vy - (b?.vy ?? 0)) * ty + a.spin * a.r + (b ? b.spin * b.r : 0);
  // 속이 찬 원반의 관성: 겉면은 가운데보다 두 배 잘 돈다
  const need = slide / (3 * (wa + wb)),
    grip = (FRICTION * c.push) / STEP;
  const held = Math.max(-grip, need),
    drag = Math.min(grip, held);
  shove(a, b, tx, ty, drag, wa, wb);
  a.spin -= (2 * drag * wa) / a.r;
  if (b) b.spin -= (2 * drag * wb) / b.r;
  const calm = 1 - ROLL_DRAG * STEP;
  a.spin *= calm;
  if (b) b.spin *= calm;
  land(a, c.closing, events);
  if (b) land(b, c.closing, events);
}

function shove(
  a: Body,
  b: Body | null,
  nx: number,
  ny: number,
  amount: number,
  wa: number,
  wb: number,
) {
  a.vx -= nx * amount * wa;
  a.vy -= ny * amount * wa;
  if (!b) return;
  b.vx += nx * amount * wb;
  b.vy += ny * amount * wb;
}

function land(body: Body, speed: number, events: WorldEvent[]) {
  if (body.hasLanded) return;
  body.hasLanded = true;
  events.push({ type: "land", body, speed });
}

function rest(b: Body) {
  if (b.isAsleep) return;
  const pace = Math.hypot(b.vx, b.vy) + Math.abs(b.spin) * b.r * 0.5;
  b.stillFor = pace < SLEEP_SPEED ? b.stillFor + STEP : 0;
  if (b.stillFor < SLEEP_AFTER) return;
  b.isAsleep = true;
  b.vx = 0;
  b.vy = 0;
  b.spin = 0;
}

function mergePairs(world: World, canMerge: (tier: number) => boolean, events: WorldEvent[]) {
  const { bodies } = world;
  const gone = new Set<Body>();
  const born: { tier: number; pair: readonly [Body, Body] }[] = [];
  for (let i = 0; i < bodies.length; i += 1) {
    const a = bodies[i];
    if (gone.has(a) || a.age < RIPE_SECONDS || !canMerge(a.tier)) continue;
    for (let j = i + 1; j < bodies.length; j += 1) {
      const b = bodies[j];
      if (b.tier !== a.tier || gone.has(b) || b.age < RIPE_SECONDS) continue;
      const reach = a.r + b.r + TOUCH,
        dx = b.x - a.x,
        dy = b.y - a.y;
      if (dx * dx + dy * dy > reach * reach) continue;
      gone.add(a).add(b);
      const tier = a.tier + 1;
      born.push({ tier, pair: [a, b] });
      break;
    }
  }
  if (born.length === 0) return;
  removeBodies(world, gone);
  for (const { tier, pair } of born) {
    const [a, b] = pair;
    const x = (a.x + b.x) / 2,
      y = (a.y + b.y) / 2;
    const body = addFruit(world, tier, x, y);
    // 다 자란 크기로 나타나면 이웃을 파고든다 — 합쳐진 것의 크기에서 자라며 천천히 밀어낸다
    body.grownFrom = a.r;
    body.r = a.r;
    body.x = clampInside(x, a.r);
    body.vx = (a.vx + b.vx) / 2;
    body.vy = (a.vy + b.vy) / 2;
    body.spin = (a.spin + b.spin) / 2;
    body.angle = a.angle;
    body.hasLanded = true;
    events.push({ type: "merge", body, from: pair });
  }
}
