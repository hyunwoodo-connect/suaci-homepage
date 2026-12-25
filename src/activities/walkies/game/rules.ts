// 판정과 그리기가 같이 쓰는 길의 치수. 앞으로 간 거리는 s(m), 옆은 x(m, 오른쪽이 +)

/** 줄 하나의 너비(m)와 줄 수 */
export const LANE_WIDTH = 1.5,
  LANES = 3;
/** 강아지가 사람보다 앞서 달리는 거리(m) */
export const DOG_LEAD = 2.7;
/** 한 구간의 길이(m) */
export const SECTION_LENGTH = 120;

/** 구간의 차례 */
export const SECTIONS = ["park", "market", "plaza", "river"] as const;

/** 구간 하나 */
export type Section = (typeof SECTIONS)[number];

/** 그 자리는 어느 구간인가(네 구간이 되풀이된다) */
export function sectionAt(s: number): Section {
  const ratio = Math.max(0, s) / SECTION_LENGTH,
    at = Math.floor(ratio) % SECTIONS.length;
  return SECTIONS[at];
}

/** 줄(0·1·2)의 가운데 x */
export function laneX(lane: number): number {
  return (lane - 1) * LANE_WIDTH;
}
