import type { Rng } from "./rng";
import type { Shape } from "./shapes";
import { SHAPES } from "./shapes";
import type { Arena, Point } from "./view";
import { gap, gapToLine } from "./view";

// 한 별자리가 뜬 하늘: 별의 자리와 긋는 순서, 그리고 하늘을 지나가는 것들 — 구름고래, 비행기, 구름, 풍선, 별똥별.
// 지나가는 것은 늘 같은 길을 같은 빠르기로 건너갔다가 쉬고 다시 온다. 그은 선에 닿으면 그 선을 끊는다(판정은 round).
// 무엇이 언제 나오는지(굴곡)는 STAGES 가 정한다. 모든 자리는 '지금'을 넣으면 나오는 식이라 판정과 그림이 같은 값을 본다

/** 지나가는 것의 종류 */
export type PasserKind = "whale" | "plane" | "cloud" | "balloon" | "meteor";

/** 굴곡 한 단: 벌이 있나(없으면 엉뚱한 별을 건드려도 괜찮다) · 지나가는 것들 · 별이 흐르는 폭 · 고양이 */
export interface Stage {
  isFree: boolean;
  passers: readonly PasserKind[];
  /** 지나가는 것들이 다 건너간 뒤 하늘이 비는 시간(ms) — 이 틈에 긋는다 */
  calm: number;
  /** 지나가는 길이 긋는 순서의 뒤쪽 선만 건너나 — 끊겨도 앞의 선들은 남는다(처음 만나는 단들) */
  isGentle: boolean;
  drift: number;
  /** 고양이가 별 하나를 툭 쳐서 옮기나 */
  hasCat: boolean;
}

/** 여덟 별자리의 굴곡: 배우는 둘 → 느린 고래 → 비행기 → 고래와 풍선 → 흐르는 별 사이로 비행기와 구름 → 고양이의 장난 → 별똥별 */
export const STAGES: readonly Stage[] = [
  { isFree: true, passers: [], calm: 0, isGentle: false, drift: 0, hasCat: false },
  { isFree: true, passers: [], calm: 0, isGentle: false, drift: 0, hasCat: false },
  { isFree: false, passers: ["whale"], calm: 7000, isGentle: true, drift: 0, hasCat: false },
  { isFree: false, passers: ["plane"], calm: 6500, isGentle: true, drift: 0, hasCat: false },
  {
    isFree: false,
    passers: ["whale", "balloon"],
    calm: 6500,
    isGentle: true,
    drift: 0,
    hasCat: false,
  },
  {
    isFree: false,
    passers: ["plane", "cloud"],
    calm: 6000,
    isGentle: false,
    drift: 0.02,
    hasCat: false,
  },
  {
    isFree: false,
    passers: ["whale", "plane"],
    calm: 6000,
    isGentle: false,
    drift: 0,
    hasCat: true,
  },
  {
    isFree: false,
    passers: ["meteor", "meteor", "meteor"],
    calm: 5500,
    isGentle: false,
    drift: 0,
    hasCat: false,
  },
];

/** 고양이가 쳐서 옮겨 가는 별: from 에서 to 로 at(ms)부터 SWAT_MS 동안 미끄러진다 */
export interface Move {
  star: number;
  from: Point;
  to: Point;
  at: number;
}

/** 지나가는 것 하나: from 에서 to 로 crossMs 동안 건너가고, rest(+extra) 만큼 쉬었다가 다시 온다. r 은 선을 끊는 반지름 */
export interface Passer {
  kind: PasserKind;
  from: Point;
  to: Point;
  r: number;
  /** 처음 떠나는 때(ms) */
  departAt: number;
  crossMs: number;
  rest: number;
  /** 선을 끊고 나면 미안해서 더 쉬는 시간(ms) */
  extra: number;
}

/** 별자리 하나가 뜬 하늘 */
export interface Sky {
  shape: Shape;
  stage: Stage;
  /** 별이 쉬는 자리(별자리 단위) — 흐르는 별은 이 둘레를 돈다 */
  stars: Point[];
  /** 별마다 흐르는 박자의 어긋남(라디안) */
  phases: number[];
  path: readonly number[];
  passers: Passer[];
  arena: Arena;
  /** 고양이가 옮긴 별(없으면 null) */
  move: Move | null;
}

