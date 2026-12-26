// 줄이 겹쳤는지 재는 셈. 줄은 두 구슬을 잇는 곧은 선이다

/** 판 위의 한 점(m) */
export interface Point {
  x: number;
  y: number;
}

/** 줄 하나: 잇는 두 구슬의 번호 */
export type Cord = readonly [number, number];

/** 스치기만 한 것은 겹친 것으로 치지 않는다(사람에게 유리하게) */
const TOUCH = 1e-7;

/** 선 ab 와 선 cd 가 서로를 가로지르나 */
export function isCrossing(a: Point, b: Point, c: Point, d: Point): boolean {
  const sideA = turn(c, d, a),
    sideB = turn(c, d, b),
    sideC = turn(a, b, c),
    sideD = turn(a, b, d);
  return isSplit(sideA, sideB) && isSplit(sideC, sideD);
}

/**
 * 겹친 줄을 표시하고(crossed 를 채운다) 겹친 쌍의 수를 돌려준다.
 * 같은 구슬에 묶인 두 줄은 겹칠 수 없다
 */
export function markCrossed(
  spots: readonly Point[],
  cords: readonly Cord[],
  crossed: boolean[],
): number {
  let pairs = 0;
  for (let i = 0; i < cords.length; i += 1) crossed[i] = false;
  for (let i = 0; i < cords.length; i += 1) {
    const [a, b] = cords[i];
    for (let j = i + 1; j < cords.length; j += 1) {
      const [c, d] = cords[j];
      if (a === c || a === d || b === c || b === d) continue;
      if (!isCrossing(spots[a], spots[b], spots[c], spots[d])) continue;
      crossed[i] = true;
      crossed[j] = true;
      pairs += 1;
    }
  }
  return pairs;
}

/** 겹친 쌍의 수만 센다 */
export function countCrossings(spots: readonly Point[], cords: readonly Cord[]): number {
  let pairs = 0;
  for (let i = 0; i < cords.length; i += 1) {
    const [a, b] = cords[i];
    for (let j = i + 1; j < cords.length; j += 1) {
      const [c, d] = cords[j];
      if (a === c || a === d || b === c || b === d) continue;
      if (isCrossing(spots[a], spots[b], spots[c], spots[d])) pairs += 1;
    }
  }
  return pairs;
}

/** 두 선이 만나는 점(가로지를 때만 쓴다)을 out 에 담는다 */
export function crossingPoint(a: Point, b: Point, c: Point, d: Point, out: Point): Point {
  const rx = b.x - a.x,
    ry = b.y - a.y,
    sx = d.x - c.x,
    sy = d.y - c.y;
  const span = rx * sy - ry * sx,
    along = ((c.x - a.x) * sy - (c.y - a.y) * sx) / span;
  out.x = a.x + rx * along;
  out.y = a.y + ry * along;
  return out;
}

/* ─── 내부 ─────────────────────────── */

// 선 ab 에서 볼 때 p 가 어느 쪽인가(+ 왼쪽, - 오른쪽)
function turn(a: Point, b: Point, p: Point): number {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}

function isSplit(one: number, other: number): boolean {
  return (one > TOUCH && other < -TOUCH) || (one < -TOUCH && other > TOUCH);
}
