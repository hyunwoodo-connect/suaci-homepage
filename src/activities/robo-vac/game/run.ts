import type { Ball } from "./ball";
import { ballCell, kick, newBall, roll } from "./ball";
import { gentleTrail } from "./gentle";
import type { Layout } from "./layout";
import type { Dir } from "./room";
import { DIRS, gap, isOpen, opposite, stepFrom } from "./room";
import {
  BALL_WAVE,
  BONK_MS,
  BUMP_MS,
  FIRST_BONK_MS,
  GENTLE_AFTER,
  GENTLE_AT,
  GENTLE_UNTIL,
  GOAL,
  GRACE_MS,
  HOLD_CELLS,
  LATE_TURN,
  PREVIEW_AT,
  SOCK_CLEARANCE,
  SOCK_MS,
  SPEEDS,
  WAVES,
} from "./rules";

// 한 판의 판정. 그림을 모른다 — 민 쪽(turn)과 흐른 시간(advance)만 받아, 청소기가 어디 있고 무엇을 먹었는지를 낸다.
// 청소기는 칸에서 칸으로 혼자 간다. 민 쪽은 다음 칸 한가운데에서 꺾이고(뒤로 돌기도), 그쪽이 막혀 있으면 박는다.
// 박으면 멈칫했다가 선 채로 기다린다(다시 밀어야 간다) — 가만히 두면 벽 앞에서 시간만 간다.
// 판의 뒤쪽에는 공이 굴러다닌다: 길을 막지는 않고, 같은 칸에서 만나면 멈칫한다(공은 차여 굴러간다)

/** 판에서 일어난 일(화면이 받아서 그린다) */
export type RunEvent =
  | { type: "go"; dir: Dir }
  | { type: "eat"; cell: number; eaten: number }
  | { type: "bonk"; cell: number; dir: Dir }
  /** 첫 벽: 박지 않고 그 앞에 서서 기다린다 */
  | { type: "wall"; cell: number; dir: Dir }
  | { type: "sock"; cell: number }
  /** 공이 굴러 들어왔다 */
  | { type: "ball"; cell: number }
  /** 공과 부딪혔다 */
  | { type: "bump"; cell: number }
  | { type: "wave"; wave: number }
  /** 민 쪽으로 끝내 길이 열리지 않아, 예약해 둔 손짓을 버렸다 */
  | { type: "drop"; dir: Dir }
  /** 지나친 칸으로 뒷걸음친다(거기서 dir 쪽으로 꺾는다) */
  | { type: "back"; dir: Dir }
  | { type: "clear" };

/** 돌고 있는 한 판 */
export interface Run {
  readonly layout: Layout;
  /** 목표(50개) 없이 끝없이 도는 판인가 */
  readonly isEndless: boolean;
  /** 마지막으로 한가운데를 지난 칸 */
  at: number;
  /** 가고 있는 쪽. 서 있으면 null */
  dir: Dir | null;
  /** at 에서 다음 칸으로 얼마나 갔나(0..1) */
  progress: number;
  /** 코가 향한 쪽 */
  facing: Dir;
  /** 다음 칸 한가운데에서 꺾을 쪽 */
  queued: Dir | null;
  /** 꺾을 쪽이 막혀 있을 때 더 기다려 줄 칸의 수 */
  patience: number;
  /** 벽 앞에 막 닿았다: 이 시간(ms)이 다 가도록 안 밀면 박는다 */
  graceMs: number;
  /** 멈칫이 풀리기까지 남은 시간(ms) */
  stunMs: number;
  /** 지금 깔린 묶음(0부터) */
  wave: number;
  /** 바닥에 남은 먼지의 칸 */
  dust: Set<number>;
  /** 바닥에 놓인 양말 */
  socks: Set<number>;
  /** 떨어지려는 양말(청소기가 멀어지면 놓인다) */
  falling: Set<number>;
  /** 굴러다니는 공(아직 안 들어왔으면 null) */
  ball: Ball | null;
  eaten: number;
  bonks: number;
  /** 이번 묶음에서 박은 횟수 */
  fumbles: number;
  /** 많이 박은 손에게 다음에 깔아 줄 쉬운 묶음(없으면 배치대로 깔린다) */
  gentle: readonly number[] | null;
  socksEaten: number;
  /** 공과 부딪힌 횟수 */
  bumps: number;
  /** 마지막으로 뒷걸음쳐 돌아간 칸(없으면 null) — 같은 칸으로 두 번 끌려가지 않는다 */
  backedTo: number | null;
  /** 벽을 한 번 만나 봤다 — 첫 묶음의 첫 벽은 벌이 없다 */
  hasMetWall: boolean;
  isCleared: boolean;
}