/** 별자리가 긋는 자리에서 차지하는 비율, 살짝 돌리는 폭(라디안) */
const FILL = 0.84,
  TURN = 0.1;
/** 네모는 짧은 변의 이 배까지만 늘인다 — 모양이 찌그러져 못 알아보지 않게 */
const STRETCH = 1.2;
/** 고양이가 친 별이 미끄러지는 시간(ms)과, 옮겨 갈 자리가 다른 별·긋는 길에서 떨어질 거리 */
export const SWAT_MS = 520;
const SWAT_APART = 0.2,
  SWAT_CLEAR = 0.13,
  SWAT_FAR = 0.22;
/** 별이 흐르는 빠르기(라디안/ms) */
const DRIFT_RATE = 0.0012;
/** 지나가는 것마다: 선을 끊는 반지름(단위) · 빠르기(단위/ms). 크고 느린 것부터 작고 빠른 것까지 */
export const PASSERS: Readonly<Record<PasserKind, { r: number; speed: number }>> = {
  whale: { r: 0.11, speed: 0.00045 },
  cloud: { r: 0.1, speed: 0.0004 },
  balloon: { r: 0.075, speed: 0.00045 },
  plane: { r: 0.065, speed: 0.0006 },
  meteor: { r: 0.05, speed: 0.0011 },
};
/** 긋는 자리 밖으로 나가 있는 거리 — 가장자리에서 들어오는 것이 먼저 보인다 */
const OUTSIDE = 0.3;
/** 새 별자리가 뜨고 첫 것이 떠나기까지(ms) · 둘째부터 늦어지는 폭 */
const FIRST_DEPART = 500,
  NEXT_DEPART = 900;
/** 두 길이 이만큼은 떨어져 난다 */
const LANE_APART = 0.24;
/** 별똥별이 곧 온다고 길을 미리 비추는 시간(ms) */
export const WARN_MS = 700;

/** 굴곡에서 index 번째(0 부터) 별자리의 단. 여덟을 넘으면(계속 놀 때) 뒤쪽 셋을 돈다 */
export function stageAt(index: number): Stage {
  if (index < STAGES.length) return STAGES[index];
  const loop = 3,
    back = (index - STAGES.length) % loop;
  return STAGES[STAGES.length - loop + back];
}

/** 한 판에 그릴 별자리의 순서: 배우는 둘, 가운데에서 셋, 뒤쪽 셋(그 안에서는 섞는다) */
export function lineUp(rng: Rng): Shape[] {
  const tier = (level: number) => SHAPES.filter((shape) => shape.tier === level);
  const [learning, plain, tricky] = [tier(0), tier(1), tier(2)];
  const easy = shuffle(learning, rng),
    middle = shuffle(plain, rng),
    hard = shuffle(tricky, rng);
  return [...easy.slice(0, 2), ...middle.slice(0, 3), ...hard.slice(0, 3)];
}

/** 계속 놀 때의 다음 별자리: 배우는 것만 빼고 아무거나 */
export function anyShape(rng: Rng): Shape {
  const pool = SHAPES.filter((shape) => shape.tier > 0),
    scaled = rng() * pool.length,
    index = Math.floor(scaled);
  return pool[index];
}

/** 별자리를 하늘에 띄운다: 좌우를 뒤집거나 살짝 돌려 판마다 다르게, 그 단의 지나가는 것들을 얹는다 */
export function buildSky(shape: Shape, stage: Stage, arena: Arena, rng: Rng, now = 0): Sky {
  const isFlipped = rng() < 0.5,
    turn = (rng() * 2 - 1) * TURN;
  const stars = shape.points.map((point) => place(point, arena, isFlipped, turn));
  const phases = stars.map(() => rng() * Math.PI * 2);
  const sky: Sky = {
    shape,
    stage,
    stars,
    phases,
    path: shape.path,
    passers: [],
    arena,
    move: null,
  };
  stage.passers.forEach((kind, slot) => {
    const passer = routePasser(sky, kind, rng);
    passer.departAt = now + FIRST_DEPART + slot * NEXT_DEPART;
    sky.passers.push(passer);
  });
  // 한 떼로 지나가고 다 같이 쉰다 — 떼가 지나간 뒤의 빈 하늘이 긋는 틈이다
  const ends = sky.passers.map((passer, slot) => slot * NEXT_DEPART + passer.crossMs),
    lap = Math.max(0, ...ends) + stage.calm;
  for (const passer of sky.passers) passer.rest = lap - passer.crossMs;
  return sky;
}

