import { ballCell } from "../ball";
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

/** hand 로 한 판을 limitMs 까지(또는 isDone 이 참이 될 때까지) 돌린다 */
export function play(run: Run, hand: Hand, limitMs: number, isDone?: () => boolean): Played {
  let ms = 0;
  while (ms < limitMs && !run.isCleared && !isDone?.()) {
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
  const socks = new Set([...run.socks, ...run.falling]);
  // 떨어지려는 양말 자리에 서 있을 수 있다(청소기가 비켜야 놓인다) — 선 칸은 막힌 칸이 아니다
  socks.delete(from);
  // 공은 지금 있는 칸과 굴러갈 다음 칸을 피한다. 그래서 갈 데가 없어지면 공은 무시한다(공은 길을 막지 않는다)
  const wary = new Set([...socks, ...ballCells(run)]);
  wary.delete(from);
  return wayToDust(run, from, wary) ?? wayToDust(run, from, socks);
}

function ballCells(run: Run): number[] {
  const { ball } = run;
  if (!ball) return [];
  const here = ballCell(ball),
    next = stepFrom(here, ball.dir);
  return next === null ? [here] : [here, next];
}

function wayToDust(run: Run, from: number, avoid: ReadonlySet<number>): Dir | null {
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
  return sloppy(lagMs, 0, random);
}

/**
 * 늦고 가끔 틀리는 손: lagMs 쯤 늦고(들쭉날쭉), 민 것 가운데 slipRate 만큼은 엉뚱한 쪽으로 나간다.
 * 틀린 것은 그다음에 보고 고쳐 민다(그것도 늦게)
 */
export function sloppy(lagMs: number, slipRate: number, random: () => number): Hand {
  let pending: { dir: Dir; dueMs: number } | null = null;
  return (run, ms) => {
    if (pending !== null) {
      if (ms < pending.dueMs) return null;
      const { dir } = pending;
      pending = null;
      return dir;
    }
    // 멈칫하는 동안에도 다음에 갈 쪽을 민다(풀리자마자 간다) — 사람 손도 멈칫을 기다리지 않는다
    if (run.queued !== null) return null;
    const isEarly = run.dir !== null && run.progress <= LATE_TURN;
    if (isEarly) return null;
    const from = decisionCell(run),
      want = towardDust(run, from);
    if (want === null || want === run.dir) return null;
    const lag = lagMs * (0.4 + random()),
      isSlip = slipRate > 0 && random() < slipRate,
      dir = isSlip ? otherThan(want, random) : want;
    pending = { dir, dueMs: ms + lag };
    return null;
  };
}

/** 판정용 늦는 손이 늦는 정도(ms)와 잘못 미는 비율 */
const JUDGED_LAG_MS = 450;
const JUDGED_SLIP = 0.1;

/**
 * 판정용 늦는 손: "0.3초 늦고 열 번에 한 번 잘못 미는" 사람을 대신한다(디렉터가 화면에서 재는 손).
 * 화면을 눈으로 읽고 미는 손은 판정만 도는 이 손보다 더 늦게 닿는다 — 같은 규칙에서 재 보면 화면의 0.3초 손과
 * 여기의 0.45초 손이 같은 기록을 냈다. 그래서 0.45초로 둔다
 */
export function judged(random: () => number): Hand {
  return sloppy(JUDGED_LAG_MS, JUDGED_SLIP, random);
}

// want 가 아닌 세 쪽 가운데 하나
function otherThan(want: Dir, random: () => number): Dir {
  const others = DIRS.filter((dir) => dir !== want),
    roll = random() * others.length;
  return others[Math.floor(roll)];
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
