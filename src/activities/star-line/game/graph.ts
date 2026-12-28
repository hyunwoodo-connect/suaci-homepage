// 별자리를 '한 번에 그릴 수 있나'만 재는 곳. 그림도 손도 모른다 — 별의 수와 선(별 번호 둘)만 받는다

/** 선 하나: 잇는 두 별의 번호 */
export type Line = readonly [number, number];

/** 별마다 닿은 선의 수 */
export function degrees(starCount: number, lines: readonly Line[]): number[] {
  const counts = new Array<number>(starCount).fill(0);
  for (const [a, b] of lines) {
    counts[a] += 1;
    counts[b] += 1;
  }
  return counts;
}

/** 닿은 선이 홀수인 별들 — 한 번에 그리려면 여기서 시작해 여기서 끝나야 한다 */
export function oddStars(starCount: number, lines: readonly Line[]): number[] {
  const counts = degrees(starCount, lines);
  return counts.flatMap((count, star) => (count % 2 === 1 ? [star] : []));
}

/** 손을 떼지 않고 한 번에 그려지는 모양인가: 겹친 선·제자리 선이 없고, 모든 별이 이어져 있고, 홀수 별이 0개나 2개 */
export function isOneStroke(starCount: number, lines: readonly Line[]): boolean {
  if (lines.length === 0) return false;
  const seen = new Set<string>();
  for (const [a, b] of lines) {
    const key = lineKey(a, b);
    if (a === b || seen.has(key)) return false;
    seen.add(key);
  }
  if (!isConnected(starCount, lines)) return false;
  const odd = oddStars(starCount, lines).length;
  return odd === 0 || odd === 2;
}

/** 첫 손을 댈 수 있는 별: 홀수 별이 둘이면 그 둘, 없으면 아무 별 */
export function startStars(starCount: number, lines: readonly Line[]): number[] {
  const odd = oddStars(starCount, lines);
  if (odd.length === 2) return odd;
  return Array.from({ length: starCount }, (_, star) => star);
}

/**
 * 맞는 별에서 시작해 갈림길마다 아무 선이나 골랐을 때 끝까지 그려질 확률(0..1).
 * 판의 '운'을 재는 자 — 이 값이 판마다 비슷해야 생각 없이 그은 손의 기록이 판에 따라 갈리지 않는다
 */
export function luck(starCount: number, lines: readonly Line[]): number {
  const all = 2 ** lines.length - 1;
  const memo = new Map<number, number>();
  const walk = (at: number, taken: number): number => {
    if (taken === all) return 1;
    const key = taken * starCount + at;
    const known = memo.get(key);
    if (known !== undefined) return known;
    let ways = 0,
      sum = 0;
    lines.forEach(([a, b], index) => {
      const bit = 2 ** index,
        shifted = taken / bit,
        isFree = Math.floor(shifted) % 2 === 0;
      if (!isFree || (a !== at && b !== at)) return;
      const other = a === at ? b : a,
        after = taken + bit;
      ways += 1;
      sum += walk(other, after);
    });
    const chance = ways === 0 ? 0 : sum / ways;
    memo.set(key, chance);
    return chance;
  };
  const starts = startStars(starCount, lines);
  const total = starts.reduce((acc, star) => acc + walk(star, 0), 0);
  return total / starts.length;
}

/** 두 별 사이 선의 이름(방향 없이) */
export function lineKey(a: number, b: number): string {
  const low = Math.min(a, b),
    high = Math.max(a, b);
  return `${low}-${high}`;
}

/* ─── 내부 ─────────────────────────── */

// 선이 하나도 안 닿은 별이 있어도 이어지지 않은 것으로 본다(화면에 뜬 별은 모두 그려야 하므로)
function isConnected(starCount: number, lines: readonly Line[]): boolean {
  const reached = new Set<number>([0]);
  const queue = [0];
  while (queue.length > 0) {
    const at = queue.pop();
    for (const [a, b] of lines) {
      if (a !== at && b !== at) continue;
      const other = a === at ? b : a;
      if (reached.has(other)) continue;
      reached.add(other);
      queue.push(other);
    }
  }
  return reached.size === starCount;
}
