import { FLOORS } from "../goal";

// 엘리베이터 고장의 규칙(그림을 모른다). 몸은 저절로 튀어 오르고, 손은 좌우만 정한다.
// 디딜 것은 내려올 때만 받쳐 준다. 가운데를 밟으면 더 높이 뛴다. 떨어져도 끝나지 않는다 — 아래의 것이 받아 준다

/** 디딜 것: 베란다 난간의 이불 · 에어컨 실외기 · 빨랫줄의 수건(한 번 밟으면 떨어진다) · 좌우로 다니는 곤돌라 · 매트리스(아주 높이) · 층을 가로지르는 처마 · 우리 집 */
export type StepKind = "quilt" | "unit" | "towel" | "lift" | "spring" | "ledge" | "home";

/** 디딜 것 하나. x 는 가운데, y 는 윗면(m) */
export interface Step {
  kind: StepKind;
  x: number;
  y: number;
  /** 반폭(m) */
  half: number;
  /** 곤돌라가 오가는 반폭(m)·빠르기·처음 자리 */
  sway: number;
  pace: number;
  phase: number;
}

/** 이번 틱에 일어난 일 */
export type Happening =
  | { type: "bounce"; step: number; isPerfect: boolean; combo: number; drop: number }
  | { type: "miss"; step: number }
  | { type: "stage"; stage: number }
  | { type: "home" };

/** 벽의 반폭(m) — 몸은 이 안에서만 움직인다 */
export const HALF = 1.5;
/** 디딜 것 사이(m): 보통으로 뛰어 닿고, 위의 것 밑에 선 몸이 닿지 않는다 */
const GAP = 1.7;
/** 디딜 것이 윗면에서 아래로 늘어지는 가장 긴 길이(m) — 그림이 이것을 지킨다 */
export const HANG = 0.5;
/** 몸의 키(m) */
export const BODY = 1.1;
/** 한 층의 높이(m) */
export const FLOOR = 2.38;
/** 우리 집 높이(m) */
export const HOME_Y = FLOORS * FLOOR;
/** 떨어지는 빠르기(m/s²) */
export const GRAVITY = 11;
/** 뛰는 높이(m): 보통 · 가운데를 밟았을 때(한 칸을 건너뛴다) · 매트리스 · 힘없이(위 칸에 닿지 않는다) */
export const HOP = { plain: 2, perfect: 3.62, spring: 5.4, weak: 1.3 } as const;
/** 요즘(SETTLE 초쯤)의 빠르기가 이보다(m/s) 빠르게 지나가며 밟으면 힘없이 뛴다 — 마구 흔들어서는 오르지 못한다 */
const RUSH = 3,
  SETTLE = 0.4;
/** 가운데로 치는 반폭(m) */
export const CENTER = 0.15;
/** 몸이 좌우로 가는 가장 빠른 빠르기(m/s) · 발이 걸치는 여유(m) */
const RUN = 3.6,
  TOE = 0.1;
/** 판이 바뀌는 층: 곤돌라와 수건이 나오는 데 · 바람이 부는 데 · 디딜 것이 모두 움직이는 데 */
export const STAGES = [18, 38, 50] as const;
/** 수건이 다시 걸리기까지(초) */
const TOWEL_BACK = 2.5;
/** 바람: 가장 센 빠르기(m/s)와 한 번 부는 박자(초) */
const WIND = { power: 0.8, period: 5.2 } as const;
/** 층을 가로지르는 처마가 있는 층마다의 간격 */
const LEDGE_EVERY = 5;
const WIDTH: Record<StepKind, number> = {
  quilt: 0.5,
  unit: 0.36,
  towel: 0.42,
  lift: 0.46,
  spring: 0.46,
  ledge: HALF + 0.4,
  home: HALF + 0.4,
};

/** 판마다의 폭: 위로 갈수록 디딜 데가 좁다 */
const SLIM = [1, 0.9, 0.82, 0.86] as const;

/** 그 높이(m)는 몇 층인가(1층부터) */
export function floorOf(y: number): number {
  const floors = y / FLOOR + 0.02,
    passed = Math.floor(floors);
  const floor = Math.max(0, passed);
  return Math.min(FLOORS, floor);
}

/** 그 높이의 판(0 · 1 · 2 · 3) */
export function stageOf(y: number): number {
  const at = floorOf(y);
  return STAGES.filter((from) => at >= from).length;
}

