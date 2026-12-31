import type * as THREE from "three";

// 품에 붙는 자리: 허리 튜브 둘레의 앞·왼옆·오른옆. 인형을 바깥에서 튜브로 밀어 처음 닿는 데에 둔다 —
// 그래서 어떤 인형이든 튜브에 닿아 있고, 옆 인형과는 각도로 떨어져 있다. 단위는 m, 원점은 허리다

/** 몸의 크기 */
export const SIZE = 1.15;
/** 허리 튜브의 반지름과 굵기(몸의 크기를 곱하기 전) */
export const TUBE = { ring: 0.25, thick: 0.085 } as const;
/** 몸을 매단 끈의 자리(m, 허리에서 옆으로) — 머리카락보다 넓다 */
export const CORD = 0.5;
/** 옆자리가 앞에서 돌아간 각 · 옆 인형이 고개를 돌린 각(rad) */
export const BESIDE = 1.03,
  TURN = 0.62;
/** 앞에 붙은 인형의 머리끝이 올라가는 끝(m) — 턱 아래다 */
export const CHIN = 0.2;
/** 옆에 붙은 인형의 가운데 높이(m): 튜브가 머리와 배 사이에 걸친다 */
const ASTRIDE = 0.02;
/** 폭신하게 눌린 깊이(m) */
const PRESS = 0.03;

/** 붙는 자리: 허리에서 잰 가운데와 고개를 돌린 각 */
export interface Hug {
  x: number;
  y: number;
  z: number;
  turn: number;
}

/** 허리에서 잰 점이 튜브의 겉에서 떨어진 거리(m). 속이면 - */
export function gapToTube(x: number, y: number, z: number): number {
  const around = Math.hypot(x, z) - TUBE.ring * SIZE;
  return Math.hypot(around, y) - TUBE.thick * SIZE;
}

/** 인형이 붙는 자리. side: 0 앞, -1·1 옆 */
export function hugOf(geometry: THREE.BufferGeometry, side: -1 | 0 | 1): Hug {
  const spots = geometry.getAttribute("position"),
    angle = side * BESIDE,
    turn = side * TURN,
    sin = Math.sin(turn),
    cos = Math.cos(turn),
    outX = Math.sin(angle),
    outZ = Math.cos(angle);
  let top = 0;
  for (let i = 0; i < spots.count; i += 1) {
    const high = spots.getY(i);
    top = Math.max(top, high);
  }
  const under = CHIN - top,
    y = side === 0 ? Math.min(-0.05, under) : ASTRIDE;
  // 이 거리에서 튜브에 가장 가까운 점까지
  const gapAt = (far: number) => {
    let least = 9;
    for (let i = 0; i < spots.count; i += 1) {
      const px = spots.getX(i),
        pz = spots.getZ(i),
        x = outX * far + px * cos + pz * sin,
        z = outZ * far - px * sin + pz * cos,
        high = y + spots.getY(i),
        gap = gapToTube(x, high, z);
      least = Math.min(least, gap);
    }
    return least;
  };
  let near = 0.35,
    far = 1.1;
  for (let i = 0; i < 14; i += 1) {
    const middle = (near + far) / 2;
    if (gapAt(middle) > -PRESS) far = middle;
    else near = middle;
  }
  return { x: outX * far, y, z: outZ * far, turn };
}

/** 품은 차례대로 앉는 자리: 0 앞 · 1 통에서 먼 옆 · 2 통 쪽 옆. 큰 것은 늘 앞에 붙는다 */
export function seatsOf(held: readonly { kind: string }[]): number[] {
  const big = held.findIndex(({ kind }) => kind === "big" || kind === "king"),
    front = Math.max(0, big);
  let next = 1;
  return held.map((_, i) => (i === front ? 0 : next++));
}
