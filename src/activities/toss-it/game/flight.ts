// 종이 뭉치가 나는 법(판정). 화면과 무관한 순수한 셈이라 같은 던지기는 늘 같은 자리에 떨어진다 —
// 프레임이 아니라 고정된 걸음(FLIGHT_STEP)으로만 나아간다

/** 종이 뭉치의 반지름(m) */
export const BALL_RADIUS = 0.09;
/** 휴지통: 테두리 반지름·바닥 반지름·높이(m) */
export const RIM_RADIUS = 0.35,
  FOOT_RADIUS = 0.24,
  BIN_HEIGHT = 0.52;
/** 뒷벽의 자리(m) — 벽을 맞고 들어가는 것도 골이다 */
export const WALL_Z = -7.4;
/** 판정이 나아가는 한 걸음(초) */
export const FLIGHT_STEP = 1 / 120;

/** 종이는 가볍다: 천천히 떨어지고(m/s²) 공기에 조금 붙잡힌다(초당) */
export const GRAVITY = 7,
  DRAG = 0.1;
/** 테두리·통의 옆구리에 닿는 종이의 반지름(m) — 그림보다 작게 쳐서 스치는 것은 봐준다 */
const TOUCH_RADIUS = 0.06;
/** 통 안에 고양이가 앉아 있을 때 막는 둥근 자리의 반지름(m) */
const CAT_RADIUS = 0.3;
/** 튀는 정도: 테두리 · 통 옆구리 · 벽 · 바닥 · 고양이 */
const RIM_BOUNCE = 0.42,
  SIDE_BOUNCE = 0.35,
  WALL_BOUNCE = 0.5,
  FLOOR_BOUNCE = 0.4,
  CAT_BOUNCE = 0.55;
/** 바닥에서 이보다 느려지면 멈춘 것으로 친다(m/s) */
const REST_SPEED = 0.25;
/** 방의 옆 끝(m) — 여기까지 굴러가면 멈춘다 */
const SIDE_LIMIT = 4.2;

/** 뭉치의 상태: 나는 중 · 통에 들어감 · 바닥에 닿음(더는 골이 아니다) · 멈춤 */
export type BallState = "air" | "in" | "down" | "rest";

/** 종이 뭉치 하나 */
export interface Ball {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  state: BallState;
  /** 던진 뒤 지난 시간(초) */
  time: number;
  /** 테두리·벽에 닿은 횟수 */
  rims: number;
  walls: number;
  /** 테두리 높이를 지날 때 통 한가운데에서 떨어져 있던 거리(m). 아직이면 null */
  passedAt: number | null;
}

/** 휴지통의 지금 자리 */
export interface Target {
  x: number;
  z: number;
  /** 통 바닥의 높이(m) — 로봇청소기 위에 있으면 뜬다 */
  floor: number;
  /** 고양이가 들어앉아 입구를 막고 있나 */
  isBlocked: boolean;
  /** 통의 너비 배수(1 = 보통). 같은 자리에서 여러 번 흘리면 통이 넓어진다 */
  wide: number;
}

/** 걸음마다 일어난 일 */
export type FlightEvent = "rim" | "side" | "wall" | "cat" | "goal" | "floor";

/** 뭉치를 한 걸음(FLIGHT_STEP) 옮기고 일어난 일을 events 에 담는다. wind: 옆바람의 가속(m/s², +는 오른쪽) */
export function stepBall(ball: Ball, target: Target | null, wind: number, events: FlightEvent[]) {
  if (ball.state === "in" || ball.state === "rest") return;
  const dt = FLIGHT_STEP;
  const isGrounded = ball.y <= BALL_RADIUS + 0.005 && Math.abs(ball.vy) < 0.4;
  // 바닥을 구르는 종이는 바람을 덜 탄다
  const push = isGrounded ? wind * 0.25 : wind;
  const lost = -DRAG * dt,
    keep = Math.exp(lost);
  ball.vx = (ball.vx + push * dt) * keep;
  ball.vy = (ball.vy - GRAVITY * dt) * keep;
  ball.vz *= keep;
  const wasY = ball.y;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  ball.time += dt;
  const isIn = target !== null && meetBin(ball, target, wasY, events);
  if (!isIn) meetRoom(ball, events);
}

/** 테두리의 높이(m) */
export function rimHeight(target: Target): number {
  return target.floor + BIN_HEIGHT;
}

/** 갓 던진 뭉치 */
export function createBall(x: number, y: number, z: number): Ball {
  return { x, y, z, vx: 0, vy: 0, vz: 0, state: "air", time: 0, rims: 0, walls: 0, passedAt: null };
}

/* ─── 내부 ─────────────────────────── */

