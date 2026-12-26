// 알람이 솟는 자리: 창틀, 베개 뒤, 협탁, 이불 위, 침대 밑. 자리마다 숨은 곳(from)과 다 나온 곳(at)이 있다(m).
// 방의 크기도 여기 둔다 — 방을 짓는 코드와 자리가 어긋나지 않게

/** 침대: 매트리스 윗면의 높이, 반 너비, 머리맡과 발치의 z */
export const BED = { top: 0.66, half: 1.02, head: -1.72, foot: 1.5 } as const;
/** 뒷벽의 z 와 창(가운데 x·y, 너비·높이) */
export const WALL_Z = -2.08;
/** 창: 가운데 자리와 크기 */
export const WINDOW = { x: -0.5, y: 2.62, width: 1.62, height: 1.6 } as const;
/** 협탁: 가운데 x(왼쪽은 음수), z, 윗면 높이 */
export const TABLE = { x: 1.42, z: -1.5, top: 0.62 } as const;

type Point = readonly [x: number, y: number, z: number];

/** 솟는 자리 하나 */
export interface Spot {
  kind: "sill" | "pillow" | "table" | "blanket" | "under";
  /** 다 나온 자리(물건의 바닥) */
  at: Point;
  /** 숨어 있는 자리 */
  from: Point;
}

const onBlanket = (x: number, z: number): Spot => ({
  kind: "blanket",
  at: [x, BED.top + 0.13, z],
  from: [x, BED.top - 0.5, z],
});

/** 자리 모두. 이불 위의 자리는 도망가는 알람이 뛰어다니는 길이기도 하다 */
export const SPOTS: readonly Spot[] = [
  { kind: "sill", at: [-0.72, 1.86, -1.9], from: [-0.72, 1.3, -2.3] },
  { kind: "pillow", at: [-0.74, 0.98, -1.5], from: [-0.74, 0.35, -1.6] },
  { kind: "pillow", at: [0.74, 0.98, -1.5], from: [0.74, 0.35, -1.6] },
  { kind: "table", at: [-1.24, TABLE.top, -1.3], from: [-1.24, TABLE.top - 0.6, -1.62] },
  { kind: "table", at: [1.24, TABLE.top, -1.3], from: [1.24, TABLE.top - 0.6, -1.62] },
  onBlanket(-0.72, 0.02),
  onBlanket(0.72, 0.08),
  onBlanket(-0.66, 0.98),
  onBlanket(0.02, 0.8),
  onBlanket(0.68, 0.94),
  { kind: "under", at: [-0.66, 0, 1.98], from: [-0.66, 0, 1.2] },
  { kind: "under", at: [0.64, 0, 2.02], from: [0.62, 0, 1.2] },
];

/** 창틀의 자리 — 눕힌 폰에서는 쓰지 않는다 */
export const SILL_SPOT = 0;

/** 첫 알람이 기다리는 자리: 배 위 — 화면 한가운데라 말 없이도 누르고 싶어진다 */
export const FIRST_SPOT = 8;