/** 시간(초)마다의 디딜 것의 가운데 x */
export function stepX(step: Step, time: number): number {
  if (step.sway === 0) return step.x;
  const angle = time * step.pace + step.phase;
  return step.x + Math.sin(angle) * step.sway;
}

/** 건물 하나의 디딜 것들을 아래에서 위로 놓는다. rng: 0..1 */
export function buildSteps(rng: () => number): Step[] {
  const steps: Step[] = [place("ledge", 0, 0)],
    flights = FLOORS / LEDGE_EVERY,
    tall = FLOOR * LEDGE_EVERY,
    fits = tall / GAP,
    count = Math.round(fits),
    gap = tall / count;
  let x = 0,
    sinceSpring = 0;
  for (let flight = 0; flight < flights; flight += 1) {
    const from = flight * tall;
    for (let nth = 1; nth < count; nth += 1) {
      const y = from + nth * gap,
        stage = stageOf(y);
      x = nextX(x, rng);
      const isFirst = steps.length < 4,
        kind = isFirst ? "quilt" : pickKind(stage, sinceSpring, rng),
        step = place(kind, x, y);
      sinceSpring = kind === "spring" ? 0 : sinceSpring + 1;
      if (kind === "lift" || stage === 3) sway(step, rng);
      steps.push(step);
    }
    const isTop = flight === flights - 1;
    const kind = isTop ? "home" : "ledge",
      top = from + tall,
      wide = place(kind, 0, top);
    steps.push(wide);
  }
  return steps;
}

/** 한 판의 상태 */
export class Climb {
  readonly steps: Step[];
  x = 0;
  y = 0;
  vy = 0;
  time = 0;
  combo = 0;
  bestCombo = 0;
  misses = 0;
  isHome = false;
  /** 지금까지 오른 가장 높은 데(m) */
  peak = 0;
  /** 수건마다 다시 걸리는 때(초) */
  readonly goneUntil: number[];
  private last = 0;
  private best = 0;
  private stage = 0;
  private launchedFrom = 0;
  /** 손이 마지막으로 움직인 때(초)와 그때 가려던 자리 · 옆으로 가는 빠르기의 요즘 평균(m/s) */
  private steeredAt = 0;
  /** 새 칸에 마지막으로 오른 때(초). 그 뒤로 손이 움직인 적이 없으면 힘없이 뛴다 — 놓아두면 오르지 못한다 */
  private climbedAt = -1;
  private lastAim = 0;
  private speed = 0;

  constructor(rng: () => number) {
    this.steps = buildSteps(rng);
    this.goneUntil = this.steps.map(() => 0);
    this.vy = speedFor(HOP.plain);
  }

  /** 지금 부는 바람(m/s, 오른쪽이 +). 가려는 자리를 민다 — 손이 맞서 끌어야 한다 */
  get wind(): number {
    if (this.stage < 2) return 0;
    const beat = (this.time * Math.PI * 2) / WIND.period,
      swing = Math.sin(beat),
      // 잠깐씩만 세게 분다
      strong = Math.abs(swing) - 0.35,
      gust = Math.sign(swing) * Math.max(0, strong);
    return gust * WIND.power;
  }

  /** 디딜 것 i 가 지금 있나 */
  isThere(i: number): boolean {
    return this.time >= this.goneUntil[i];
  }

  /** dt 초만큼 간다. aim: 가려는 x(m) */
  advance(dt: number, aim: number): Happening[] {
    if (this.isHome) return [];
    const events: Happening[] = [];
    this.time += dt;
    this.watch(dt, aim);
    const reach = RUN * dt,
      capped = Math.min(HALF, aim),
      wanted = Math.max(-HALF, capped) - this.x,
      ahead = Math.min(reach, wanted),
      moved = Math.max(-reach, ahead);
    this.x += moved;
    const pace = Math.abs(moved) / dt,
      part = dt / SETTLE,
      share = Math.min(1, part);
    this.speed += (pace - this.speed) * share;
    const before = this.y;
    this.vy -= GRAVITY * dt;
    this.y += this.vy * dt;
    this.peak = Math.max(this.peak, this.y);
    if (this.vy < 0) {
      const hit = this.landing(before);
      if (hit >= 0) this.bounce(hit, events);
    }
    return events;
  }

  /* ─── 내부 ─────────────────────────── */

  // 이번 틱에 지나친 디딜 것 가운데 발이 걸치는 가장 높은 것. 없으면 -1
  private landing(before: number): number {
    for (let i = this.steps.length - 1; i >= 0; i -= 1) {
      const step = this.steps[i];
      if (step.y > before || step.y < this.y || !this.isThere(i)) continue;
      const middle = stepX(step, this.time),
        away = this.x - middle,
        off = Math.abs(away);
      if (off <= step.half + TOE) return i;
    }
    return -1;
  }

