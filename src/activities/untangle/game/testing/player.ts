import { CAT_TELL_AT, EDGE_PAD, HALF_H, HALF_W, WIND_INTRO } from "../rules";
import type { Round } from "../round";
import {
  dragTo,
  grabAt,
  release,
  resetClock,
  shooCat,
  spin,
  startRound,
  stepRound,
} from "../round";
import { fewestToRestore, seeded } from "../shuffle";

// 사람 흉내와 기계. 판정(round)을 진짜 손처럼 집고 끌고 놓아서 한 판을 끝까지 돈다 — 한 판이 얼마나 걸리는지 재는 데 쓴다

/** 흉내 낼 사람 */
export interface Player {
  /** 새 줄을 받고 읽는 시간(초) — 쏟아지는 동안 읽은 것은 뺀 값 */
  parse: number;
  /** 한 번 옮기기 전에 생각하는 시간(초, 구슬 6개 기준) */
  think: number;
  /** 풀리는 쪽으로 옮길 확률 — 나머지는 헛손질 */
  wit: number;
  /** 반짝임을 보고 따를 확률 */
  heed: number;
  /** 놓는 자리가 빗나가는 정도(m) */
  slop: number;
  /** 손이 움직이는 빠르기(m/초) */
  hand: number;
  /** 감으라는 것을 알아채기까지(초) · 돌리는 빠르기(바퀴/초) */
  notice: number;
  whirl: number;
  /** 고양이 발을 보고 쫓기까지 걸리는 시간(초). 음수면 쫓을 줄 모른다 */
  shoo: number;
}

/** 잘하는 사람, 보통 사람, 서툰 사람 */
export const SKILLED: Player = {
    parse: 0.35,
    think: 0.42,
    wit: 0.93,
    heed: 1,
    slop: 0.02,
    hand: 2.6,
    notice: 0.3,
    whirl: 3,
    shoo: 0.5,
  },
  CASUAL: Player = {
    parse: 0.8,
    think: 0.95,
    wit: 0.72,
    heed: 0.9,
    slop: 0.035,
    hand: 1.8,
    notice: 0.8,
    whirl: 2,
    shoo: 1.2,
  },
  CLUMSY: Player = {
    parse: 1.4,
    think: 1.6,
    wit: 0.45,
    heed: 0.8,
    slop: 0.05,
    hand: 1.2,
    notice: 1.6,
    whirl: 1.2,
    shoo: -1,
  };

/** 한 판의 결과 */
export interface Played {
  seconds: number;
  isCleared: boolean;
  moves: number;
  swats: number;
  helped: number;
  /** 손댈 수 없이 구경만 한 시간(줄이 펴지고 쏟아지는 동안) */
  watched: number;
  stage: number;
}

const DT = 1 / 30;

/** 이 사람이 한 판을 끝까지(길어도 limit 초) 논다 */
export function playHuman(player: Player, seed: number, limit = 240): Played {
  const round = startRound(seed),
    rand = seeded(seed * 31 + 5);
  runDeal(round);
  let wait = 0,
    watched = 0,
    target: { x: number; y: number } | null = null,
    finger = { x: 0, y: 0 },
    stage = -1;
  while (round.phase !== "done" && round.time < limit) {
    round.events.length = 0;
    if (round.phase === "deal" || round.phase === "snap") watched += DT;
    if (round.phase === "wind") {
      if (round.phaseTime > WIND_INTRO + player.notice) spin(round, player.whirl * DT);
    } else if (round.phase === "play") {
      if (stage !== round.stageAt) {
        stage = round.stageAt;
        wait = player.parse * (0.7 + rand() * 0.6);
        target = null;
      }
      const isCatDue = player.shoo >= 0 && round.stageTime >= CAT_TELL_AT + player.shoo;
      if (isCatDue) shooCat(round);
      if (round.held < 0 && !target) {
        wait -= DT;
        if (wait <= 0 && round.crossings > 0) {
          const move = choose(round, player, rand);
          if (grabAt(round, round.beads[move.bead].x, round.beads[move.bead].y) >= 0) {
            target = move;
            finger = { x: round.beads[move.bead].x, y: round.beads[move.bead].y };
          }
          // 반짝이는 대로 옮길 때는 생각할 것이 적다
          const size = (0.6 + round.beads.length * 0.08) * (round.hint?.isPlaced ? 0.45 : 1);
          wait = player.think * size * (0.6 + rand() * 0.8);
        }
      } else if (target) {
        const dx = target.x - finger.x,
          dy = target.y - finger.y,
          gap = Math.hypot(dx, dy),
          step = player.hand * DT,
          share = gap > step ? step / gap : 1;
        finger = { x: finger.x + dx * share, y: finger.y + dy * share };
        dragTo(round, finger.x, finger.y);
        const bead = round.beads[round.held];
        const isThere = gap <= step && Math.hypot(bead.x - bead.goalX, bead.y - bead.goalY) < 0.02;
        if (isThere) {
          release(round);
          target = null;
        }
      }
    }
    stepRound(round, DT);
  }
  return {
    seconds: round.time,
    isCleared: round.phase === "done",
    moves: round.moves,
    swats: round.swats,
    helped: round.helped,
    watched,
    stage: round.stageAt,
  };
}

