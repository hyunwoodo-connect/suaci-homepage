import type { Rng } from "./rng";
import type { Shape } from "./shapes";
import { SHAPES } from "./shapes";
import type { Arena, Point } from "./view";
import { gap, gapToLine } from "./view";

// 한 별자리가 뜬 하늘: 별의 자리와 긋는 순서, 그리고 방해 — 지나가는 비행기 불빛, 별을 가리는 구름, 살살 흐르는 별,
// 고양이가 툭 쳐서 자리를 옮기는 별.
// 무엇이 언제 나오는지(굴곡)는 STAGES 가 정한다. 모든 자리는 '지금'을 넣으면 나오는 식이라 판정과 그림이 같은 값을 본다

/** 굴곡 한 단: 벌이 있나(없으면 엉뚱한 별을 건드려도, 손을 떼도 괜찮다) · 비행기 · 구름 · 별이 흐르는 폭 · 별똥별이 오나 */
export interface Stage {
  isFree: boolean;
  /** 다음 별을 몇 개씩 잠깐 비춰 주나(0 이면 이을 별이 내내 숨 쉰다) */
  peek: number;
  planes: number;
  clouds: number;
  drift: number;
  hasComets: boolean;
  /** 고양이가 별 하나를 툭 쳐서 옮기나 */
  hasCat: boolean;
  /** 별똥별이 비처럼 오나 */
  isShower: boolean;
}

const EASY = { hasCat: false, isShower: false };
/** 여덟 별자리의 굴곡: 배우는 둘 → 본 차례를 외워 잇는다 → 비행기 → 구름 → 흐르는 별 → 고양이의 장난 → 별똥별 비 */
export const STAGES: readonly Stage[] = [
  { isFree: true, peek: 0, planes: 0, clouds: 0, drift: 0, hasComets: false, ...EASY },
  { isFree: true, peek: 0, planes: 0, clouds: 0, drift: 0, hasComets: false, ...EASY },
  { isFree: false, peek: 2, planes: 0, clouds: 0, drift: 0, hasComets: true, ...EASY },
  { isFree: false, peek: 2, planes: 1, clouds: 0, drift: 0, hasComets: true, ...EASY },
  { isFree: false, peek: 3, planes: 1, clouds: 1, drift: 0, hasComets: true, ...EASY },
  { isFree: false, peek: 3, planes: 1, clouds: 0, drift: 0.03, hasComets: true, ...EASY },
  {
    isFree: false,
    peek: 3,
    planes: 1,
    clouds: 1,
    drift: 0,
    hasComets: true,
    hasCat: true,
    isShower: false,
  },
  {
    isFree: false,
    peek: 3,
    planes: 2,
    clouds: 1,
    drift: 0.03,
    hasComets: true,
    hasCat: false,
    isShower: true,
  },
];

/** 고양이가 쳐서 옮겨 가는 별: from 에서 to 로 at(ms)부터 SWAT_MS 동안 미끄러진다 */
export interface Move {
  star: number;
  from: Point;
  to: Point;
  at: number;
}

/** 지나가는 비행기 불빛: from 에서 to 로 period(ms) 마다 한 번 건너간다 */
export interface Plane {
  from: Point;
  to: Point;
  period: number;
  offset: number;
}

