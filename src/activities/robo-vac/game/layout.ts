import { seeded } from "@/lib/game-kit/random";

import type { Dir, Room } from "./room";
import {
  buildRoom,
  COLS,
  DIRS,
  distancesFrom,
  gap,
  isOpen,
  PLAN_COUNT,
  ROWS,
  stepFrom,
  xOf,
  yOf,
} from "./room";
import {
  BALL_CLEARANCE,
  BALL_WAVE,
  PAR_CELLS,
  SOCKS_AT,
  SPEEDS,
  TRAILS,
  WAVE_SIZE,
  WAVES,
} from "./rules";

// 한 판의 배치: 방 하나, 먼지 다섯 묶음, 양말. 판마다 다르지만 "가장 잘 돌았을 때 걸리는 시간"은 늘 같게 맞춘다 —
// 묶음마다 후보를 여럿 깔아 보고, 거기까지의 가장 빠른 시간이 정해 둔 값에 가장 가까운 것을 고른다(먼지 자리의 운이 기록을 가르지 않게)

/** 한 판의 배치 */
export interface Layout {
  room: Room;
  /** 묶음마다 먼지가 놓이는 칸 */
  waves: readonly (readonly number[])[];
  /** 묶음마다 새로 떨어지는 양말의 칸(없는 묶음은 빈 배열) */
  socks: readonly (readonly number[])[];
  /** 공이 굴러 들어오는 칸과 처음 구르는 쪽 */
  ball: { cell: number; dir: Dir };
  /** 박지 않고 가장 짧은 길로 돌았을 때 걸리는 시간(ms) */
  parMs: number;
}

/** 묶음이 끝날 때마다 맞추려는 "가장 빠른 시간"(ms, 처음부터 쌓은 값) — 묶음의 길(PAR_CELLS)을 그 묶음의 빠르기로 간 시간 */
export const PAR_MARKS: readonly number[] = parMarks();

function parMarks(): number[] {
  const marks: number[] = [];
  let soFar = 0;
  PAR_CELLS.forEach((cells, wave) => {
    soFar += (cells * 1000) / SPEEDS[wave];
    marks.push(soFar);
  });
  return marks;
}
/** 판마다 가장 빠른 시간이 이만큼(ms)보다 더 벌어지지 않는다 — layout.test 가 지킨다 */
export const PAR_SPREAD_MS = 400;
/** 묶음마다 깔아 보는 후보의 수 */
const CANDIDATES = 12;
/** 마지막 묶음은 더 많이 깔아 본다 — 여기서 끝 시간이 정해진다 */
const LAST_CANDIDATES = 40;
/** 양말끼리는 대각선으로도 붙지 않는다 — 붙으면 벽이 된다 */
const SOCK_APART = 2;

/** 청소기가 어느 칸에 있을 수 있고, 거기까지 가장 빨리 몇 ms 인가 */
type Ends = ReadonlyMap<number, number>;

/** seed 의 한 판 */
export function makeLayout(seed: number): Layout {
  const random = seeded(seed);
  const pick = random() * PLAN_COUNT,
    plan = Math.floor(pick),
    isMirrored = random() < 0.5,
    room = buildRoom(plan, isMirrored);
  const waves: number[][] = [firstWave(room)],
    socks: number[][] = [[]];
  const avoid = new Set<number>();
  const atStart: Ends = new Map([[room.start, 0]]);
  let ends = sweepEnds(room, atStart, waves[0], avoid, SPEEDS[0]);
  for (let wave = 1; wave < WAVES; wave += 1) {
    const before = waves[wave - 1],
      mark = PAR_MARKS[wave],
      tries = wave === WAVES - 1 ? LAST_CANDIDATES : CANDIDATES;
    let best: Candidate | null = null;
    for (let k = 0; k < tries; k += 1) {
      const candidate = draft(room, random, wave, before, avoid, ends);
      if (!best || offBy(candidate, mark) < offBy(best, mark)) best = candidate;
    }
    if (!best) break;
    waves.push(best.dust);
    socks.push(best.socks);
    for (const sock of best.socks) avoid.add(sock);
    ends = best.ends;
  }
  const robotSpots = waves[BALL_WAVE - 1],
    ball = ballEntry(room, random, robotSpots, avoid);
  return { room, waves, socks, ball, parMs: soonest(ends) };
}