/** 고리만 따라가는 손: 스스로는 아무것도 풀지 않고, 놓을 자리가 보일 때만 그대로 옮긴다 */
export function playFollower(seed: number, limit = 400): Played {
  const lazy: Player = { ...CASUAL, wit: 0, heed: 1, shoo: -1 },
    round = startRound(seed);
  runDeal(round);
  let rest = 0;
  while (round.phase !== "done" && round.time < limit) {
    round.events.length = 0;
    rest -= DT;
    if (round.phase === "wind" && round.phaseTime > WIND_INTRO + lazy.notice)
      spin(round, lazy.whirl * DT);
    const { hint } = round;
    if (round.phase === "play" && hint?.isPlaced && round.held < 0 && rest <= 0) {
      grabAt(round, round.beads[hint.bead].x, round.beads[hint.bead].y);
      dragTo(round, hint.x, hint.y);
      release(round);
      // 보고 집어 옮기는 데 걸리는 시간
      rest = 0.9;
    }
    stepRound(round, DT);
  }
  return {
    seconds: round.time,
    isCleared: round.phase === "done",
    moves: round.moves,
    swats: round.swats,
    helped: round.helped,
    watched: 0,
    stage: round.stageAt,
  };
}

/** 틀리지 않는 기계: 답을 알고, 생각하지 않고, 손가락이 순간 이동한다. 구슬의 빠르기와 연출만이 이것을 늦춘다 */
export function playPerfect(seed: number): Played {
  const round = startRound(seed),
    dt = 1 / 120;
  runDeal(round);
  let watched = 0;
  while (round.phase !== "done" && round.time < 240) {
    round.events.length = 0;
    if (round.phase === "deal" || round.phase === "snap") watched += dt;
    if (round.phase === "wind") spin(round, 1);
    if (round.phase === "play" && round.crossings > 0 && round.held < 0) {
      for (const bead of fewestToRestore(round.knot, round.homes, round.beads)) {
        if (round.beads[bead].isGliding) continue;
        grabAt(round, round.beads[bead].x, round.beads[bead].y);
        dragTo(round, round.homes[bead].x, round.homes[bead].y);
        release(round);
      }
    }
    stepRound(round, dt);
  }
  return {
    seconds: round.time,
    isCleared: round.phase === "done",
    moves: round.moves,
    swats: round.swats,
    helped: round.helped,
    watched,
    stage: round.stageAt,
  };
}

/** 마구 끄는 손: 아무 데나 집어 아무 데나 놓고, 쉬지 않는다 */
export function playMash(seed: number, limit: number): Played {
  const round = startRound(seed),
    rand = seeded(seed * 17 + 3),
    dt = 1 / 60;
  runDeal(round);
  const anywhere = () => ({
    x: (rand() * 2 - 1) * (HALF_W - EDGE_PAD),
    y: (rand() * 2 - 1) * (HALF_H - EDGE_PAD),
  });
  let hold = 0;
  while (round.phase !== "done" && round.time < limit) {
    round.events.length = 0;
    if (round.phase === "wind") spin(round, 1);
    if (round.phase === "play") {
      hold -= dt;
      if (round.held < 0) {
        const from = anywhere();
        grabAt(round, from.x, from.y);
        const to = anywhere();
        dragTo(round, to.x, to.y);
        hold = rand() * 0.3;
      } else if (hold <= 0) release(round);
    }
    stepRound(round, dt);
  }
  return {
    seconds: round.time,
    isCleared: round.phase === "done",
    moves: round.moves,
    swats: round.swats,
    helped: round.helped,
    watched: 0,
    stage: round.stageAt,
  };
}

/** 가운데 값과 열에 아홉이 드는 값 */
export function spread(values: readonly number[]): { median: number; p90: number; min: number } {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    median: sorted[Math.floor(sorted.length / 2)],
    p90: sorted[Math.floor(sorted.length * 0.9)],
    min: sorted[0],
  };
}

/* ─── 내부 ─────────────────────────── */

// 첫 줄이 쏟아지는 것은 시계가 돌기 전이다(첫 손길에 시계를 켠다)
function runDeal(round: Round) {
  while (round.phase === "deal") stepRound(round, DT);
  resetClock(round);
}

function choose(round: Round, player: Player, rand: () => number) {
  const { hint, beads, homes } = round;
  const noise = () => (rand() * 2 - 1) * player.slop;
  if (hint?.isPlaced && rand() < player.heed)
    return { bead: hint.bead, x: hint.x + noise(), y: hint.y + noise() };
  // 구슬만 반짝일 때: 어느 구슬인지는 알지만 어디에 놓을지는 스스로 찾는다
  if (hint && rand() < player.heed * player.wit)
    return { bead: hint.bead, x: hint.x + noise(), y: hint.y + noise() };
  const due = fewestToRestore(round.knot, homes, beads);
  if (due.length > 0 && rand() < player.wit) {
    const bead = due[Math.floor(rand() * due.length)];
    return { bead, x: homes[bead].x + noise(), y: homes[bead].y + noise() };
  }
  const free = beads.map((_, i) => i).filter((i) => !beads[i].isPinned),
    bead = free[Math.floor(rand() * free.length)],
    angle = rand() * Math.PI * 2,
    far = 0.15 + rand() * 0.25;
  return {
    bead,
    x: Math.max(-0.43, Math.min(0.43, beads[bead].x + Math.cos(angle) * far)),
    y: Math.max(-0.55, Math.min(0.55, beads[bead].y + Math.sin(angle) * far)),
  };
}
