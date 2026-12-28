// 테이프 한 줄의 기하: 꺾이는 점을 이은 선 위에서 "여기까지 그었다"(길이)와 "선에서 얼마나 벗어났나"(틈)를 잰다. 그림을 모른다

/** 상자 위의 한 점(상자 칸의 단위) */
export interface Point {
  x: number;
  y: number;
}

/** 꺾이는 점을 이은 선. marks[i] 는 처음부터 i 번째 점까지의 길이 */
export interface Line {
  points: readonly Point[];
  marks: readonly number[];
  total: number;
}

/** 선 위에서 가장 가까운 자리: 처음부터의 길이와 거기까지의 틈 */
export interface Near {
  along: number;
  gap: number;
}

/** 점들을 이어 선을 만든다 */
export function lineOf(points: readonly Point[]): Line {
  const marks = [0];
  for (let i = 1; i < points.length; i += 1) {
    const dx = points[i].x - points[i - 1].x,
      dy = points[i].y - points[i - 1].y,
      mark = marks[i - 1] + Math.hypot(dx, dy);
    marks.push(mark);
  }
  return { points, marks, total: marks[marks.length - 1] };
}

/** 처음부터 along 만큼 간 자리(선 밖의 값은 양 끝으로 당긴다) */
export function pointAt(line: Line, along: number): Point {
  const { points, marks, total } = line,
    low = Math.max(0, along),
    at = Math.min(low, total);
  let i = 0;
  while (i + 2 < points.length && marks[i + 1] < at) i += 1;
  const length = marks[i + 1] - marks[i],
    ratio = (at - marks[i]) / length,
    from = points[i],
    to = points[i + 1];
  return { x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio };
}

/** 선의 처음부터 upTo 까지에서 spot 에 가장 가까운 자리. 그 뒤(아직 갈 수 없는 데)는 보지 않는다 — 건너뛰기를 막는다.
 * 틈은 upTo 에서 slack 만큼 더 간 데까지 보고 잰다(나아가는 것은 upTo 까지뿐이다) — 뾰족하게 접힌 모서리를 안쪽으로 돈 손이
 * 방금 지나온 줄에 붙들려 멈추지 않는다 */
export function nearest(line: Line, spot: Point, upTo: number, slack = 0): Near {
  const { points, marks } = line;
  let best: Near = { along: 0, gap: Infinity };
  for (let i = 0; i + 1 < points.length && marks[i] <= upTo; i += 1) {
    const from = points[i],
      to = points[i + 1],
      length = marks[i + 1] - marks[i],
      ux = (to.x - from.x) / length,
      uy = (to.y - from.y) / length,
      open = upTo - marks[i],
      limit = Math.min(length, open),
      wider = open + slack,
      seen = Math.min(length, wider),
      raw = (spot.x - from.x) * ux + (spot.y - from.y) * uy,
      low = Math.max(0, raw),
      run = Math.min(low, seen),
      gone = Math.min(run, limit),
      gx = spot.x - from.x - ux * run,
      gy = spot.y - from.y - uy * run,
      gap = Math.hypot(gx, gy);
    if (gap <= best.gap) best = { along: marks[i] + gone, gap };
  }
  return best;
}

/** 꺾이는 곳마다 꺾는 각(도, 0 = 곧게 · 180 = 되돌아감)을 작은 것부터 — 판마다 모양의 어려움이 같은지 견주는 데 쓴다 */
export function turnsOf(line: Line): number[] {
  const { points } = line,
    turns: number[] = [];
  for (let i = 1; i + 1 < points.length; i += 1) {
    const ax = points[i].x - points[i - 1].x,
      ay = points[i].y - points[i - 1].y,
      bx = points[i + 1].x - points[i].x,
      by = points[i + 1].y - points[i].y,
      cross = ax * by - ay * bx,
      dot = ax * bx + ay * by,
      angle = Math.atan2(cross, dot),
      turn = (Math.abs(angle) * 180) / Math.PI,
      degrees = Math.round(turn);
    turns.push(degrees);
  }
  return turns.sort((a, b) => a - b);
}
