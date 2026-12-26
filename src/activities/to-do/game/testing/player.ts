import type { Round } from "../round";
import { launch, movePaddle, paddleWidth, stepRound } from "../round";
import { BALL_RADIUS, GOAL, HALF_WIDTH, PADDLE_Y } from "../rules";

// 사람 흉내: 내려오는 공이 떨어질 자리를 어림해 쫓아간다. 늦게 보고(react), 틀리게 재고(error), 손이 느리다(reach)

/** 흉내 낼 사람 */
export interface Player {
  /** 공이 내려오기 시작한 뒤 알아채기까지(초) */
  react: number;
  /** 떨어질 자리를 잘못 재는 정도(m, 표준편차쯤) */
  error: number;
  /** 손이 움직이는 빠르기(m/초) */
  reach: number;
  /** 쿠션의 어디로 받나(-1..1 가운데 무작위 폭) — 겨누는 솜씨 */
  aim: number;
}

/** 서툰 사람, 보통 사람과 잘하는 사람, 틀리지 않는 기계 */
export const CLUMSY: Player = { react: 0.34, error: 0.5, reach: 3.4, aim: 0.9 },
  CASUAL: Player = { react: 0.26, error: 0.36, reach: 4.5, aim: 0.8 },
  SKILLED: Player = { react: 0.14, error: 0.12, reach: 8, aim: 0.5 },
  MACHINE: Player = { react: 0, error: 0, reach: 99, aim: 0.6 };

/** 한 판의 결과 */
export interface Played {
  seconds: number;
  misses: number;
  isCleared: boolean;
}

/** 이 사람이 한 판을 끝까지(길어도 limit 초) 논다 */
export function play(round: Round, player: Player, seed: number, limit = 240): Played {
  let state = seed >>> 0 || 7;
  const rand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const dt = 1 / 60;
  let target = 0,
    watching = -1,
    seenFor = 0,
    offset = 0;
  launch(round);
  while (!round.isCleared && round.time < limit) {
    let low: Round["balls"][number] | null = null;
    for (const ball of round.balls)
      if (!ball.isHeld && ball.vy < 0 && ball.y > PADDLE_Y && (!low || ball.y < low.y)) low = ball;
    if (low) {
      if (low.id !== watching) {
        watching = low.id;
        seenFor = 0;
        const wrong = (rand() + rand() + rand() - 1.5) * 1.15 * player.error,
          half = paddleWidth(round) / 2;
        offset = wrong + (rand() * 2 - 1) * player.aim * half;
      }
      seenFor += dt;
      if (seenFor >= player.react) target = landingX(low.x, low.y, low.vx, low.vy) + offset;
    } else watching = -1;
    const gap = target - round.paddleX,
      most = player.reach * dt,
      move = Math.max(-most, Math.min(most, gap));
    movePaddle(round, round.paddleX + move);
    stepRound(round, dt);
  }
  return { seconds: round.time, misses: round.misses, isCleared: round.isCleared };
}

/** 뗀 장수가 목표에 이르렀나 */
export function isDone(round: Round): boolean {
  return round.torn >= GOAL;
}

/* ─── 내부 ─────────────────────────── */

// 포스트잇에 다시 맞지 않는다고 치고, 옆벽에 튀는 것까지 셈한 떨어질 자리
function landingX(x: number, y: number, vx: number, vy: number): number {
  const fall = (y - BALL_RADIUS - PADDLE_Y) / -vy,
    side = HALF_WIDTH - BALL_RADIUS,
    span = side * 2;
  let at = (x + vx * fall + side) % (span * 2);
  if (at < 0) at += span * 2;
  if (at > span) at = span * 2 - at;
  return at - side;
}
