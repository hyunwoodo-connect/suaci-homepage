import type { Dir } from "../room";
import { DIRS, distancesFrom, isOpen, stepFrom } from "../room";
import { LATE_TURN } from "../rules";
import type { Run } from "../run";
import { advance, comingDust, turn } from "../run";

// 테스트가 쓰는 손들. 판정에 손을 대지 않고 turn·advance 만 부른다

/** 한 번에 흘리는 시간(ms) — 60프레임 화면과 같다 */
const TICK = 1000 / 60;

/** 한 판을 돌린 결과 */
export interface Played {
  ms: number;
  isCleared: boolean;
}

/** 손 하나: 지금 판을 보고 밀 쪽을 낸다(안 밀면 null) */
export type Hand = (run: Run, ms: number) => Dir | null;

/** hand 로 한 판을 limitMs 까지 돌린다 */
export function play(run: Run, hand: Hand, limitMs: number): Played {
  let ms = 0;
  while (ms < limitMs && !run.isCleared) {
    const dir = hand(run, ms);
    if (dir !== null) turn(run, dir);
    advance(run, TICK);
    ms += TICK;
  }
  return { ms, isCleared: run.isCleared };
}

// 청소기가 다음에 방향을 정할 칸: 가고 있으면 닿을 칸, 서 있으면 선 칸
function decisionCell(run: Run): number {
  if (run.dir === null) return run.at;
  return stepFrom(run.at, run.dir) ?? run.at;
}

/** 그 칸에서 가장 가까운 먼지로 가는 쪽(양말은 돌아간다). 그 칸에 먼지가 있으면 그다음 먼지로 */
export function towardDust(run: Run, from: number): Dir | null {
  const avoid = new Set([...run.socks, ...run.falling]);
  const far = distancesFrom(run.layout.room, from, avoid);
  let target = -1;
  for (const cell of run.dust) {
    if (cell === from || far[cell] < 0) continue;
    if (target === -1 || far[cell] < far[target]) target = cell;
  }
  // 마지막 먼지를 먹으러 가는 길이면, 곧 떨어질 먼지 쪽을 미리 본다
  for (const cell of target === -1 ? comingDust(run) : []) {
    if (cell === from || far[cell] < 0) continue;
    if (target === -1 || far[cell] < far[target]) target = cell;
  }
  if (target === -1) return null;
  const back = distancesFrom(run.layout.room, target, avoid);
  for (const dir of DIRS) {
    const next = stepFrom(from, dir);
    if (isOpen(run.layout.room, next) && !avoid.has(next) && back[next] === back[from] - 1)
      return dir;
  }
  return null;
}

/** 잘하는 손: 칸마다 미리 보고, 가장 가까운 먼지 쪽으로 제때 꺾는다. 박지 않는다 */
export function skilled(): Hand {
  return (run) => {
    if (run.stunMs > 0) return null;
    const isEarly = run.dir !== null && run.progress <= LATE_TURN;
    if (isEarly || run.queued !== null) return null;
    const from = decisionCell(run),
      want = towardDust(run, from);
    if (want === null || want === run.dir) return null;
    return want;
  };
}

/** 서툰 손: 볼 것은 다 보지만 손이 lagMs 쯤 늦다(들쭉날쭉) — 빨라질수록 지나치고, 가끔 박는다 */
export function clumsy(lagMs: number, random: () => number): Hand {
  let pending: { dir: Dir; dueMs: number } | null = null;
  return (run, ms) => {
    if (pending !== null) {
      if (ms < pending.dueMs) return null;
      const { dir } = pending;
      pending = null;
      return dir;
    }
    if (run.stunMs > 0 || run.queued !== null) return null;
    const isEarly = run.dir !== null && run.progress <= LATE_TURN;
    if (isEarly) return null;
    const from = decisionCell(run),
      want = towardDust(run, from);
    if (want === null || want === run.dir) return null;
    const lag = lagMs * (0.4 + random());
    pending = { dir: want, dueMs: ms + lag };
    return null;
  };
}

/** 보지 않고 미는 손: everyMs 마다 pick 이 고른 쪽으로 */
export function blind(everyMs: number, pick: (count: number) => Dir): Hand {
  let nextSwipe = 0,
    count = 0;
  return (_run, ms) => {
    if (ms < nextSwipe) return null;
    nextSwipe = ms + everyMs;
    count += 1;
    return pick(count);
  };
}
