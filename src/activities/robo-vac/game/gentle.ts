import type { Dir, Room } from "./room";
import { DIRS, isOpen, opposite, stepFrom } from "./room";
import { WAVE_SIZE } from "./rules";

// 많이 박은 손에게 깔아 주는 쉬운 묶음: 청소기가 설 자리 바로 옆에서 시작해 한 줄로 이어지는 먼지 열 개.
// 되도록 곧게 뻗는다 — 찾아갈 길도, 꺾을 일도 줄어 늦는 손이 따라온다

/** from 옆에서 시작해 이어지는 먼지 줄(WAVE_SIZE 칸). blocked 의 칸은 지나지 않는다. 못 깔면 null */
export function gentleTrail(
  room: Room,
  from: number,
  blocked: ReadonlySet<number>,
): number[] | null {
  const trail: number[] = [],
    used = new Set<number>([from]);
  const grow = (cell: number, heading: Dir | null): boolean => {
    if (trail.length === WAVE_SIZE) return true;
    for (const dir of waysFrom(heading)) {
      const next = stepFrom(cell, dir);
      if (next === null || !isOpen(room, next) || used.has(next) || blocked.has(next)) continue;
      used.add(next);
      trail.push(next);
      if (grow(next, dir)) return true;
      trail.pop();
      used.delete(next);
    }
    return false;
  };
  return grow(from, null) ? trail : null;
}

/* ─── 내부 ─────────────────────────── */

// 다음에 뻗어 볼 쪽의 차례: 가던 쪽이 먼저(곧게), 그다음 양옆. 되돌아가지는 않는다
function waysFrom(heading: Dir | null): readonly Dir[] {
  if (heading === null) return DIRS;
  const back = opposite(heading),
    sides = DIRS.filter((dir) => dir !== heading && dir !== back);
  return [heading, ...sides];
}
