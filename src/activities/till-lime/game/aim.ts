import { radiusOf } from "./fruits";
import type { Body, World } from "./physics";
import { landingY } from "./physics";

// 겨눔의 판정: 손에 든 과일의 짝(같은 과일)이 상자에 드러나 있는가, 겨눈 자리가 그 짝에 닿는가.
// 그림은 이것으로 짝을 반짝이고, 판(round)은 이것으로 빗맞힘을 가린다

/** 곧게 떨어진 자리에서 짝과 이만큼(m) 안이면 닿은 것으로 친다 — 살짝 비껴도 겨눈 것이다 */
const NEAR = 0.06;

/** tier 의 짝 가운데 드러난 것: 그 바로 위에서 같은 과일을 떨어뜨리면 그것에 먼저 닿는다 */
export function openTwins(world: World, tier: number): Body[] {
  const settled = world.bodies.filter((b) => b.hasLanded);
  return settled.filter((b) => b.tier === tier && isOnTop(b, settled));
}

/** tier 의 과일을 x 에서 곧게 떨어뜨리면 짝에 닿는가 */
export function aimsAtTwin(world: World, tier: number, x: number): boolean {
  const r = radiusOf(tier),
    y = landingY(world, x, r);
  return world.bodies.some((b) => {
    const dx = b.x - x,
      dy = b.y - y,
      apart = Math.hypot(dx, dy) - b.r - r;
    return b.tier === tier && apart < NEAR;
  });
}

/* ─── 내부 ─────────────────────────── */

// b 의 바로 위에서 같은 크기의 과일이 내려오면 다른 것보다 b 에 먼저 닿는가
function isOnTop(b: Body, bodies: readonly Body[]): boolean {
  const own = b.y + b.r * 2;
  return bodies.every((other) => {
    const reach = other.r + b.r,
      dx = other.x - b.x;
    if (other === b || Math.abs(dx) >= reach) return true;
    const square = reach * reach - dx * dx;
    return other.y + Math.sqrt(square) <= own;
  });
}