/** 흘러가는 구름: 높이 y 에서 옆으로. rx·ry 는 반지름, dir 은 가는 쪽(1 = 오른쪽) */
export interface Cloud {
  y: number;
  rx: number;
  ry: number;
  period: number;
  offset: number;
  dir: 1 | -1;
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
  planes: Plane[];
  clouds: Cloud[];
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
/** 비행기: 빠르기(단위/ms) · 긋는 자리 밖으로 나가 있는 거리 · 별에서 이만큼은 떨어져 난다 */
const PLANE_SPEED = 0.00017,
  PLANE_OUTSIDE = 0.18,
  PLANE_CLEAR = 0.12;
/** 구름: 빠르기(단위/ms) · 반지름 */
const CLOUD_SPEED = 0.00008,
  CLOUD_RX = 0.24,
  CLOUD_RY = 0.12;
/** 구름의 테두리는 성겨서, 가운데 이만큼(반지름의 비율) 안에 든 별만 가려진 것으로 친다 */
const CLOUD_CORE = 0.8;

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

/** 별자리를 하늘에 띄운다: 좌우를 뒤집거나 살짝 돌려 판마다 다르게, 그 단의 방해를 얹는다 */
export function buildSky(shape: Shape, stage: Stage, arena: Arena, rng: Rng): Sky {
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
    planes: [],
    clouds: [],
    arena,
    move: null,
  };
  for (let i = 0; i < stage.planes; i += 1) {
    const plane = routePlane(sky, rng);
    if (plane) sky.planes.push(plane);
  }
  for (let i = 0; i < stage.clouds; i += 1) {
    const cloud = floatCloud(sky, i, rng);
    sky.clouds.push(cloud);
  }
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

/** 고양이가 별 하나를 툭 친다: 다른 별·비행기 길·긋는 길에서 떨어진 새 자리로 옮긴다. 자리를 못 찾으면 false */
export function swatStar(sky: Sky, node: number, now: number, rng: Rng): boolean {
  const { arena, path, stars } = sky,
    star = path[node],
    from = stars[star],
    before = stars[path[node - 1]],
    after = node + 1 < path.length ? stars[path[node + 1]] : null,
    edge = 0.12,
    clear = PLANE_CLEAR + sky.stage.drift;
  for (let attempt = 0; attempt < 300; attempt += 1) {
    const to = {
      x: edge + rng() * (arena.w - edge * 2),
      y: edge + rng() * (arena.h - edge * 2),
    };
    if (gap(to, from) < SWAT_FAR) continue;
    if (stars.some((other, i) => i !== star && gap(other, to) < SWAT_APART)) continue;
    if (sky.planes.some((plane) => gapToLine(to, plane.from, plane.to) < clear)) continue;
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

/** 지금 비행기의 자리 */
export function planeAt(plane: Plane, now: number): Point {
  const along = ((now + plane.offset) % plane.period) / plane.period,
    { from, to } = plane;
  return { x: from.x + (to.x - from.x) * along, y: from.y + (to.y - from.y) * along };
}

/** 지금 구름의 가운데 */
export function cloudAt(cloud: Cloud, arena: Arena, now: number): Point {
  const along = ((now + cloud.offset) % cloud.period) / cloud.period,
    span = arena.w + cloud.rx * 2,
    run = cloud.dir > 0 ? along : 1 - along;
  return { x: -cloud.rx + span * run, y: cloud.y };
}

/** 지금 그 별이 구름에 가려 있나(가려도 이을 수는 있다 — 어디 있었는지 기억하는 손이 빠르다) */
export function isHidden(sky: Sky, index: number, now: number): boolean {
  const star = starAt(sky, index, now);
  return sky.clouds.some((cloud) => {
    const center = cloudAt(cloud, sky.arena, now),
      dx = (star.x - center.x) / (cloud.rx * CLOUD_CORE),
      dy = (star.y - center.y) / (cloud.ry * CLOUD_CORE);
    return dx * dx + dy * dy < 1;
  });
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

// 비행기의 길: 긋는 자리를 가로지르되 어느 별에서도 떨어져 난다(별 위에 앉으면 이을 수가 없다). 못 찾으면 안 띄운다
function routePlane(sky: Sky, rng: Rng): Plane | null {
  const { stars } = sky,
    clear = PLANE_CLEAR + sky.stage.drift;
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const from = edgePoint(sky.arena, rng),
      to = edgePoint(sky.arena, rng),
      length = gap(from, to);
    // 한 귀퉁이만 스치고 나가는 길은 방해가 못 된다
    if (length < sky.arena.w) continue;
    if (stars.some((star) => gapToLine(star, from, to) < clear)) continue;
    const period = length / PLANE_SPEED;
    return { from, to, period, offset: rng() * period };
  }
  return null;
}

// 긋는 자리를 조금 벗어난 테두리 위의 한 점
function edgePoint(arena: Arena, rng: Rng): Point {
  const pick = rng() * 4,
    side = Math.floor(pick),
    along = rng(),
    x = -PLANE_OUTSIDE + (arena.w + PLANE_OUTSIDE * 2) * along,
    y = -PLANE_OUTSIDE + (arena.h + PLANE_OUTSIDE * 2) * along;
  if (side === 0) return { x, y: -PLANE_OUTSIDE };
  if (side === 1) return { x, y: arena.h + PLANE_OUTSIDE };
  if (side === 2) return { x: -PLANE_OUTSIDE, y };
  return { x: arena.w + PLANE_OUTSIDE, y };
}

// 구름 하나: 별이 있는 높이를 지나가게 띄운다(둘이면 위아래로 나눠서)
function floatCloud(sky: Sky, index: number, rng: Rng): Cloud {
  const { arena } = sky,
    band = arena.h / 2,
    y = arena.h * 0.18 + band * index + rng() * band * 0.5,
    span = arena.w + CLOUD_RX * 2,
    period = span / CLOUD_SPEED;
  const dir = rng() < 0.5 ? 1 : -1;
  return { y, rx: CLOUD_RX, ry: CLOUD_RY, period, offset: rng() * period, dir };
}
