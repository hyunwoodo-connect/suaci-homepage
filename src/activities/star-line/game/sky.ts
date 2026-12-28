import type { Line } from "./graph";
import { chances, isOneStroke, lineKey, oddStars } from "./graph";
import type { Rng } from "./rng";
import { pick, seeded } from "./rng";

// 별자리 하나를 짓는다. 실제 별자리를 옮기지 않고, 모눈 위를 '한 번에 걸어서' 만든다 — 걸어서 만든 모양은 늘 한 번에 그려진다.
// 판마다 선의 수·별의 수·홀수 별의 수·운(luck)이 같은 틀 안에 들게 해서 어떤 판이 유독 쉽지 않게 한다

/** 하늘의 한 점(별자리 단위 — 화면에서는 Game 이 px 로 바꾼다) */
export interface Point {
  x: number;
  y: number;
}

/** 별자리 하나 */
export interface Sky {
  stars: readonly Point[];
  lines: readonly Line[];
  /** 선마다 일방통행인가 — 참이면 그 선은 앞 별에서 뒤 별로만 간다 */
  oneWay: readonly boolean[];
  /** 첫 손을 댈 수 있는 별 */
  starts: readonly number[];
}

/** 몇 번째 별자리가 어떤 모양이어야 하나 */
export interface StageSpec {
  /** 선의 수 */
  lines: number;
  /** 별의 수 */
  stars: number;
  /** 홀수 별의 수: 0 이면 어디서 시작해도 되고, 2 면 그 둘 중 하나에서 시작해야 한다 */
  odd: 0 | 2;
  /** 일방통행 선의 수 */
  oneWay: number;
  /** 배우는 별자리인가 — 손을 떼도 그은 선이 남고, 틀릴 일이 없다 */
  isForgiving: boolean;
  /** 시작할 별을 처음부터 알려 주나 */
  isHinted: boolean;
  /** 하늘이 도는 빠르기(도/초, 음수는 반대쪽) */
  spin: number;
  /** 운의 범위: 아무렇게나 그어 끝까지 갈 확률이 이 안에 든다 */
  luck: readonly [number, number];
}

/**
 * 한 판의 여덟 별자리. 굴곡: 1·2 는 배우는 별자리(틀릴 일이 없다), 3 부터 막히면 처음부터,
 * 4 부터 일방통행 선이 나오고, 5 부터 시작 별을 스스로 찾고, 7·8 은 하늘이 돈다.
 * 운은 5 부터 0.25 아래 — 갈림길을 아무렇게나 고르면 넷에 셋은 막힌다(모눈 걷기만으로는 0.4 아래가 안 나와 일방통행을 넣었다)
 */
export const STAGES: readonly StageSpec[] = [
  {
    lines: 3,
    stars: 3,
    odd: 0,
    oneWay: 0,
    isForgiving: true,
    isHinted: true,
    spin: 0,
    luck: [1, 1],
  },
  {
    lines: 5,
    stars: 4,
    odd: 2,
    oneWay: 0,
    isForgiving: true,
    isHinted: true,
    spin: 0,
    luck: [1, 1],
  },
  {
    lines: 8,
    stars: 6,
    odd: 2,
    oneWay: 0,
    isForgiving: false,
    isHinted: true,
    spin: 0,
    luck: [0.5, 0.68],
  },
  {
    lines: 9,
    stars: 7,
    odd: 2,
    oneWay: 1,
    isForgiving: false,
    isHinted: true,
    spin: 0,
    luck: [0.28, 0.45],
  },
  {
    lines: 9,
    stars: 7,
    odd: 2,
    oneWay: 2,
    isForgiving: false,
    isHinted: false,
    spin: 0,
    luck: [0.12, 0.25],
  },
  {
    lines: 10,
    stars: 7,
    odd: 2,
    oneWay: 3,
    isForgiving: false,
    isHinted: false,
    spin: 0,
    luck: [0.1, 0.2],
  },
  {
    lines: 10,
    stars: 7,
    odd: 2,
    oneWay: 4,
    isForgiving: false,
    isHinted: false,
    spin: 8,
    luck: [0.08, 0.2],
  },
  {
    lines: 11,
    stars: 8,
    odd: 2,
    oneWay: 4,
    isForgiving: false,
    isHinted: false,
    spin: -11,
    luck: [0.08, 0.18],
  },
];

