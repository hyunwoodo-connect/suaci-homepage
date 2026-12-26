// 손가락이 무엇을 눌렀나: 화면(px)에서 잰다. 작은 폰에서도 넉넉하게 — 손끝이 물건 밖으로 조금 벗어나도 누른 것으로 친다

/** 누를 수 있는 것: 화면의 가운데와 반지름(px) */
export interface Target {
  id: number;
  x: number;
  y: number;
  radius: number;
}

/** 방금 있던 것의 자리: 여기를 한 번 더 눌러도 빈 곳을 누른 것이 아니다 */
export interface Ghost {
  x: number;
  y: number;
  /** 사라진 때(초) */
  at: number;
}

/** 물건이 아무리 작게 보여도 이만큼(px)은 눌린다(지름 88) */
const MIN_REACH = 44;
/** 보이는 반지름에 더하는 여유(px) */
const SLACK = 14;
/** 방금 끈 자리를 봐주는 시간(초)과 거리(px) */
const GHOST_SECONDS = 0.5,
  GHOST_REACH = 72;

/** 그 자리(px)에서 가장 가까운 것. 닿는 것이 없으면 null */
export function pick(targets: readonly Target[], x: number, y: number): Target | null {
  let best: Target | null = null,
    nearest = Infinity;
  for (const target of targets) {
    const roomy = target.radius + SLACK,
      reach = Math.max(MIN_REACH, roomy),
      away = between(target, x, y);
    if (away > reach || away >= nearest) continue;
    best = target;
    nearest = away;
  }
  return best;
}

/** 방금 끈 것의 자리를 한 번 더 두드린 것인가. within: 봐주는 시간(초) */
export function isAfterTap(
  ghosts: readonly Ghost[],
  x: number,
  y: number,
  now: number,
  within = GHOST_SECONDS,
): boolean {
  return ghosts.some((ghost) => {
    const away = between(ghost, x, y);
    return now - ghost.at < within && away < GHOST_REACH;
  });
}

/** 곧 솟을 자리를 미리 두드린 것인가 — 들썩이는 것을 보고 누른 손은 틀리지 않았다 */
export function isOnHint(hints: readonly { x: number; y: number }[], x: number, y: number) {
  return hints.some((hint) => between(hint, x, y) < GHOST_REACH);
}

/** 방향키로 고르기: 지금 고른 것에서 그 방향(dx, dy)으로 가장 가까운 것. 없으면 null */
export function pickToward(
  targets: readonly Target[],
  from: Target,
  dx: number,
  dy: number,
): Target | null {
  let best: Target | null = null,
    least = Infinity;
  for (const target of targets) {
    const x = target.x - from.x,
      y = target.y - from.y;
    const along = x * dx + y * dy,
      cross = x * dy - y * dx,
      aside = Math.abs(cross);
    if (target.id === from.id || along <= 4) continue;
    // 옆으로 벗어난 만큼은 두 배로 멀게 친다
    const cost = along + aside * 2;
    if (cost >= least) continue;
    best = target;
    least = cost;
  }
  return best;
}

/* ─── 내부 ─────────────────────────── */

function between(at: { x: number; y: number }, x: number, y: number): number {
  const dx = at.x - x,
    dy = at.y - y;
  return Math.hypot(dx, dy);
}