/** 새 판. 청소기는 한가운데 서 있다 */
export function newRun(layout: Layout, isEndless = false): Run {
  return {
    layout,
    isEndless,
    at: layout.room.start,
    dir: null,
    progress: 0,
    facing: "down",
    queued: null,
    patience: 0,
    graceMs: 0,
    stunMs: 0,
    wave: 0,
    dust: new Set(layout.waves[0]),
    socks: new Set(),
    falling: new Set(),
    ball: null,
    eaten: 0,
    bonks: 0,
    fumbles: 0,
    gentle: null,
    socksEaten: 0,
    bumps: 0,
    backedTo: null,
    hasMetWall: false,
    isCleared: false,
  };
}

/** 지금 빠르기(칸/초) */
export function speedOf(run: Run): number {
  return SPEEDS[run.wave];
}

/** 다음 묶음이 떨어질 자리 — 먼지가 몇 개 안 남았을 때만 알려 준다(없으면 빈 배열) */
export function comingDust(run: Run): readonly number[] {
  if (run.isCleared || run.dust.size > PREVIEW_AT) return [];
  const next = nextWave(run);
  if (next === null) return [];
  if (run.gentle) return run.gentle;
  // 쉬운 묶음을 받을 손에게는 그 자리가 정해진 뒤에 알려 준다 — 알려 준 자리가 도중에 바뀌지 않게
  if (run.dust.size > GENTLE_AT && isStruggling(run)) return [];
  return run.layout.waves[next];
}

/** 서 있는 자리에서 밀 만한 쪽(손짓 귀띔이 가리킨다): 먼지가 줄지어 보이는 쪽, 없으면 열려 있는 쪽 */
export function wayOut(run: Run): Dir | null {
  const open = DIRS.filter((dir) => {
    const next = stepFrom(run.at, dir);
    return isOpen(run.layout.room, next);
  });
  return open.find((dir) => seesDust(run, dir)) ?? open[0] ?? null;
}

// 선 칸에서 dir 쪽으로 막히기 전까지(가구·벽·양말) 먼지가 있나
function seesDust(run: Run, dir: Dir): boolean {
  let cell = stepFrom(run.at, dir);
  while (isOpen(run.layout.room, cell) && !run.socks.has(cell)) {
    if (run.dust.has(cell)) return true;
    cell = stepFrom(cell, dir);
  }
  return false;
}