// 공이 들어올 자리: 그때 청소기가 있을 수 있는 칸(바로 앞 묶음의 먼지 자리)에서 가장 먼 빈 칸들 가운데 하나,
// 거기서 가장 길게 트인 쪽으로 구른다
function ballEntry(
  room: Room,
  random: () => number,
  robotSpots: readonly number[],
  socks: ReadonlySet<number>,
): { cell: number; dir: Dir } {
  const reach = (cell: number) => Math.min(...robotSpots.map((spot) => gap(cell, spot)));
  const free = openCells(room).filter((cell) => !socks.has(cell)),
    reaches = free.map(reach),
    farthest = Math.max(...reaches),
    enough = Math.min(BALL_CLEARANCE, farthest),
    spots = free.filter((cell) => reach(cell) >= enough),
    roll = random() * spots.length,
    cell = spots[Math.floor(roll)];
  let dir: Dir = "up",
    longest = -1;
  for (const way of DIRS) {
    const run = openRun(room, cell, way, socks);
    if (run > longest) [dir, longest] = [way, run];
  }
  return { cell, dir };
}

// cell 에서 dir 쪽으로 막히기 전까지 트인 칸의 수
function openRun(room: Room, cell: number, dir: Dir, socks: ReadonlySet<number>): number {
  let count = 0,
    next = stepFrom(cell, dir);
  while (isOpen(room, next) && !socks.has(next)) {
    count += 1;
    next = stepFrom(next, dir);
  }
  return count;
}

/** 깔아 본 묶음 하나 */
interface Candidate {
  dust: number[];
  socks: number[];
  ends: Ends;
}

function offBy(candidate: Candidate, mark: number): number {
  const off = soonest(candidate.ends) - mark;
  return Math.abs(off);
}

function soonest(ends: Ends): number {
  let least = Infinity;
  for (const ms of ends.values()) least = Math.min(least, ms);
  return least;
}

// 첫 묶음은 늘 같다: 한가운데서 위아래로 세 칸, 양옆으로 두 칸. 어느 쪽으로 밀어도 바로 먹고,
// 시작 전에 오래 들여다봐도 얻을 것이 없다
function firstWave(room: Room): number[] {
  const dust: number[] = [];
  const reach: readonly (readonly [(typeof DIRS)[number], number])[] = [
    ["up", 3],
    ["down", 3],
    ["left", 2],
    ["right", 2],
  ];
  for (const [dir, count] of reach) {
    let cell: number | null = room.start;
    for (let k = 0; k < count && cell !== null; k += 1) {
      cell = stepFrom(cell, dir);
      if (cell !== null) dust.push(cell);
    }
  }
  return dust;
}

function draft(
  room: Room,
  random: () => number,
  wave: number,
  before: readonly number[],
  avoid: ReadonlySet<number>,
  ends: Ends,
): Candidate {
  const taken = new Set<number>([...before, ...avoid]);
  const open = openCells(room).filter((cell) => !taken.has(cell));
  shuffle(open, random);
  const dust = layTrails(open, TRAILS[wave] ?? [], random);
  const socks = dropSocks(room, random, SOCKS_AT[wave] ?? 0, dust, before, avoid);
  const blocked = new Set<number>([...avoid, ...socks]);
  return { dust, socks, ends: sweepEnds(room, ends, dust, blocked, SPEEDS[wave]) };
}

// 먼지를 두세 개씩 줄지어 놓는다: 빈 칸에서 시작해 한쪽으로 곧게. 줄이 다 안 놓이면 남은 수는 낱개로 채운다
function layTrails(
  open: readonly number[],
  lengths: readonly number[],
  random: () => number,
): number[] {
  const free = new Set(open);
  const dust: number[] = [];
  for (const length of lengths) {
    const trail = findTrail(open, free, length, random);
    for (const cell of trail) {
      free.delete(cell);
      dust.push(cell);
    }
  }
  for (const cell of open) {
    if (dust.length >= WAVE_SIZE) break;
    if (free.delete(cell)) dust.push(cell);
  }
  return dust;
}

function findTrail(
  open: readonly number[],
  free: ReadonlySet<number>,
  length: number,
  random: () => number,
): number[] {
  const turnBy = random() * DIRS.length,
    first = Math.floor(turnBy);
  for (const head of open) {
    for (let k = 0; k < DIRS.length; k += 1) {
      const dir = DIRS[(first + k) % DIRS.length],
        trail = lineFrom(head, dir, length, free);
      if (trail.length === length) return trail;
    }
  }
  return [];
}

