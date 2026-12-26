import type { Point } from "./geometry";
import { countCrossings } from "./geometry";
import type { Knot } from "./knots";
import { gapOf } from "./maths";
import { BEAD_GAP, EDGE_PAD, HALF_H, HALF_W } from "./rules";
import { fewestToRestore, isMuddled } from "./shuffle";

// 지금 놓인 자리에서 다음 한 수를 찾는다. 사람은 처음에 그려 둔 모양과 다르게 풀어 가므로, 그 모양으로만 되돌리면
// 다 풀어 가던 줄이 더 꼬인다 — 한 수에 끝나는 자리, 두 수에 끝나는 자리를 먼저 보고, 없을 때만 그려 둔 모양으로 돌린다

/** 옮길 구슬과 놓을 자리 */
export interface Move extends Point {
  bead: number;
}

/** 놓아 보는 자리의 칸 수(가로·세로) */
const ACROSS = 9,
  DOWN = 11;
/** 두 수를 볼 때 첫 수로 삼아 보는 것의 수 — 겹침이 많이 주는 것부터 */
const FIRSTS = 150;

/** 줄이 풀리는 쪽으로 가는 한 수. 옮길 것이 없으면 null */
export function nextMove(
  knot: Knot,
  homes: readonly Point[],
  spots: readonly Point[],
): Move | null {
  const last = finish(knot, homes, spots);
  if (last) return last;
  const first = firstOfTwo(knot, homes, spots);
  if (first) return first;
  const due = fewestToRestore(knot, homes, spots);
  return restore(homes, spots, due);
}

/* ─── 내부 ─────────────────────────── */

// 한 번 옮겨 다 풀리는 수. 손이 덜 가게 가장 가까운 자리로
function finish(knot: Knot, homes: readonly Point[], spots: readonly Point[]): Move | null {
  let near: Move | null = null,
    reach = Infinity;
  // 그 구슬의 줄이 아닌 것끼리 겹쳐 있으면 그 구슬로는 못 끝낸다 — 놓아 볼 것도 없다
  const enders = spots.map((_, i) => i).filter((bead) => countWithout(knot, spots, bead) === 0);
  for (const move of movesOf(knot, homes, spots, enders)) {
    const from = spots[move.bead],
      far = gapOf(from.x, from.y, move.x, move.y);
    if (far >= reach) continue;
    const moved = withMove(spots, move);
    if (countCrossings(moved, knot.cords) > 0 || isMuddled(knot, moved)) continue;
    near = move;
    reach = far;
  }
  return near;
}

// 두 번 옮겨 다 풀리는 수의 첫 번째. 겹침이 늘지 않는 것만 본다 — 따라 했는데 더 꼬여 보이지 않게
function firstOfTwo(knot: Knot, homes: readonly Point[], spots: readonly Point[]): Move | null {
  const now = countCrossings(spots, knot.cords);
  const everyone = spots.map((_, i) => i);
  const firsts = movesOf(knot, homes, spots, everyone)
    .map((move) => {
      const moved = withMove(spots, move);
      return { move, moved, left: countCrossings(moved, knot.cords) };
    })
    .filter(({ left }) => left <= now)
    .sort((a, b) => a.left - b.left)
    .slice(0, FIRSTS);
  const found = firsts.find(({ moved }) => finish(knot, homes, moved) !== null);
  return found ? found.move : null;
}

// 그려 둔 모양으로 한 구슬을 돌려놓는다. 갈 자리가 모두 막혔으면 막고 앉은 구슬부터 — 막힌 자리를 가리키면 놓을 때마다 밀려난다
function restore(
  homes: readonly Point[],
  spots: readonly Point[],
  due: readonly number[],
): Move | null {
  if (due.length === 0) return null;
  const isSitting = (other: number, home: number) => {
    const { x, y } = spots[other],
      spot = homes[home];
    return other !== home && gapOf(x, y, spot.x, spot.y) < BEAD_GAP;
  };
  const isOpen = (home: number) => !spots.some((_, other) => isSitting(other, home));
  const sitter = spots.findIndex(
    (_, other) => isOpen(other) && due.some((home) => isSitting(other, home)),
  );
  const blocked = sitter >= 0 ? sitter : due[0],
    bead = due.find(isOpen) ?? blocked,
    { x, y } = homes[bead];
  return { bead, x, y };
}

// 그 구슬에 묶인 줄을 뺀 나머지끼리 겹친 쌍의 수
function countWithout(knot: Knot, spots: readonly Point[], bead: number): number {
  const rest = knot.cords.filter(([a, b]) => a !== bead && b !== bead);
  return countCrossings(spots, rest);
}

// 놓아 볼 수 있는 모든 수: 고른 구슬들(못에 박힌 것은 빼고)을 빈 칸이나 제자리로
function movesOf(
  knot: Knot,
  homes: readonly Point[],
  spots: readonly Point[],
  beads: readonly number[],
): Move[] {
  const moves: Move[] = [];
  beads.forEach((bead) => {
    if (knot.pins.includes(bead)) return;
    for (const { x, y } of [homes[bead], ...CELLS]) {
      const isTaken = spots.some(
        (other, i) => i !== bead && gapOf(x, y, other.x, other.y) < BEAD_GAP,
      );
      if (!isTaken) moves.push({ bead, x, y });
    }
  });
  return moves;
}

function withMove(spots: readonly Point[], { bead, x, y }: Move): Point[] {
  const moved = spots.slice();
  moved[bead] = { x, y };
  return moved;
}

const CELLS: readonly Point[] = Array.from({ length: ACROSS * DOWN }, (_, i) => {
  const column = i % ACROSS,
    row = (i - column) / ACROSS;
  return {
    x: ((column / (ACROSS - 1)) * 2 - 1) * (HALF_W - EDGE_PAD),
    y: ((row / (DOWN - 1)) * 2 - 1) * (HALF_H - EDGE_PAD),
  };
});
