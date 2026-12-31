import type { Rng } from "@/lib/game-kit/random";

import type { Shape } from "./shapes";
import { SHAPES } from "./shapes";
import type { Arena, Point } from "./view";
import { gap, gapToLine } from "./view";

// 한 별자리가 뜬 하늘: 별의 자리와 긋는 순서, 그리고 하늘을 지나가는 것들 — 구름고래, 비행기, 구름, 풍선, 별똥별.
// 지나가는 것은 늘 같은 길을 같은 빠르기로 건너갔다가 쉬고 다시 온다. 그은 선에 닿으면 그 선을 끊는다(판정은 round).
// 길은 긋는 순서의 뒤쪽 선을 건넌다 — 별자리가 뜨면 앞의 선은 바로 그을 수 있고, 뒤쪽 선 앞에서 '저것이 빠질 때'를 본다.
// 무엇이 언제 나오는지(굴곡)는 STAGES 가 정한다. 모든 자리는 '지금'을 넣으면 나오는 식이라 판정과 그림이 같은 값을 본다

/** 지나가는 것의 종류 */
export type PasserKind = "whale" | "plane" | "cloud" | "balloon" | "meteor";

/** 굴곡 한 단: 벌이 있나(없으면 엉뚱한 별을 건드려도 괜찮다) · 지나가는 것들 · 별이 흐르는 폭 · 고양이 */
export interface Stage {
  isFree: boolean;
  passers: readonly PasserKind[];
  /** 같은 길로 하나가 지나가고 다음 것이 지나가기까지(ms) — 그 사이가 긋는 틈이다 */
  beat: number;
  drift: number;
  /** 고양이가 별 하나를 툭 쳐서 옮기나 */
  hasCat: boolean;
}