// head 에서 dir 쪽으로 빈 칸이 이어지는 만큼(길어야 length 칸)
function lineFrom(
  head: number,
  dir: (typeof DIRS)[number],
  length: number,
  free: ReadonlySet<number>,
): number[] {
  const trail: number[] = [];
  let cell: number | null = head;
  while (cell !== null && free.has(cell) && trail.length < length) {
    trail.push(cell);
    cell = stepFrom(cell, dir);
  }
  return trail;
}

function openCells(room: Room): number[] {
  const cells: number[] = [];
  for (let cell = 0; cell < COLS * ROWS; cell += 1) if (!room.blocked[cell]) cells.push(cell);
  return cells;
}

function shuffle(list: number[], random: () => number) {
  for (let k = list.length - 1; k > 0; k -= 1) {
    const roll = random() * (k + 1),
      pick = Math.floor(roll);
    [list[k], list[pick]] = [list[pick], list[k]];
  }
}

// 양말은 이번 먼지 바로 옆에 떨어진다(먼지를 먹으러 가다 스치는 자리). 먼지 위·먼젓번 먼지 위(청소기가 서 있을 자리)는 피하고,
// 놓고 나서도 바닥이 한 덩어리로 이어져 있어야 한다
function dropSocks(
  room: Room,
  random: () => number,
  count: number,
  dust: readonly number[],
  before: readonly number[],
  avoid: ReadonlySet<number>,
): number[] {
  if (count === 0) return [];
  const taken = new Set<number>([...dust, ...before, ...avoid, room.start, room.door]);
  const beside = new Set<number>();
  for (const cell of dust) {
    for (const dir of DIRS) {
      const next = stepFrom(cell, dir);
      if (next !== null && !room.blocked[next] && !taken.has(next)) beside.add(next);
    }
  }
  const spots = [...beside];
  shuffle(spots, random);
  const socks: number[] = [];
  for (const spot of spots) {
    if (socks.length === count) break;
    const others = [...avoid, ...socks];
    if (others.some((other) => isClose(spot, other))) continue;
    const blocked = new Set<number>([...others, spot]);
    if (isOnePiece(room, blocked)) socks.push(spot);
  }
  return socks;
}

function isClose(a: number, b: number): boolean {
  const dx = xOf(a) - xOf(b),
    dy = yOf(a) - yOf(b);
  return Math.abs(dx) < SOCK_APART && Math.abs(dy) < SOCK_APART;
}

function isOnePiece(room: Room, blocked: ReadonlySet<number>): boolean {
  const far = distancesFrom(room, room.start, blocked);
  return openCells(room).every((cell) => blocked.has(cell) || far[cell] >= 0);
}

/**
 * 먼지 한 묶음을 가장 빨리 다 먹는 길(모든 차례를 따져 본다): 끝나는 먼지마다 거기서 끝낼 때의 가장 빠른 시간.
 * from 은 이 묶음을 시작할 수 있는 칸들과 그때까지의 시간이다
 */
export function sweepEnds(
  room: Room,
  from: Ends,
  dust: readonly number[],
  avoid: ReadonlySet<number>,
  speed: number,
): Ends {
  const count = dust.length,
    msPerCell = 1000 / speed;
  const far = dust.map((cell) => distancesFrom(room, cell, avoid));
  const cost = (cells: number) => (cells < 0 ? Infinity : cells * msPerCell);
  const all = 1 << count;
  const slots = all * count,
    best = new Float64Array(slots).fill(Infinity);
  for (let j = 0; j < count; j += 1) {
    for (const [cell, ms] of from) {
      const arrive = ms + cost(far[j][cell]),
        slot = (1 << j) * count + j;
      if (arrive < best[slot]) best[slot] = arrive;
    }
  }
  for (let seen = 1; seen < all; seen += 1) {
    for (let last = 0; last < count; last += 1) {
      const so = best[seen * count + last];
      if (so === Infinity) continue;
      for (let next = 0; next < count; next += 1) {
        if (seen & (1 << next)) continue;
        const slot = (seen | (1 << next)) * count + next,
          arrive = so + cost(far[last][dust[next]]);
        if (arrive < best[slot]) best[slot] = arrive;
      }
    }
  }
  const ends = new Map<number, number>();
  const lastRow = (all - 1) * count;
  for (let j = 0; j < count; j += 1) {
    const soon = best[lastRow + j];
    ends.set(dust[j], soon);
  }
  return ends;
}
