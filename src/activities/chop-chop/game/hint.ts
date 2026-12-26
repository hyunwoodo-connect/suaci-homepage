import type { Round } from "./round";
import type { Kind, Side } from "./rules";
import { PERCH_GRACE } from "./rules";

// 손 그림이 가르칠 것: 처음 몇 번은 어느 쪽을 누를지(또는 기다릴지) 보여 준다. 그림대로 하면 벌을 받지 않는다

/** 손 그림 하나: 누를 쪽과, 지금은 기다리라는 뜻인가(다람쥐) */
export interface Cue {
  side: Side;
  isWaiting: boolean;
}

/** 종류마다 손 그림이 따라붙는 횟수 */
const LESSONS: Readonly<Record<Kind, number>> = {
  plain: 3,
  knot: 3,
  thick: 1,
  wet: 2,
  squirrel: 2,
  gold: 0,
};

/** 옹이가 없는 처음 통나무들에서 번갈아 보여 줄 쪽 — 양쪽이 다 단추임을 알게 */
const OPENING: readonly Side[] = [1, -1, 1];

/** 지금 보여 줄 손 그림(없으면 null). 이 통나무를 한 번 그르쳤으면 종류와 상관없이 답을 보여 준다 */
export function cueFor(round: Round): Cue | null {
  const { log, phase } = round;
  if (phase === "done" || round.goal === null) return null;
  const isSquirrel = log.kind === "squirrel",
    isWaiting = isSquirrel && (phase === "arrive" || round.phaseLeft > PERCH_GRACE);
  const isTaught = round.seen[round.born] <= LESSONS[round.born];
  if (!isTaught && !round.hasFailedHere) return null;
  if (log.knot === 0) {
    const side = OPENING[round.logNo % OPENING.length];
    return round.logNo < OPENING.length || round.hasFailedHere ? { side, isWaiting } : null;
  }
  const side: Side = log.knot === 1 ? -1 : 1;
  return { side, isWaiting };
}