/** 그쪽으로 밀었다 */
export function turn(run: Run, dir: Dir): RunEvent[] {
  const events: RunEvent[] = [];
  if (run.isCleared) return events;
  if (run.stunMs > 0) {
    // 멈칫하는 동안 민 것은 풀리자마자 한다(마지막에 민 쪽 하나만)
    queue(run, dir);
    return events;
  }
  if (run.dir === null) {
    run.graceMs = 0;
    head(run, dir, events);
    return events;
  }
  if (dir === run.dir) {
    run.queued = null;
    return events;
  }
  if (run.progress > LATE_TURN) {
    if (dir !== opposite(run.dir) && isJustPassed(run, dir)) {
      backUp(run, dir, events);
      return events;
    }
    // 민 쪽은 다음 칸 한가운데에서 꺾인다(뒤로 돌기도) — 벽 앞 먼지를 먹고 돌아 나올 수 있다
    queue(run, dir);
    return events;
  }
  // 칸 한가운데를 살짝 지나쳐 밀었다 — 그 칸에서 꺾은 것으로 쳐 준다
  if (dir === opposite(run.dir)) {
    const ahead = stepFrom(run.at, run.dir);
    if (ahead === null) return events;
    run.at = ahead;
    run.progress = 1 - run.progress;
  } else {
    const side = stepFrom(run.at, dir);
    if (!isOpen(run.layout.room, side)) {
      queue(run, dir);
      return events;
    }
  }
  run.dir = dir;
  run.facing = dir;
  run.queued = null;
  events.push({ type: "go", dir });
  return events;
}

// 방금 지난 칸에서 꺾었어야 했나: 그 칸에서 민 쪽 바로 옆에 먼지가 있고, 가던 앞과 그 옆에는 없다(앞에 먹을 것이 있으면 가던 길이 맞다)
function isJustPassed(run: Run, dir: Dir): boolean {
  // 방금 그 칸으로 뒷걸음쳤는데 또 지나쳐 민다면, 정말 다음 칸에서 꺾으려는 것이다
  if (run.dir === null || run.backedTo === run.at) return false;
  const beside = stepFrom(run.at, dir),
    ahead = stepFrom(run.at, run.dir);
  if (beside === null || !run.dust.has(beside)) return false;
  if (ahead === null) return true;
  const besideAhead = stepFrom(ahead, dir);
  return !run.dust.has(ahead) && !(besideAhead !== null && run.dust.has(besideAhead));
}

// 한 박자 늦게 밀었다: 지나친 만큼 뒷걸음쳐 그 칸에서 꺾는다(늦은 만큼 시간은 든다)
function backUp(run: Run, dir: Dir, events: RunEvent[]) {
  if (run.dir === null) return;
  const ahead = stepFrom(run.at, run.dir);
  if (ahead === null) return;
  const back = opposite(run.dir);
  run.backedTo = run.at;
  run.at = ahead;
  run.progress = 1 - run.progress;
  run.dir = back;
  queue(run, dir);
  events.push({ type: "back", dir });
}

function queue(run: Run, dir: Dir) {
  run.queued = dir;
  run.patience = HOLD_CELLS;
}

/** ms 만큼 시간이 흘렀다 → 그동안 일어난 일 */
export function advance(run: Run, ms: number): RunEvent[] {
  const events: RunEvent[] = [];
  let left = ms;
  while (left > 0 && !run.isCleared) {
    if (run.stunMs > 0) {
      const spent = Math.min(left, run.stunMs);
      run.stunMs -= spent;
      left -= spent;
      rollBall(run, spent);
      meetBall(run, null, events);
      if (run.stunMs === 0) wake(run, events);
      continue;
    }
    if (run.graceMs > 0) {
      const spent = Math.min(left, run.graceMs);
      run.graceMs -= spent;
      left -= spent;
      rollBall(run, spent);
      if (meetBall(run, null, events)) continue;
      if (run.graceMs === 0) thud(run, run.facing, events);
      continue;
    }
    if (run.dir === null) {
      rollBall(run, left);
      meetBall(run, null, events);
      break;
    }
    const perCell = 1000 / speedOf(run),
      rest = 1 - run.progress,
      need = rest * perCell;
    if (left < need) {
      run.progress += left / perCell;
      rollBall(run, left);
      break;
    }
    left -= need;
    rollBall(run, need);
    const next = stepFrom(run.at, run.dir);
    if (next === null) break;
    run.at = next;
    run.progress = 0;
    arrive(run, events);
    settleSocks(run);
  }
  return events;
}

function rollBall(run: Run, ms: number) {
  if (run.ball) roll(run.ball, run.layout.room, run.socks, ms);
}