  // 바람에 흘러간 것 말고 손이 움직였나
  private watch(dt: number, aim: number) {
    const drifted = this.lastAim + this.wind * dt,
      capped = Math.min(HALF, drifted),
      still = Math.max(-HALF, capped),
      steered = aim - still,
      moved = Math.abs(steered);
    if (moved > 0.002) this.steeredAt = this.time;
    this.lastAim = aim;
  }

  private bounce(at: number, events: Happening[]) {
    const step = this.steps[at],
      fallen = this.peak - step.y,
      drop = Math.max(0, fallen);
    this.y = step.y;
    if (step.kind === "home") {
      this.isHome = true;
      this.vy = 0;
      events.push({ type: "home" });
      return;
    }
    // 이미 오른 데보다 두 칸 넘게 내려왔으면 놓친 것이다
    if (at < this.best - 1 && at < this.last) {
      this.misses += 1;
      events.push({ type: "miss", step: at });
    }
    // 같은 것을 또 밟으면 가운데여도 높이 뛰지 않는다 — 가만히 있는 손이 오르지 못한다
    const middle = stepX(step, this.time),
      away = this.x - middle,
      off = Math.abs(away),
      isWide = step.kind === "ledge",
      isWeak = this.steeredAt <= this.climbedAt || this.speed > RUSH,
      isPerfect = !isWeak && !isWide && at > this.last && off <= CENTER;
    this.combo = isPerfect ? this.combo + 1 : 0;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    if (step.kind === "towel") this.goneUntil[at] = this.time + TOWEL_BACK;
    const plain = isPerfect ? HOP.perfect : HOP.plain,
      high = step.kind === "spring" ? HOP.spring : plain,
      hop = isWeak ? HOP.weak : high;
    this.vy = speedFor(hop);
    this.launchedFrom = step.y;
    this.peak = step.y;
    this.last = at;
    if (at > this.best) this.climbedAt = this.time;
    this.best = Math.max(this.best, at);
    events.push({ type: "bounce", step: at, isPerfect, combo: this.combo, drop });
    const stage = stageOf(this.launchedFrom);
    if (stage > this.stage) {
      this.stage = stage;
      events.push({ type: "stage", stage });
    }
  }
}

/* ─── 내부 ─────────────────────────── */

function speedFor(hop: number): number {
  const squared = 2 * GRAVITY * hop;
  return Math.sqrt(squared);
}

function place(kind: StepKind, x: number, y: number): Step {
  const isWide = kind === "ledge" || kind === "home",
    slim = isWide ? 1 : SLIM[stageOf(y)];
  return { kind, x, y, half: WIDTH[kind] * slim, sway: 0, pace: 0, phase: 0 };
}

// 다음 디딜 것은 바로 위에 겹치지 않는다: 늘 옆으로 비켜서 손이 움직여야 오른다
function nextX(x: number, rng: () => number): number {
  const room = HALF - 0.5,
    far = 0.85 + rng() * 0.45,
    isRight = x < -0.35 || (x <= 0.35 && rng() < 0.5),
    wanted = isRight ? x + far : x - far;
  const inside = Math.min(room, wanted);
  return Math.max(-room, inside);
}

// 벽을 벗어나지 않게 오간다
function sway(step: Step, rng: () => number) {
  const room = HALF - step.half,
    reach = Math.min(0.75, room),
    edge = room - reach,
    kept = Math.min(edge, step.x);
  step.sway = reach;
  step.x = Math.max(-edge, kept);
  step.pace = 1.15 + rng() * 0.5;
  step.phase = rng() * Math.PI * 2;
}

function pickKind(stage: number, sinceSpring: number, rng: () => number): StepKind {
  const roll = rng();
  if (sinceSpring > 9 && roll < 0.3) return "spring";
  if (stage === 0) return roll < 0.7 ? "quilt" : "unit";
  if (stage === 1) {
    if (roll < 0.34) return "lift";
    if (roll < 0.62) return "towel";
    return roll < 0.84 ? "quilt" : "unit";
  }
  if (stage === 3) return roll < 0.6 ? "lift" : "towel";
  if (roll < 0.32) return "lift";
  if (roll < 0.66) return "towel";
  return roll < 0.92 ? "unit" : "quilt";
}
