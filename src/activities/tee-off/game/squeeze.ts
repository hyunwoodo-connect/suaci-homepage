import { BALL, CALM, LIFT } from "./ground";
import type { Links } from "./rules";
import { TIMES } from "./rules";

// 공이 지금 얼마나 커질 수 있나: 도장이 누르면 납작해지고, 벽과 도장 곁에서는 덜 퍼진다. 그림이 아무것도 안 뚫는다

/** 머리 위(roof, high)와 옆(wide)의 빈 자리(m) */
export interface Squeeze {
  roof: number;
  high: number;
  wide: number;
}

/** 지금 공 둘레의 빈 자리 */
export function squeezeOf(links: Links): Squeeze {
  const { phase } = links,
    isOnTurf = phase === "roll" || phase === "rest" || phase === "flat";
  return {
    roof: roofOver(links),
    high: isOnTurf ? ceilingOver(links) : Infinity,
    wide: isOnTurf ? sidesOf(links) : Infinity,
  };
}

/* ─── 내부 ─────────────────────────── */

// 찍힌 공 위의 빈 높이: 도장이 내려온 만큼 눌리고, 다 들린 뒤에야 튀어 오른다
function roofOver({ ball, ground, clock, since, course, phase }: Links): number {
  if (phase !== "flat") return BALL * 2;
  const isFree = since > TIMES.flat - 0.16;
  if (since > 0.2 && !isFree) return 0;
  const gaps = (course.stamps ?? []).map(
      ({ at, r }) => Math.hypot(ball.x - at[0], ball.y - at[1]) - r,
    ),
    nearest = Math.min(...gaps),
    over = gaps.indexOf(nearest);
  return ground.stamp(over, clock).lift * LIFT;
}

// 공이 옆으로 퍼질 수 있는 반지름: 움직이는 것 곁에서 튕길 때는 안 퍼진다
function sidesOf({ ball, ground, clock, phase }: Links): number {
  if (phase !== "flat" && ground.isBusy(ball.x, ball.y, CALM)) return BALL;
  return ground.room(ball.x, ball.y, clock);
}

// 공 위의 도장까지의 높이: 튕겨 길쭉해진 공도 이보다 높지 않다
function ceilingOver({ ball, ground, clock, course }: Links): number {
  const full = BALL * 2;
  let high = Infinity;
  for (const [i, { at, r }] of (course.stamps ?? []).entries()) {
    const dx = ball.x - at[0],
      dy = ball.y - at[1],
      off = Math.hypot(dx, dy) - r,
      gap = ground.stamp(i, clock).lift * LIFT;
    if (off < 0.1) high = Math.min(high, gap);
    // 테두리가 어깨에 얹힌 공은 길쭉해지지 않는다
    else if (off < BALL && gap < full) high = Math.min(high, full);
  }
  return high;
}
