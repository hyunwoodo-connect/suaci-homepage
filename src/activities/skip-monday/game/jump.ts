import type { Day, Spot } from "./course";
import { centreOf, halfOf, stepOf } from "./course";

// 한 번의 뜀: 모은 시간이 거리가 되고, 닿을 자리와 그 자리에 칸이 있는지를 뛰는 순간에 정한다

/** 이보다 짧게 누르면(초) 제자리에서 폴짝 뛴다 — 실수로 톡 친 것이 떨어지는 일이 되지 않게 */
export const HOP_HOLD = 0.1;
/** 이만큼 모으면(초) 다 모인 것이다 */
export const FULL_HOLD = 2.55;
/** 모은 시간 → 거리(m): 처음 거리 + 초당 거리, 다 모이면 그만 는다. 천천히 차야 좁은 칸도 맞출 틈이 넉넉하다 */
const FIRST_REACH = 0.3,
  REACH_RATE = 2.4;
/** 떠 있는 시간(초): 바탕 + m 당 */
const AIR_BASE = 0.6,
  AIR_PER_M = 0.045,
  HOP_AIR = 0.32;
/** 솟는 높이(m): 바탕 + m 당 */
const RISE_BASE = 0.95,
  RISE_PER_M = 0.16,
  HOP_RISE = 0.35;
/** 발이 칸 밖으로 이만큼(m) 나가도 선 것으로 친다(발바닥의 반) */
export const TOE = 0.07;
/** 칸 가까이로 뛰면 어긋난 만큼의 이 비율을 가운데로 당겨 준다 */
const PULL = 0.2,
  PULL_REACH = 0.16;
/** 떨어질 때 몸이 칸을 뚫지 않게 벽에서 떼는 거리(m) */
const BODY = 0.34;

/** 한 번의 뜀 */
export interface Jump {
  from: Spot;
  to: Spot;
  seconds: number;
  rise: number;
  isAuto: boolean;
  /** 닿는 칸의 차례(제자리면 지금 칸). 닿을 칸이 없으면 null */
  landsOn: number | null;
  /** 닿으려던 칸의 차례 */
  aimedAt: number;
}

/** 뛰는 데 필요한 판의 상태 */
interface Ground {
  readonly days: Day[];
  at: number;
  pos: Spot;
  time: number;
}

/** 모은 시간(초)으로 갈 거리(m) */
export function reachOf(hold: number): number {
  if (hold < HOP_HOLD) return 0;
  return FIRST_REACH + REACH_RATE * Math.min(hold, FULL_HOLD);
}

/** 그 거리(m)를 가려면 모을 시간(초) */
export function holdFor(reach: number): number {
  return (reach - FIRST_REACH) / REACH_RATE;
}

/** 그 거리를 뛰면 떠 있는 시간(초) */
export function airTime(reach: number): number {
  return reach === 0 ? HOP_AIR : AIR_BASE + AIR_PER_M * reach;
}

/** 모은 시간으로 다음 칸 쪽으로 뛴다 */
export function aimJump(ground: Ground, hold: number): Jump {
  const { days, at, pos, time } = ground;
  const wanted = reachOf(hold);
  const from = { x: pos.x, z: pos.z };
  if (wanted === 0) {
    return {
      from,
      to: from,
      seconds: HOP_AIR,
      rise: HOP_RISE,
      isAuto: false,
      landsOn: at,
      aimedAt: at,
    };
  }
  const seconds = airTime(wanted),
    rise = RISE_BASE + RISE_PER_M * wanted,
    when = time + seconds;
  const { way } = days[at + 1],
    step = stepOf(way);
  // 바로 다음 칸과, 같은 줄에 있으면 그다음 칸(월요일 너머의 화요일)까지 본다
  const here = placeOn(ground, at, when);
  const targets = [at + 1, at + 2]
    .filter((i) => isInLine(days, at, i))
    .map((i) => placeOn(ground, i, when));
  const near = targets.find((t) => Math.abs(wanted - t.along) <= t.half + PULL_REACH);
  const reach = near ? wanted + (near.along - wanted) * PULL : wanted;
  const landed = [here, ...targets].find((t) => Math.abs(reach - t.along) <= t.half + TOE);
  const aimed = near ?? closest(targets, reach);
  const spot = landed ? reach : besideAll([here, ...targets], reach);
  // 옆으로 어긋나 있던 만큼은 뛰는 동안 다음 칸의 줄로 맞춘다(제자리에 도로 닿으면 그대로)
  const isHere = landed?.index === at;
  const side = isHere ? 0 : aimed.side;
  const to = {
    x: pos.x + step.x * spot - step.z * side,
    z: pos.z + step.z * spot + step.x * side,
  };
  return {
    from,
    to,
    seconds,
    rise,
    isAuto: false,
    landsOn: landed?.index ?? null,
    aimedAt: aimed.index,
  };
}

/** 다음 칸 한가운데로 저절로 뛴다(연차·공휴일) */
export function autoJump(ground: Ground): Jump {
  const { days, at, pos, time } = ground;
  const next = days[at + 1];
  const dx = next.x - pos.x,
    dz = next.z - pos.z,
    away = Math.hypot(dx, dz);
  const seconds = airTime(away),
    rise = RISE_BASE + RISE_PER_M * away + 0.2;
  const when = time + seconds,
    to = centreOf(next, when);
  const from = { x: pos.x, z: pos.z };
  return { from, to, seconds, rise, isAuto: true, landsOn: at + 1, aimedAt: at + 1 };
}

/* ─── 내부 ─────────────────────────── */

/** 뛰는 사람이 본 칸: 앞으로 얼마(along)·옆으로 얼마(side) 떨어져 있고 반이 얼마인가 */
interface Place {
  index: number;
  along: number;
  side: number;
  half: number;
}

function placeOn({ days, at, pos }: Ground, index: number, when: number): Place {
  const { way } = days[at + 1],
    step = stepOf(way);
  const centre = centreOf(days[index], when);
  const dx = centre.x - pos.x,
    dz = centre.z - pos.z;
  return {
    index,
    along: dx * step.x + dz * step.z,
    side: dz * step.x - dx * step.z,
    half: halfOf(days[index], when),
  };
}

function isInLine(days: readonly Day[], at: number, index: number): boolean {
  return index === at + 1 || days[index].way === days[at + 1].way;
}

function closest(places: readonly Place[], reach: number): Place {
  const offOf = (p: Place) => Math.abs(p.along - reach);
  return places.reduce((best, p) => (offOf(p) < offOf(best) ? p : best));
}

// 칸 바로 곁에 떨어지면 벽을 뚫고 내려간다 — 가까운 쪽 바깥으로 밀어낸다
function besideAll(places: readonly Place[], reach: number): number {
  const wall = places.find((p) => Math.abs(reach - p.along) < p.half + BODY);
  if (!wall) return reach;
  const out = wall.half + BODY;
  return reach < wall.along ? wall.along - out : wall.along + out;
}
