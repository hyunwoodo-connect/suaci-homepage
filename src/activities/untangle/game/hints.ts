import type { Round } from "./round";
import { HINT_LOST, HINT_NEXT, LOST_FROM, SPOT_LOST } from "./rules";
import { nextMove } from "./solver";

// 막힌 사람 봐주기. 답을 한꺼번에 주지 않는다: 먼저 옮기면 좋은 구슬만 반짝이고, 그래도 그대로면 놓을 자리(고리)가 보인다

/** 옮기면 좋은 구슬 하나를 고른다. 놓을 자리는 아직 보이지 않는다 */
export function showHint(round: Round) {
  const move = nextMove(round.knot, round.homes, round.beads);
  if (!move) return;
  round.hint = { ...move, isPlaced: false, age: 0 };
  // 한 번 막혔던 줄에서는 다음 반짝임이 조금 일찍 온다
  round.hintAt = Math.min(round.hintAt, HINT_NEXT);
  round.isHelped = true;
  round.events.push({ type: "hint" });
}

/** 줄이 겹친 채 dt 초가 흘렀다: 때가 되면 구슬이 반짝이고, 더 지나면 자리가 보인다 */
export function nudge(round: Round, dt: number) {
  round.stall += dt;
  // 필요한 것보다 많이 옮기고도 한참 못 푼 사람은 헤매는 중이다 — 가만히 기다리는 사람보다 빨리, 자리까지 알려 준다
  const isLost = round.strays > round.par && round.stageTime > LOST_FROM,
    soon = Math.min(round.hintAt, HINT_LOST),
    hintAt = isLost ? soon : round.hintAt,
    spotAfter = isLost ? SPOT_LOST : round.spotAfter,
    { hint } = round;
  if (!hint) {
    // 구슬이 미끄러지는 중에는 고르지 않는다 — 내려앉은 자리를 보고 고른다
    const isMoving = round.beads.some((bead) => bead.isGliding);
    if (round.stall >= hintAt && !isMoving) showHint(round);
    return;
  }
  hint.age += dt;
  if (hint.isPlaced || hint.age < spotAfter) return;
  hint.isPlaced = true;
  round.events.push({ type: "spot" });
}
