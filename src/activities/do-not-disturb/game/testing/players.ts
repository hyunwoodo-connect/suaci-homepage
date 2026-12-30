import { seeded } from "@/lib/game-kit/random";

import type { Item, Round } from "../round";
import { GRAVITY, beginStroke, slashRound, startRound, stepRound } from "../round";

// 판정에 붙여 한 판을 끝까지 노는 사람 모형(테스트만 쓴다). 보고 → 반응하고 → 길을 따라 긋고 → 쉰다.
// 기록은 판의 시간이다 — 껐을 때의 잠깐 멈춤은 기록에 들지 않는다

/** 사람 하나: 알아보는 데 걸리는 시간·한 획의 시간·획 사이 쉼·손의 흔들림(m)·반가운 것을 알아보고 피할 확률 */
export interface Player {
  react: number;
  stroke: number;
  rest: number;
  aim: number;
  avoid: number;
  seeNice: number;
  /** 묶음이 다 나올 때까지 기다렸다 한 획에 긋는다 */
  isPatient?: boolean;
  /** 하나씩 누르기만 한다 */
  isTapper?: boolean;
  /** 보지 않고 아무 데나 긋는다 */
  isWild?: boolean;
}

export const MACHINE: Player = {
  react: 0.11,
  stroke: 0.08,
  rest: 0.02,
  aim: 0,
  avoid: 1,
  seeNice: 1,
};
export const GOOD: Player = {
  react: 0.3,
  stroke: 0.16,
  rest: 0.12,
  aim: 0.05,
  avoid: 0.95,
  seeNice: 1,
};
export const MASTER: Player = { ...GOOD, rest: 0.08, aim: 0.04, avoid: 1, isPatient: true };
export const USUAL: Player = {
  react: 0.5,
  stroke: 0.24,
  rest: 0.28,
  aim: 0.09,
  avoid: 0.8,
  seeNice: 0.9,
};
export const NEWBIE: Player = {
  react: 0.75,
  stroke: 0.32,
  rest: 0.5,
  aim: 0.14,
  avoid: 0.5,
  seeNice: 0.6,
};
/** 아주 느린 손 */
export const SLOWEST: Player = {
  react: 1,
  stroke: 0.4,
  rest: 0.9,
  aim: 0.16,
  avoid: 0.4,
  seeNice: 0.5,
};
/** 긋지 않고 하나씩 콕콕 누르기만 하는 손 */
export const TAPPER: Player = {
  react: 0.4,
  stroke: 0.05,
  rest: 0.16,
  aim: 0.04,
  avoid: 1,
  seeNice: 1,
  isTapper: true,
};
export const WILD: Player = { ...MACHINE, stroke: 0.12, rest: 0.03, isWild: true };

/** 한 판의 결과 */
export interface Played {
  seconds: number;
  round: Round;
}

interface Spot {
  x: number;
  y: number;
}

const DT = 1 / 60;

/** 그 사람이 한 판을 논다. watch 는 프레임마다 판을 들여다본다 */
export function play(
  player: Player,
  seed: number,
  goal = 120,
  watch?: (round: Round) => void,
): Played {
  const round = startRound(goal, seeded(seed)),
    rand = seeded(seed * 7 + 3);
  let busy = 0,
    path: Spot[] | null = null,
    progress = 0,
    last: Spot = { x: 0, y: 0 };
  while (!round.isCleared && round.time < 300) {
    stepRound(round, DT);
    watch?.(round);
    if (path) {
      progress += DT / player.stroke;
      const here = along(path, progress);
      slashRound(round, last.x, last.y, here.x, here.y);
      last = here;
      if (progress >= 1) {
        path = null;
        busy = player.rest * (0.7 + rand() * 0.6);
      }
    } else if (busy > 0) busy -= DT;
    else {
      path = player.isWild ? wildPath(rand) : planPath(player, round, rand);
      if (!path) continue;
      progress = 0;
      [last] = path;
      beginStroke(round);
    }
  }
  return { seconds: round.time, round };
}

/** 여러 판의 기록(초)을 작은 것부터 */
export function times(player: Player, games = 20): number[] {
  const list: number[] = [];
  for (let seed = 1; seed <= games; seed += 1) list.push(play(player, seed * 101).seconds);
  return list.sort((a, b) => a - b);
}

/** 가운데 값 */
export function median(sorted: number[]): number {
  return sorted[Math.floor(sorted.length / 2)];
}

/* ─── 내부 ─────────────────────────── */

function along(path: Spot[], progress: number): Spot {
  const t = Math.min(1, progress) * (path.length - 1),
    i = Math.min(path.length - 2, Math.floor(t)),
    f = t - i;
  return {
    x: path[i].x + (path[i + 1].x - path[i].x) * f,
    y: path[i].y + (path[i + 1].y - path[i].y) * f,
  };
}

function wildPath(rand: () => number): Spot[] {
  const spot = () => ({ x: (rand() - 0.5) * 1.5, y: 0.9 + rand() * 1.9 });
  return [spot(), spot()];
}

// 보이는 일 알림을 왼쪽부터 꿰는 길. 반가운 것 곁의 것은 (조심하는 만큼) 뺀다
function planPath(player: Player, round: Round, rand: () => number): Spot[] | null {
  const seen = round.items.filter((item) => item.age >= player.react && item.y > 0.5);
  const isComing = round.queue.length > 0 || round.items.some((item) => item.age < player.react);
  if (player.isPatient && isComing) return null;
  const nice = seen.filter((item) => item.isNice && rand() < player.seeNice);
  const isNear = (a: Item, b: Item) => Math.hypot(a.x - b.x, a.y - b.y) < 0.45;
  const targets = seen
    .filter((item) => !item.isNice)
    .filter((item) => !nice.some((other) => isNear(item, other)) || rand() > player.avoid)
    .sort((a, b) => a.x - b.x);
  if (targets.length === 0) return null;
  if (player.isTapper) targets.length = 1;
  const lead = player.stroke * 0.5,
    reach = player.isTapper ? 0.01 : 0.22;
  const wobble = () => gauss(rand) * player.aim;
  const spots = targets.map((item) => ({
    x: item.x + item.vx * lead + wobble(),
    y: item.y + (item.vy - (GRAVITY * lead) / 2) * lead + wobble(),
  }));
  const first = spots[0],
    final = spots[spots.length - 1];
  return [{ x: first.x - reach, y: first.y }, ...spots, { x: final.x + reach, y: final.y }];
}

function gauss(rand: () => number): number {
  let sum = 0;
  for (let i = 0; i < 4; i += 1) sum += rand();
  return (sum - 2) / 0.58;
}
