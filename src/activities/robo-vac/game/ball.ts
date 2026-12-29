import type { Dir, Room } from "./room";
import { isOpen, opposite, stepFrom, stride, xOf, yOf } from "./room";
import { BALL_SPEED, KICK_FADE, KICK_SPEED } from "./rules";

// 굴러다니는 공. 곧게 굴러가다 막히면(벽·가구·양말) 되돌아온다. 청소기에 차이면 그쪽으로 빠르게 굴러가다 잦아든다.
// 그림을 모른다 — 칸과 시간만 센다

/** 공 하나 */
export interface Ball {
  /** 마지막으로 한가운데를 지난 칸 */
  at: number;
  dir: Dir;
  /** at 에서 다음 칸으로 얼마나 갔나(0..1) */
  progress: number;
  /** 지금 빠르기(칸/초) */
  speed: number;
  /** 청소기와 같은 칸에 있다 — 한 번 부딪힌 것을 겹쳐 있는 동안 또 세지 않는다 */
  isTouching: boolean;
}

/** cell 에서 dir 쪽으로 구르기 시작하는 공 */
export function newBall(cell: number, dir: Dir): Ball {
  return { at: cell, dir, progress: 0, speed: BALL_SPEED, isTouching: false };
}

/** 공이 차지한 칸(가까운 쪽) */
export function ballCell(ball: Ball): number {
  if (ball.progress < 0.5) return ball.at;
  return stepFrom(ball.at, ball.dir) ?? ball.at;
}

/** 공의 자리(칸 단위, 소수) */
export function ballSpot(ball: Ball): { x: number; y: number } {
  const [dx, dy] = stride(ball.dir);
  return { x: xOf(ball.at) + dx * ball.progress, y: yOf(ball.at) + dy * ball.progress };
}

/** dir 쪽으로 찬다: 있던 칸에서 그쪽으로 빠르게 굴러간다 */
export function kick(ball: Ball, dir: Dir) {
  ball.at = ballCell(ball);
  ball.progress = 0;
  ball.dir = dir;
  ball.speed = KICK_SPEED;
}

/** ms 만큼 구른다. socks 의 칸도 막힌 것으로 친다 */
export function roll(ball: Ball, room: Room, socks: ReadonlySet<number>, ms: number) {
  let left = ms;
  while (left > 0) {
    const next = ball.progress === 0 ? wayOn(ball, room, socks) : stepFrom(ball.at, ball.dir);
    // 앞뒤가 다 막힌 구석: 제자리에 선다
    if (next === null) return;
    const perCell = 1000 / ball.speed,
      need = (1 - ball.progress) * perCell,
      spent = Math.min(left, need),
      fade = (KICK_FADE * spent) / 1000,
      slowed = ball.speed - fade;
    left -= spent;
    ball.speed = Math.max(BALL_SPEED, slowed);
    if (spent < need) {
      ball.progress += spent / perCell;
      return;
    }
    ball.at = next;
    ball.progress = 0;
  }
}

// 칸 한가운데에서 갈 칸: 앞이 열려 있으면 앞, 막혔으면 돌아서 뒤. 둘 다 막혔으면 null
function wayOn(ball: Ball, room: Room, socks: ReadonlySet<number>): number | null {
  const ahead = stepFrom(ball.at, ball.dir);
  if (isOpen(room, ahead) && !socks.has(ahead)) return ahead;
  const back = opposite(ball.dir),
    behind = stepFrom(ball.at, back);
  if (!isOpen(room, behind) || socks.has(behind)) return null;
  ball.dir = back;
  return behind;
}