/** 지금 별 하나의 자리 */
export function starAt(sky: Sky, index: number, now: number): Point {
  const base = restAt(sky, index, now),
    amp = sky.stage.drift;
  if (amp === 0) return base;
  const angle = now * DRIFT_RATE + sky.phases[index];
  return { x: base.x + Math.cos(angle) * amp, y: base.y + Math.sin(angle) * amp };
}

/** 고양이가 별 하나를 툭 친다: 다른 별·긋는 길에서 떨어진 새 자리로 옮긴다. 자리를 못 찾으면 false */
export function swatStar(sky: Sky, node: number, now: number, rng: Rng): boolean {
  const { arena, path, stars } = sky,
    star = path[node],
    from = stars[star],
    before = stars[path[node - 1]],
    after = node + 1 < path.length ? stars[path[node + 1]] : null,
    edge = 0.12;
  for (let attempt = 0; attempt < 300; attempt += 1) {
    const to = {
      x: edge + rng() * (arena.w - edge * 2),
      y: edge + rng() * (arena.h - edge * 2),
    };
    if (gap(to, from) < SWAT_FAR) continue;
    if (stars.some((other, i) => i !== star && gap(other, to) < SWAT_APART)) continue;
    // 옮긴 뒤에도 긋는 길이 아직 안 이은 별을 스치지 않아야 한다
    const isGrazing = stars.some((other, i) => {
      const order = path.indexOf(i);
      if (i === star || order < node) return false;
      const near = gapToLine(other, before, to) < SWAT_CLEAR,
        far = after !== null && order !== node + 1 && gapToLine(other, to, after) < SWAT_CLEAR;
      return near || far;
    });
    if (isGrazing || isOnPath(sky, node, to)) continue;
    sky.move = { star, from: { ...from }, to, at: now };
    stars[star] = to;
    return true;
  }
  return false;
}

/** 지금 그것의 자리. 쉬는 중이면(아직 안 떠났거나 건너간 뒤) null */
export function passerAt(passer: Passer, now: number): Point | null {
  const since = now - passer.departAt;
  if (since < 0) return null;
  const lap = since % lapOf(passer);
  if (lap > passer.crossMs) return null;
  const along = lap / passer.crossMs,
    { from, to } = passer;
  return { x: from.x + (to.x - from.x) * along, y: from.y + (to.y - from.y) * along };
}

/** 다음에 떠나기까지 남은 시간(ms). 지금 건너가는 중이면 0 */
export function passerDue(passer: Passer, now: number): number {
  const since = now - passer.departAt;
  if (since < 0) return -since;
  const lap = since % lapOf(passer);
  return lap > passer.crossMs ? lapOf(passer) - lap : 0;
}

/** 선을 끊었다: 이번 떼가 건너가고 나면 다 같이 extra 만큼 더 쉰다 */
export function restLonger(sky: Sky, now: number, extra: number) {
  const [lead] = sky.passers,
    lap = lapOf(lead),
    since = now - lead.departAt,
    turns = since / lap,
    laps = Math.floor(turns),
    shift = Math.max(0, laps) * lap;
  // 모두 같은 박자로 돈다 — 맨 앞의 것에 맞춰 이번 떼의 출발로 다시 잡는다
  for (const passer of sky.passers) {
    passer.departAt += shift;
    passer.extra = extra;
  }
}

/* ─── 내부 ─────────────────────────── */

// 그 자리가 다른 선이 지나갈 길 위인가(옮겨 온 별이 아직 안 그은 길을 막으면 안 된다)
function isOnPath(sky: Sky, node: number, at: Point): boolean {
  const { path, stars } = sky;
  for (let i = 1; i < path.length; i += 1) {
    if (i === node || i - 1 === node) continue;
    const from = stars[path[i - 1]],
      to = stars[path[i]];
    if (gapToLine(at, from, to) < SWAT_CLEAR) return true;
  }
  return false;
}

// 별이 쉬는 자리: 고양이가 친 별은 새 자리로 미끄러지는 중일 수 있다
function restAt(sky: Sky, index: number, now: number): Point {
  const { move } = sky,
    base = sky.stars[index];
  if (!move || move.star !== index) return base;
  const along = (now - move.at) / SWAT_MS,
    ahead = Math.max(0, along),
    t = Math.min(1, ahead),
    smooth = t * t * (3 - 2 * t);
  return {
    x: move.from.x + (move.to.x - move.from.x) * smooth,
    y: move.from.y + (move.to.y - move.from.y) * smooth,
  };
}

