import type { Hideout } from "./round";
import { SIT_NUDGES } from "./round";

// 양말이 놓이는 자리(러그 위, m). 판정의 자리 번호를 방 안의 점으로 옮긴다 — 판정도 화면도 고양이도 자리는 여기서만 얻는다.
// 러그 한가운데는 내가 엉덩이로 밀고 다니는 길이라 비워 두고, 양말은 그 길 양옆에 두 줄씩 흩어 둔다 — 어느 양말이든 길에서 손을 뻗으면 닿는다.
// 반듯한 줄이 아니라 바구니에서 쏟아 놓은 듯 비뚤게 둔다. 번호가 작을수록 화면 아래(엄지)에 가깝다

/** 양말 한 장의 자리와 놓인 각(라디안, 위에서 본 돌림) */
export interface Spot {
  x: number;
  z: number;
  turn: number;
}

/** 바닥의 한 점 */
export interface FloorPoint {
  x: number;
  z: number;
}

/** 한 줄의 칸 수(길 왼쪽에 둘, 오른쪽에 둘) */
const COLUMNS = 4;
/** 맨 앞줄(z)·줄 사이·길에서 안쪽 칸과 바깥 칸까지: 눕힌 화면은 옆이 넓어 더 벌린다 */
const TALL = { frontZ: 2.3, stepZ: 0.68, inner: 0.5, outer: 0.96 },
  WIDE = { frontZ: 1.5, stepZ: 0.56, inner: 0.62, outer: 1.24 };
/** 칸 안에서 비뚤어지는 폭(m)과 돌아가는 폭(라디안) */
const JITTER = 0.03,
  TILT = 0.5;
/** 내가 다니는 길: 맨 뒤(처음 앉는 자리)와 맨 앞(z), 길에서 옆으로 나갈 수 있는 폭 */
export const AISLE = { backZ: -0.62, frontZ: 2.1, side: 0.16 } as const;
/** 앉은 자리에서 손이 닿는 거리(m) — 이보다 먼 양말은 엉덩이로 다가간다 */
export const ARM_REACH = 0.58;
/** 다 밀려난 고양이가 양말에서 떨어진 거리(m) — 몸의 반과 뭉치의 반을 더한 것보다 멀다 */
const SHOVED = 0.54;
/** 침대 밑과 바구니 속: 없어진 한 짝이 빼꼼 보이는 자리(x·높이·z) */
export const NOOKS: Record<Exclude<Hideout, "cat">, readonly [number, number, number]> = {
  bed: [-0.62, 0, -1.3],
  basket: [-0.98, 0.62, -0.98],
};

/** 그 자리 번호의 자리. isWide: 눕힌 화면 */
export function spotOf(cell: number, isWide: boolean): Spot {
  const pile = isWide ? WIDE : TALL,
    rows = cell / COLUMNS,
    row = Math.floor(rows),
    column = cell % COLUMNS,
    side = column < COLUMNS / 2 ? -1 : 1,
    isOuter = column === 0 || column === COLUMNS - 1,
    away = isOuter ? pile.outer : pile.inner,
    x = side * away + wobble(cell, 1) * JITTER,
    z = pile.frontZ - row * pile.stepZ + wobble(cell, 2) * JITTER;
  return { x, z, turn: wobble(cell, 3) * TILT };
}

/** 그 양말을 손으로 짚으려면 내가 앉을 자리: 길을 따라 그 줄까지 가고, 먼 칸이면 그쪽으로 조금 나간다 */
export function seatFor(spot: FloorPoint): FloorPoint {
  const beside = Math.abs(spot.x) - ARM_REACH,
    past = Math.max(0, beside),
    out = Math.min(AISLE.side, past),
    row = spot.z - 0.12,
    behind = Math.max(AISLE.backZ, row),
    along = Math.min(AISLE.frontZ, behind);
  return { x: Math.sign(spot.x) * out, z: along };
}

/** 양말(spot)을 깔고 앉은 고양이의 자리. left: 더 쳐야 하는 수 — 다 남았으면 양말 바로 위고, 맞을 때마다 뒤로 밀려나 양말이 드러난다 */
export function perchOf(spot: FloorPoint, left: number): FloorPoint {
  const capped = Math.min(SIT_NUDGES, left),
    still = Math.max(0, capped),
    hits = SIT_NUDGES - still,
    pushed = (hits / SIT_NUDGES) * SHOVED;
  return { x: spot.x, z: spot.z - pushed };
}

/* ─── 내부 ─────────────────────────── */

// 자리마다 늘 같은 -1..1 의 값(판마다 자리가 달라 보이지 않게 씨앗은 번호뿐이다)
function wobble(cell: number, salt: number): number {
  const seed = cell * 12.9898 + salt * 78.233,
    wave = Math.sin(seed) * 43758.5453;
  return (wave - Math.floor(wave)) * 2 - 1;
}
