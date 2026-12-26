import { gapOf } from "./maths";
import type { Round } from "./round";
import { BEAD_GAP, HINT_LOST, HINT_NEXT, SPOT_LOST } from "./rules";
import { fewestToRestore } from "./shuffle";

// 막힌 사람 봐주기. 답을 한꺼번에 주지 않는다: 먼저 옮기면 좋은 구슬만 반짝이고, 그래도 그대로면 놓을 자리(고리)가 보인다

/** 옮기면 좋은 구슬 하나를 고른다(제자리가 비어 있는 구슬부터). 놓을 자리는 아직 보이지 않는다 */
export function showHint(round: Round) {
  const { beads, homes } = round;
  const due = fewestToRestore(round.knot, homes, beads);
  if (due.length === 0) return;
  const isSitting = (other: number, home: number) => {
    const { x, y } = beads[other],
      spot = homes[home];
    return other !== home && gapOf(x, y, spot.x, spot.y) < BEAD_GAP;
  };
  const isOpen = (home: number) => !beads.some((_, other) => isSitting(other, home));
  // 갈 자리가 모두 막혔으면 막고 앉은 구슬부터 제자리로 — 막힌 자리를 가리키면 놓을 때마다 밀려난다
  const sitter = beads.findIndex(
    (_, other) => isOpen(other) && due.some((home) => isSitting(other, home)),
  );
  const blocked = sitter >= 0 ? sitter : due[0];
  const bead = due.find(isOpen) ?? blocked;
  round.hint = { bead, x: homes[bead].x, y: homes[bead].y, isPlaced: false, age: 0 };
  // 한 번 막혔던 줄에서는 다음 반짝임이 조금 일찍 온다
  round.hintAt = Math.min(round.hintAt, HINT_NEXT);
  round.isHelped = true;
  round.events.push({ type: "hint" });
}

/** 줄이 겹친 채 dt 초가 흘렀다: 때가 되면 구슬이 반짝이고, 더 지나면 자리가 보인다 */
export function nudge(round: Round, dt: number) {
  round.stall += dt;
  // 필요한 것보다 많이 옮기고도 못 푼 사람은 헤매는 중이다 — 가만히 기다리는 사람보다 빨리, 자리까지 알려 준다
  const isLost = round.stageMoves > round.par,
    soon = Math.min(round.hintAt, HINT_LOST),
    hintAt = isLost ? soon : round.hintAt,
    spotAfter = isLost ? SPOT_LOST : round.spotAfter,
    { hint } = round;
  if (!hint) {
    if (round.stall >= hintAt) showHint(round);
    return;
  }
  hint.age += dt;
  if (hint.isPlaced || hint.age < spotAfter) return;
  hint.isPlaced = true;
  round.events.push({ type: "spot" });
}