/** 손가락이 별에 닿았다고 치는 거리(별자리 단위) */
export const REACH = 0.3;
/** 선이 없는 별을 '건드렸다'고 치는 거리 — REACH 보다 좁다(스친 것은 봐주고 밟은 것만 잡는다) */
export const CORE = 0.18;
/** 별자리가 차지하는 원의 반지름(별자리 단위) — 화면은 이 원이 들어가게 잡는다. 도는 하늘도 이 원 안에서 돈다 */
export const SKY_RADIUS = 2.1;

/** 모눈의 칸 수(가로·세로) */
const GRID = 4;
/** 모눈에서 별이 흐트러지는 정도(칸) */
const JITTER = 0.14;
/** 선 하나의 가장 긴 길이(칸) */
const MAX_LENGTH = 2.4;
/** 선과, 그 선에 닿지 않은 별 사이에 둘 틈(칸) — 선을 따라가다 엉뚱한 별을 건드리지 않게 */
const CLEARANCE = 0.46;
/** 한 별에서 나가는 두 선 사이의 가장 좁은 각(라디안) — 겹쳐 보이지 않게 */
const MIN_ANGLE = 0.42;
/** 작은 별자리는 이만큼까지 키운다 */
const MAX_ZOOM = 1.7;
/** 한 별자리를 지어 보는 횟수 — 넘으면 늘 지어지는 씨앗(SAFE_SEED)으로 짓는다 */
const TRIES = 6000;
/** 어느 틀이든 TRIES 안에 지어지는 씨앗(sky.test 가 지킨다) */
const SAFE_SEED = 7;

/** 틀에 맞는 별자리를 하나 짓는다 */
export function drawSky(spec: StageSpec, rng: Rng): Sky {
  const safe = seeded(SAFE_SEED),
    made = attempt(spec, rng) ?? attempt(spec, safe);
  if (!made) throw new Error("star-line: 별자리를 짓지 못했다");
  return made;
}

/** 틀에 맞는 별자리인가(테스트와 짓는 쪽이 같은 자로 잰다) */
export function fits(sky: Sky, spec: StageSpec): boolean {
  const { stars, lines, oneWay } = sky;
  if (stars.length !== spec.stars || lines.length !== spec.lines) return false;
  if (oneWay.filter(Boolean).length !== spec.oneWay) return false;
  if (oddStars(stars.length, lines).length !== spec.odd) return false;
  if (!isOneStroke(stars.length, lines, oneWay)) return false;
  const chance = skyLuck(sky),
    [low, high] = spec.luck;
  return chance >= low - 1e-9 && chance <= high + 1e-9;
}

/** 이 별자리의 운: 맞는 별에서 시작해 갈 수 있는 선을 아무거나 골라 끝까지 갈 확률 */
export function skyLuck(sky: Sky): number {
  const open = chances(sky.stars.length, sky.lines, sky.oneWay).filter((chance) => chance > 0);
  if (open.length === 0) return 0;
  return open.reduce((acc, chance) => acc + chance, 0) / open.length;
}

/** 점 p 에서 선분 a–b 까지의 거리 */
export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const t = nearestAlong(p, a, b),
    x = a.x + (b.x - a.x) * t,
    y = a.y + (b.y - a.y) * t,
    dx = p.x - x,
    dy = p.y - y;
  return Math.hypot(dx, dy);
}

/* ─── 내부 ─────────────────────────── */

function attempt(spec: StageSpec, rng: Rng): Sky | null {
  for (let i = 0; i < TRIES; i += 1) {
    const walked = walk(spec, rng);
    if (!walked) continue;
    // 싼 것부터 거른다: 보기에 헷갈리는 모양과 홀수 별의 수를 먼저 보고, 운은 남은 것만 잰다
    const stars = frame(walked.points),
      { lines } = walked;
    if (!isTidy(stars, lines) || oddStars(stars.length, lines).length !== spec.odd) continue;
    const oneWay = pickOneWay(spec, rng),
      open = chances(stars.length, lines, oneWay),
      starts = open.flatMap((chance, star) => (chance > 0 ? [star] : [])),
      sky = { stars, lines, oneWay, starts };
    if (fits(sky, spec)) return sky;
  }
  return null;
}