// 청소기가 칸 한가운데에 있을 때(막 닿았거나 서 있다) 공이 그 칸에 있으면 부딪힌다: 멈칫하고, 공은 차여 굴러간다.
// heading 은 청소기가 가던 쪽(서 있었으면 null — 굴러온 공이 되튄다). 부딪혔으면 true
function meetBall(run: Run, heading: Dir | null, events: RunEvent[]): boolean {
  const { ball } = run;
  if (!ball) return false;
  if (ballCell(ball) !== run.at) {
    ball.isTouching = false;
    return false;
  }
  const isNew = !ball.isTouching;
  ball.isTouching = true;
  // 이미 멈칫하는 중에 굴러온 공은 벌을 더하지 않는다
  if (!isNew || run.stunMs > 0) return false;
  const away = heading ?? opposite(ball.dir);
  kick(ball, away);
  run.dir = null;
  run.progress = 0;
  run.graceMs = 0;
  run.stunMs = BUMP_MS;
  run.bumps += 1;
  events.push({ type: "bump", cell: run.at });
  return true;
}

// 멈칫이 풀렸다: 그동안 민 쪽이 있으면 그리로 간다
function wake(run: Run, events: RunEvent[]) {
  const dir = run.queued;
  run.queued = null;
  settleSocks(run);
  if (dir !== null) head(run, dir, events);
}

// 선 자리에서 그쪽으로 출발한다. 막혀 있으면 박는다
function head(run: Run, dir: Dir, events: RunEvent[]) {
  const next = stepFrom(run.at, dir);
  if (!isOpen(run.layout.room, next)) {
    thud(run, dir, events);
    return;
  }
  run.dir = dir;
  run.facing = dir;
  run.progress = 0;
  events.push({ type: "go", dir });
}

// 박았다: 멈칫한다. 첫 묶음에서 처음 만난 벽만은 박지 않고 그 앞에 선다 — 벽이 무엇인지 알기 전에는 벌이 없다
function thud(run: Run, dir: Dir, events: RunEvent[]) {
  run.facing = dir;
  run.dir = null;
  run.progress = 0;
  const isFirstWall = run.wave === 0 && !run.isEndless && !run.hasMetWall;
  run.hasMetWall = true;
  if (isFirstWall) {
    events.push({ type: "wall", cell: run.at, dir });
    return;
  }
  run.stunMs = run.wave === 0 && !run.isEndless ? FIRST_BONK_MS : BONK_MS;
  run.bonks += 1;
  run.fumbles += 1;
  events.push({ type: "bonk", cell: run.at, dir });
}

// 칸 한가운데에 닿았다: 양말이면 켁, 먼지면 먹고, 꺾을 쪽이 있으면 꺾고, 앞이 막혔으면 박는다
function arrive(run: Run, events: RunEvent[]) {
  const heading = run.dir ?? run.facing;
  const isSock = run.socks.delete(run.at);
  if (run.dust.delete(run.at)) eat(run, events);
  if (run.isCleared) return;
  if (isSock) {
    run.socksEaten += 1;
    run.dir = null;
    run.stunMs = SOCK_MS;
    events.push({ type: "sock", cell: run.at });
    return;
  }
  if (meetBall(run, heading, events)) return;
  const wanted = pickWay(run, heading, events);
  const next = stepFrom(run.at, wanted);
  if (!isOpen(run.layout.room, next)) {
    // 벽 앞에 닿았다: 바로 박지 않고 한 박자 기다려 준다
    if (run.queued !== null) events.push({ type: "drop", dir: run.queued });
    run.queued = null;
    run.facing = wanted;
    run.dir = null;
    run.graceMs = GRACE_MS;
    return;
  }
  if (wanted !== heading) events.push({ type: "go", dir: wanted });
  run.dir = wanted;
  run.facing = wanted;
}