function shuffle<T>(list: readonly T[], rng: Rng): T[] {
  const mixed = [...list];
  for (let i = mixed.length - 1; i > 0; i -= 1) {
    const scaled = rng() * (i + 1),
      j = Math.floor(scaled);
    [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
  }
  return mixed;
}

// 네모 안의 점을 긋는 자리의 한가운데에 놓는다
function place(point: Point, arena: Arena, isFlipped: boolean, turn: number): Point {
  const longW = arena.h * STRETCH,
    longH = arena.w * STRETCH,
    boxW = Math.min(arena.w, longW) * FILL,
    boxH = Math.min(arena.h, longH) * FILL;
  const side = isFlipped ? 1 - point.x : point.x,
    x = (side - 0.5) * boxW,
    y = (point.y - 0.5) * boxH;
  const cos = Math.cos(turn),
    sin = Math.sin(turn);
  return { x: arena.w / 2 + x * cos - y * sin, y: arena.h / 2 + x * sin + y * cos };
}

function lapOf(passer: Passer): number {
  return passer.crossMs + passer.rest + passer.extra;
}

// 지나가는 길: 별이 모인 데를 가로질러 선 하나는 건너고, 먼저 난 길과는 떨어져서. 풍선은 아래에서 위로, 별똥별은 위에서 비스듬히
function routePasser(sky: Sky, kind: PasserKind, rng: Rng): Passer {
  const { arena, stars } = sky,
    spec = PASSERS[kind],
    xs = stars.map((star) => star.x),
    ys = stars.map((star) => star.y),
    box = {
      left: Math.min(...xs),
      right: Math.max(...xs),
      top: Math.min(...ys),
      low: Math.max(...ys),
    };
  let from: Point = { x: 0, y: 0 },
    to: Point = from,
    lane = { from, to, first: -1 };
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const roll = rng(),
      lean = (rng() - 0.5) * 0.16,
      isBackward = rng() < 0.5;
    if (kind === "balloon") {
      const x = box.left + 0.05 + (box.right - box.left - 0.1) * roll;
      from = { x: x - lean, y: arena.h + OUTSIDE };
      to = { x: x + lean, y: -OUTSIDE };
    } else if (kind === "meteor") {
      const x = arena.w * roll,
        run = (0.35 + lean * 2) * (isBackward ? -1 : 1);
      from = { x: x - run, y: -OUTSIDE };
      to = { x: x + run, y: arena.h + OUTSIDE };
    } else {
      const y = box.top + 0.04 + (box.low - box.top - 0.08) * roll,
        left = { x: -OUTSIDE, y: y - lean },
        right = { x: arena.w + OUTSIDE, y: y + lean };
      from = isBackward ? right : left;
      to = isBackward ? left : right;
    }
    const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 },
      isCrowded = sky.passers.some((other) => {
        const center = { x: (other.from.x + other.to.x) / 2, y: (other.from.y + other.to.y) / 2 };
        return gap(center, middle) < LANE_APART;
      });
    const first = isCrowded ? -1 : firstCrossed(sky, from, to, spec.r);
    if (first > lane.first) lane = { from, to, first };
    // 순한 단은 가장 뒤쪽 선을 건너는 길을 끝까지 찾고, 그 밖에는 선을 건너는 첫 길로 정한다
    if (first >= 0 && !sky.stage.isGentle) break;
  }
  ({ from, to } = lane);
  const crossMs = gap(from, to) / spec.speed;
  return { kind, from, to, r: spec.r, departAt: 0, crossMs, rest: 0, extra: 0 };
}

// 그 길이 건너는 선 가운데 긋는 순서가 가장 앞선 것(0 부터). 하나도 안 건너면 -1
function firstCrossed(sky: Sky, from: Point, to: Point, reach: number): number {
  const { path, stars } = sky;
  for (let i = 1; i < path.length; i += 1) {
    const a = stars[path[i - 1]],
      b = stars[path[i]];
    for (let step = 0; step <= 6; step += 1) {
      const t = step / 6,
        at = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      if (gapToLine(at, from, to) < reach) return i - 1;
    }
  }
  return -1;
}