// 모눈의 점 위를 선의 수만큼 걷는다. 지나간 선은 다시 안 밟는다
function walk(spec: StageSpec, rng: Rng): { points: Point[]; lines: Line[] } | null {
  const grid = scatter(rng);
  const first = pick(grid, rng);
  const points = [first],
    lines: Line[] = [],
    used = new Set<string>();
  let at = 0;
  for (let step = 0; step < spec.lines; step += 1) {
    const left = spec.lines - step,
      missing = spec.stars - points.length;
    // 남은 걸음보다 모자란 별이 많으면 못 채운다
    if (missing > left) return null;
    const isNewOnly = missing === left;
    const here = points[at];
    const options = grid.filter((spot) => {
      const index = points.indexOf(spot);
      const isNew = index === -1;
      if (isNew ? missing === 0 : isNewOnly || index === at) return false;
      const key = lineKey(at, index);
      if (!isNew && used.has(key)) return false;
      const dx = spot.x - here.x,
        dy = spot.y - here.y;
      return Math.hypot(dx, dy) <= MAX_LENGTH;
    });
    if (options.length === 0) return null;
    const next = pick(options, rng);
    let index = points.indexOf(next);
    if (index === -1) index = points.push(next) - 1;
    const key = lineKey(at, index);
    used.add(key);
    lines.push([at, index]);
    at = index;
  }
  return { points, lines };
}

// 걸은 방향 그대로 일방통행을 건다 — 걸은 길이 곧 답이라 늘 그려진다
function pickOneWay(spec: StageSpec, rng: Rng): boolean[] {
  const oneWay = new Array<boolean>(spec.lines).fill(false);
  for (let left = spec.oneWay; left > 0;) {
    const scaled = rng() * spec.lines,
      index = Math.floor(scaled);
    if (oneWay[index]) continue;
    oneWay[index] = true;
    left -= 1;
  }
  return oneWay;
}

function scatter(rng: Rng): Point[] {
  const spots: Point[] = [];
  for (let row = 0; row < GRID; row += 1)
    for (let column = 0; column < GRID; column += 1) {
      const dx = (rng() * 2 - 1) * JITTER,
        dy = (rng() * 2 - 1) * JITTER;
      const spot = { x: column + dx, y: row + dy };
      spots.push(spot);
    }
  return spots;
}

// 가운데로 옮기고, 작으면 키운다(가운데에서 가장 먼 별이 SKY_RADIUS 를 넘지 않게)
function frame(points: readonly Point[]): Point[] {
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  const midX = (Math.min(...xs) + Math.max(...xs)) / 2,
    midY = (Math.min(...ys) + Math.max(...ys)) / 2;
  const farthest = Math.max(...points.map((p) => Math.hypot(p.x - midX, p.y - midY)));
  const fit = SKY_RADIUS / farthest,
    zoom = Math.min(MAX_ZOOM, fit);
  return points.map((p) => ({ x: (p.x - midX) * zoom, y: (p.y - midY) * zoom }));
}

// 보기에 헷갈리지 않나: 선이 남의 별을 스치지 않고, 한 별에서 나가는 선끼리 너무 붙지 않는다
function isTidy(stars: readonly Point[], lines: readonly Line[]): boolean {
  for (const [a, b] of lines) {
    const isGrazing = stars.some((star, index) => {
      if (index === a || index === b) return false;
      return distanceToSegment(star, stars[a], stars[b]) < CLEARANCE;
    });
    if (isGrazing) return false;
  }
  return stars.every((star, index) => {
    const angles = lines
      .filter(([a, b]) => a === index || b === index)
      .map(([a, b]) => {
        const other = stars[a === index ? b : a];
        const dy = other.y - star.y,
          dx = other.x - star.x;
        return Math.atan2(dy, dx);
      })
      .sort((p, q) => p - q);
    return angles.every((angle, k) => {
      const next = angles[(k + 1) % angles.length];
      const gap = k + 1 < angles.length ? next - angle : next + Math.PI * 2 - angle;
      return angles.length < 2 || gap >= MIN_ANGLE;
    });
  });
}

function nearestAlong(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) return 0;
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq;
  if (t < 0) return 0;
  return t > 1 ? 1 : t;
}