// 이 칸에서 갈 쪽: 민 쪽이 열려 있으면 그리로 꺾는다. 막혀 있으면 가던 대로 가면서 몇 칸은 더 기다려 준다
function pickWay(run: Run, heading: Dir, events: RunEvent[]): Dir {
  const { queued } = run;
  if (queued === null) return heading;
  const side = stepFrom(run.at, queued);
  if (isOpen(run.layout.room, side)) {
    run.queued = null;
    return queued;
  }
  run.patience -= 1;
  if (run.patience <= 0) {
    run.queued = null;
    events.push({ type: "drop", dir: queued });
  }
  return heading;
}

function eat(run: Run, events: RunEvent[]) {
  run.eaten += 1;
  run.backedTo = null;
  events.push({ type: "eat", cell: run.at, eaten: run.eaten });
  if (run.dust.size === GENTLE_AT) run.gentle = gentleWave(run);
  if (run.dust.size > 0) return;
  if (!run.isEndless && run.eaten >= GOAL) {
    run.isCleared = true;
    run.dir = null;
    run.queued = null;
    events.push({ type: "clear" });
    return;
  }
  const next = nextWave(run);
  if (next === null) return;
  run.dust = new Set(run.gentle ?? run.layout.waves[next]);
  run.wave = next;
  run.fumbles = 0;
  run.gentle = null;
  // 끝없이 도는 판에서 한 바퀴 돌아온 묶음의 양말은 다시 떨어지지 않는다(이미 먹었거나 그대로 있다)
  const isFirstVisit = run.eaten <= GOAL;
  if (isFirstVisit) for (const sock of run.layout.socks[next]) run.falling.add(sock);
  events.push({ type: "wave", wave: next });
  if (next >= BALL_WAVE && run.ball === null) {
    const { cell, dir } = run.layout.ball;
    run.ball = newBall(cell, dir);
    events.push({ type: "ball", cell });
  }
}

// 이번 묶음에서 여러 번 박았으면, 다음 묶음은 청소기가 설 자리(가장 멀리 남은 먼지) 옆에서 한 줄로 이어지게 깐다 —
// 찾아갈 길과 꺾을 일이 줄어든다. 손이 가야 먹는 것은 그대로라, 보지 않고 미는 손은 덕을 못 본다
function gentleWave(run: Run): readonly number[] | null {
  const next = nextWave(run);
  if (next === null || !isStruggling(run)) return null;
  let last = run.at;
  for (const cell of run.dust) if (gap(run.at, cell) >= gap(run.at, last)) last = cell;
  const blocked = new Set([...run.socks, ...run.falling, ...run.layout.socks[next], ...run.dust]);
  blocked.delete(last);
  return gentleTrail(run.layout.room, last, blocked);
}

// 쉬운 묶음을 받을 손인가: 이번 묶음에서 박았지만, 보지 않고 미는 손만큼 많이 박지는 않았다
function isStruggling(run: Run): boolean {
  return !run.isEndless && run.fumbles >= GENTLE_AFTER && run.fumbles <= GENTLE_UNTIL;
}

// 다음에 깔릴 묶음. 목표가 있는 판은 마지막 묶음 뒤가 없고, 끝없는 판은 둘째 묶음으로 돌아간다
function nextWave(run: Run): number | null {
  if (run.wave + 1 < WAVES) return run.wave + 1;
  return run.isEndless ? 1 : null;
}

// 떨어지려는 양말은 청소기(가고 있으면 닿을 칸)에서 충분히 멀 때 놓인다
function settleSocks(run: Run) {
  if (run.falling.size === 0) return;
  const ahead = run.dir === null ? null : stepFrom(run.at, run.dir),
    spot = ahead ?? run.at;
  for (const sock of run.falling) {
    const isFar = gap(spot, sock) >= SOCK_CLEARANCE && gap(run.at, sock) >= SOCK_CLEARANCE;
    if (!isFar || run.dust.has(sock)) continue;
    run.falling.delete(sock);
    run.socks.add(sock);
  }
}