// 휴지통과 만나기: 고양이 → 골 → 테두리 → 옆구리 차례로 본다. 들어갔으면 true
function meetBin(ball: Ball, target: Target, wasY: number, events: FlightEvent[]): boolean {
  const top = rimHeight(target);
  const dx = ball.x - target.x,
    dz = ball.z - target.z,
    away = Math.hypot(dx, dz);
  if (target.isBlocked && bounceOffCat(ball, target, top)) {
    events.push("cat");
    return false;
  }
  const isFalling = ball.vy < 0;
  if (ball.passedAt === null && isFalling && wasY >= top && ball.y < top) ball.passedAt = away;
  const canScore = ball.state === "air" && !target.isBlocked;
  const mouth = RIM_RADIUS * target.wide - 0.015;
  if (canScore && isFalling && ball.y < top - 0.02 && away < mouth) {
    ball.state = "in";
    events.push("goal");
    return true;
  }
  if (bounceOffRim(ball, target, top, away)) {
    events.push("rim");
    return false;
  }
  if (bounceOffSide(ball, target, top, away)) events.push("side");
  return false;
}

// 테두리는 가는 고리다. 고리에서 가장 가까운 점을 축으로 튕긴다 — 안쪽에 맞으면 안으로, 바깥에 맞으면 밖으로
function bounceOffRim(ball: Ball, target: Target, top: number, away: number): boolean {
  if (away < 0.0001) return false;
  const reach = away - RIM_RADIUS * target.wide,
    rise = ball.y - top,
    gap = Math.hypot(reach, rise);
  if (gap >= TOUCH_RADIUS || gap < 0.0001) return false;
  const outX = (ball.x - target.x) / away,
    outZ = (ball.z - target.z) / away;
  const nx = (outX * reach) / gap,
    ny = rise / gap,
    nz = (outZ * reach) / gap;
  const into = ball.vx * nx + ball.vy * ny + ball.vz * nz;
  if (into >= 0) return false;
  const kick = -(1 + RIM_BOUNCE) * into;
  ball.vx += kick * nx;
  ball.vy += kick * ny;
  ball.vz += kick * nz;
  const lift = TOUCH_RADIUS - gap;
  ball.x += nx * lift;
  ball.y += ny * lift;
  ball.z += nz * lift;
  ball.rims += 1;
  return true;
}

// 통의 옆구리: 아래로 갈수록 좁아지는 원통의 바깥
function bounceOffSide(ball: Ball, target: Target, top: number, away: number): boolean {
  if (ball.y >= top || ball.y < target.floor || away < 0.0001) return false;
  const height = (ball.y - target.floor) / BIN_HEIGHT,
    wall = (FOOT_RADIUS + (RIM_RADIUS - FOOT_RADIUS) * height) * target.wide,
    limit = wall + TOUCH_RADIUS;
  if (away >= limit || away < wall - TOUCH_RADIUS) return false;
  const nx = (ball.x - target.x) / away,
    nz = (ball.z - target.z) / away;
  const into = ball.vx * nx + ball.vz * nz;
  ball.x = target.x + nx * limit;
  ball.z = target.z + nz * limit;
  if (into >= 0) return false;
  const kick = -(1 + SIDE_BOUNCE) * into;
  ball.vx += kick * nx;
  ball.vz += kick * nz;
  return true;
}

// 통에 들어앉은 고양이의 머리: 맞으면 위로 통 튄다
function bounceOffCat(ball: Ball, target: Target, top: number): boolean {
  const dx = ball.x - target.x,
    dy = ball.y - (top + 0.08),
    dz = ball.z - target.z,
    gap = Math.hypot(dx, dy, dz),
    limit = CAT_RADIUS + TOUCH_RADIUS;
  if (gap >= limit || gap < 0.0001) return false;
  const nx = dx / gap,
    ny = dy / gap,
    nz = dz / gap;
  const into = ball.vx * nx + ball.vy * ny + ball.vz * nz;
  if (into >= 0) return false;
  const kick = -(1 + CAT_BOUNCE) * into;
  ball.vx += kick * nx;
  ball.vy += kick * ny + 0.6;
  ball.vz += kick * nz;
  const lift = limit - gap;
  ball.x += nx * lift;
  ball.y += ny * lift;
  ball.z += nz * lift;
  return true;
}

// 방과 만나기: 뒷벽에서 튀고, 바닥에 닿으면 더는 골이 아니다
function meetRoom(ball: Ball, events: FlightEvent[]) {
  const wall = WALL_Z + BALL_RADIUS;
  if (ball.z < wall && ball.vz < 0) {
    ball.z = wall;
    ball.vz *= -WALL_BOUNCE;
    ball.walls += 1;
    events.push("wall");
  }
  if (ball.y < BALL_RADIUS) {
    ball.y = BALL_RADIUS;
    if (ball.state === "air") {
      ball.state = "down";
      events.push("floor");
    }
    ball.vy = Math.abs(ball.vy) * FLOOR_BOUNCE;
    ball.vx *= 0.72;
    ball.vz *= 0.72;
    const speed = Math.hypot(ball.vx, ball.vy, ball.vz);
    if (speed < REST_SPEED) ball.state = "rest";
  }
  if (Math.abs(ball.x) > SIDE_LIMIT || ball.z > 1.5) ball.state = "rest";
}