/** 여덟 별자리의 굴곡: 배우는 하나 → 느린 고래 → 느린 고래 → 비행기 → 고래와 풍선 → 흐르는 별 사이로 비행기와 구름 → 고래와 고양이의 장난 → 별똥별 두 줄 */
export const STAGES: readonly Stage[] = [
  { isFree: true, passers: [], beat: 0, drift: 0, hasCat: false },
  { isFree: false, passers: ["whale"], beat: 4500, drift: 0, hasCat: false },
  { isFree: false, passers: ["balloon"], beat: 3900, drift: 0, hasCat: false },
  { isFree: false, passers: ["plane"], beat: 3600, drift: 0.015, hasCat: false },
  {
    isFree: false,
    passers: ["whale", "balloon"],
    beat: 3900,
    drift: 0,
    hasCat: false,
  },
  {
    isFree: false,
    passers: ["plane", "cloud"],
    beat: 3700,
    drift: 0.02,
    hasCat: false,
  },
  {
    isFree: false,
    passers: ["whale"],
    beat: 3500,
    drift: 0,
    hasCat: true,
  },
  {
    isFree: false,
    passers: ["meteor", "meteor"],
    beat: 3300,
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

/** 지나가는 것 하나: from 에서 to 로 crossMs 동안 건너가고, rest 만큼 쉬었다가 다시 온다. r 은 선을 끊는 반지름 */
export interface Passer {
  kind: PasserKind;
  from: Point;
  to: Point;
  r: number;
  /** 처음 떠나는 때(ms) */
  departAt: number;
  crossMs: number;
  rest: number;
  /** 이 길이 건너는 선들(긋는 순서로, 0 부터) */
  crossed: readonly number[];
  /** 떠나서 긋는 자리에 들어서기까지 · 건너는 맨 앞의 선을 한창 덮고 있기까지(ms) */
  entersMs: number;
  overMs: number;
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
  plane: { r: 0.075, speed: 0.0005 },
  meteor: { r: 0.06, speed: 0.0009 },
};
/** 긋는 자리 밖으로 나가 있는 거리 — 가장자리에서 들어오는 것이 먼저 보인다 */
const OUTSIDE = 0.3;
/** 새 별자리가 뜨고 떠나기까지(ms) — 판정이 긋는 손의 빠르기를 보고 다시 맞춘다(cueLane) */
const FIRST_DEPART = 500;
/** 같은 별자리에서 여러 번 끊긴 손을 봐줄 때: 끊는 반지름은 이 배로 줄고, 건너가고 쉬는 박자는 이 배로 늘어진다 */
const EASE_R = 0.6,
  EASE_SLOW = 1.6;
/** 한 길로 줄지어 가는 수는 이만큼까지 */
export const TRAIN_MOST = 3;
/** 두 길이 이만큼은 떨어져 난다 */
const LANE_APART = 0.24;
/** 한 선을 이보다 오래(ms) 덮는 길은 안 쓴다 · 그것을 재는 간격(단위) */
const LINGER_MS = 600,
  LINGER_STEP = 0.02;
/** 길을 고를 때: 해 보는 수 · 긋는 순서의 맨 뒤 몇 선 가운데서 지나갈 선을 고르나 */
const LANE_TRIES = 400,
  LANE_BACK = 3;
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
  for (const kind of stage.passers) {
    const lead = routePasser(sky, kind, rng),
      // 같은 길로 줄지어 간다: 그 단의 박자마다 하나씩 지나가게 수를 맞춘다
      beats = lead.crossMs / stage.beat,
      wanted = Math.ceil(beats),
      copies = Math.min(TRAIN_MOST, wanted),
      whole = copies * stage.beat,
      lap = Math.max(lead.crossMs, whole),
      first = now + FIRST_DEPART;
    timeLane(sky, lead);
    for (let i = 0; i < copies; i += 1)
      sky.passers.push({
        ...lead,
        departAt: first + (i * lap) / copies,
        rest: lap - lead.crossMs,
      });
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

/** 한 길로 줄지어 가는 것들의 맨 앞(길마다 하나) */
export function laneLeads(sky: Sky): Passer[] {
  return sky.passers.filter((passer, index, all) => {
    const lead = all.findIndex((other) => other.from === passer.from);
    return lead === index;
  });
}

/** 그 길의 줄이 아직 긋는 자리에 안 들어섰으면, 맨 앞의 것이 건너는 첫 선을 overAt 에 한창 덮고 있게 출발을 맞춘다.
 *  이미 들어섰으면(별똥별은 길을 비추기 시작했으면) 그대로 둔다 — 보이는 것이 자리를 건너뛰지 않는다.
 *  isOpening: 별자리가 막 떴다 — 하늘이 통째로 바뀌는 순간이라, 빠른 손에 맞추려면 이미 들어와 있는 채로 떠도 된다 */
export function cueLane(sky: Sky, lead: Passer, overAt: number, now: number, isOpening = false) {
  const head = lead.kind === "meteor" ? -WARN_MS : lead.entersMs;
  if (!isOpening && now >= lead.departAt + head) return;
  const wanted = overAt - lead.overMs,
    soonest = isOpening ? wanted : now - head,
    shift = Math.max(wanted, soonest) - lead.departAt;
  for (const passer of sky.passers) if (passer.from === lead.from) passer.departAt += shift;
}

/** 같은 별자리에서 여러 번 끊긴 손을 봐준다: 지나가는 것이 작아지고 느려진다(지금 있는 자리에서 그대로 느려진다) */
export function easeSky(sky: Sky, now: number) {
  for (const passer of sky.passers) {
    const since = now - passer.departAt,
      lap = since < 0 ? 0 : since % lapOf(passer),
      due = passerDue(passer, now),
      isCrossing = since >= 0 && lap <= passer.crossMs,
      along = isCrossing ? lap / passer.crossMs : 0;
    passer.r *= EASE_R;
    passer.crossMs *= EASE_SLOW;
    passer.rest *= EASE_SLOW;
    passer.departAt = isCrossing ? now - along * passer.crossMs : now + due * EASE_SLOW;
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
  return passer.crossMs + passer.rest;
}

// 지나가는 길: 긋는 순서의 뒤쪽 선 위의 한 점을 지나, 되도록 그 선부터 건너게(앞의 선은 안 건드리게) 잡는다.
// 먼저 난 길과는 떨어져서, 다른 선부터 건너게. 고래·비행기·구름은 옆으로, 풍선은 아래에서 위로, 별똥별은 위에서 비스듬히
function routePasser(sky: Sky, kind: PasserKind, rng: Rng): Passer {
  const { path, stars } = sky,
    spec = PASSERS[kind],
    lines = path.length - 1,
    taken = sky.passers.flatMap((other) => other.crossed);
  let lane = { from: { x: 0, y: 0 }, to: { x: 0, y: 0 }, crossed: [] as number[] },
    best = -Infinity;
  for (let attempt = 0; attempt < LANE_TRIES; attempt += 1) {
    const rear = Math.min(LANE_BACK, lines),
      roll = rng() * rear,
      back = Math.floor(roll),
      line = lines - 1 - back,
      a = stars[path[line]],
      b = stars[path[line + 1]],
      t = 0.2 + rng() * 0.75,
      anchor = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t },
      angle = headingFor(kind, rng),
      dir = { x: Math.cos(angle), y: Math.sin(angle) },
      from = edgeFrom(sky.arena, anchor, { x: -dir.x, y: -dir.y }),
      to = edgeFrom(sky.arena, anchor, dir),
      middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 },
      isCrowded = sky.passers.some((other) => {
        const center = { x: (other.from.x + other.to.x) / 2, y: (other.from.y + other.to.y) / 2 };
        return gap(center, middle) < LANE_APART;
      });
    const crossed = isCrowded ? [] : linesCrossed(sky, from, to, spec.r),
      first = crossed.length > 0 ? crossed[0] : -1,
      // 먼저 난 길이 건너는 선은 피한다 — 한 선에는 한 줄만 지나가야 틈이 난다
      isShared = crossed.some((line) => taken.includes(line)),
      score = isShared ? first - lines : first;
    if (score <= best || lingers(sky, from, to, spec.r, spec.speed)) continue;
    best = score;
    lane = { from, to, crossed };
  }
  const { from, to } = lane,
    crossMs = gap(from, to) / spec.speed;
  return {
    kind,
    from,
    to,
    r: spec.r,
    departAt: 0,
    crossMs,
    rest: 0,
    crossed: lane.crossed,
    entersMs: 0,
    overMs: 0,
  };
}

// 가는 쪽(라디안, y 는 아래로): 풍선은 위로, 별똥별은 비스듬히 아래로, 그 밖에는 옆으로(조금 기울어서)
function headingFor(kind: PasserKind, rng: Rng): number {
  const side = rng() < 0.5 ? 1 : -1,
    roll = rng();
  if (kind === "balloon") return -Math.PI / 2 + (roll - 0.5) * 1.6;
  if (kind === "meteor") return Math.PI / 2 + side * (0.2 + roll * 0.9);
  const tilt = (roll - 0.5) * 2.2;
  return side > 0 ? tilt : Math.PI + tilt;
}

// 그 점에서 그쪽으로 곧게 가서 긋는 자리 밖(OUTSIDE)에 닿는 곳
function edgeFrom(arena: Arena, at: Point, dir: Point): Point {
  const farX = dir.x > 0 ? arena.w + OUTSIDE - at.x : at.x + OUTSIDE,
    farY = dir.y > 0 ? arena.h + OUTSIDE - at.y : at.y + OUTSIDE,
    alongX = Math.abs(dir.x) < 1e-6 ? Infinity : farX / Math.abs(dir.x),
    alongY = Math.abs(dir.y) < 1e-6 ? Infinity : farY / Math.abs(dir.y),
    far = Math.min(alongX, alongY);
  return { x: at.x + dir.x * far, y: at.y + dir.y * far };
}

// 그 길이 어느 선 하나를 너무 오래 덮나(선을 따라 나란히 가는 길) — 그런 길은 틈이 안 난다
function lingers(sky: Sky, from: Point, to: Point, reach: number, speed: number): boolean {
  const { path, stars } = sky,
    length = gap(from, to),
    steps = length / LINGER_STEP,
    pieces = Math.ceil(steps);
  for (let i = 1; i < path.length; i += 1) {
    const a = stars[path[i - 1]],
      b = stars[path[i]];
    let covered = 0;
    for (let piece = 0; piece <= pieces; piece += 1) {
      const t = piece / pieces,
        at = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
      if (gapToLine(at, a, b) < reach) covered += 1;
    }
    if ((covered * LINGER_STEP) / speed > LINGER_MS) return true;
  }
  return false;
}

// 그 길을 가는 것이 언제(ms, 떠난 때부터) 긋는 자리에 들어서고, 맨 앞의 선을 언제 덮나(덮기 시작한 때와 빠져나간 때의 가운데)
function timeLane(sky: Sky, passer: Passer) {
  const { path, stars, arena } = sky,
    [first] = passer.crossed,
    step = 20;
  let leaves = 0,
    hits = passer.crossMs,
    enters = passer.crossMs;
  for (let ms = 0; ms <= passer.crossMs; ms += step) {
    const along = ms / passer.crossMs,
      at = {
        x: passer.from.x + (passer.to.x - passer.from.x) * along,
        y: passer.from.y + (passer.to.y - passer.from.y) * along,
      },
      isAcross = at.x > -passer.r && at.x < arena.w + passer.r,
      isInside = isAcross && at.y > -passer.r && at.y < arena.h + passer.r;
    if (isInside) enters = Math.min(enters, ms);
    if (first === undefined) continue;
    const a = stars[path[first]],
      b = stars[path[first + 1]];
    if (gapToLine(at, a, b) >= passer.r) continue;
    hits = Math.min(hits, ms);
    leaves = ms;
  }
  passer.entersMs = enters;
  passer.overMs = (Math.min(hits, leaves) + leaves) / 2;
}

// 그 길이 건너는 선들(긋는 순서로, 0 부터)
function linesCrossed(sky: Sky, from: Point, to: Point, reach: number): number[] {
  const { path, stars } = sky,
    crossed: number[] = [];
  for (let i = 1; i < path.length; i += 1) {
    const a = stars[path[i - 1]],
      b = stars[path[i]];
    for (let step = 0; step <= 6; step += 1) {
      const t = step / 6,
        at = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      if (gapToLine(at, from, to) >= reach) continue;
      const line = i - 1;
      crossed.push(line);
      break;
    }
  }
  return crossed;
}
