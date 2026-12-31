import type { Crane } from "./rules";
import { BODY, CHUTE, FINALE, RAIL, reachOf, ROOM, WORTH } from "./rules";

// 시험용 자동 손: 규칙만으로 한 판을 논다

/** 이번 틱에 하는 것: 수레가 갈 자리와, 손을 뗐나 */
export interface Move {
  aim: number;
  isLetGo: boolean;
}

/** 자동 손 */
export type Hand = (crane: Crane, rng: () => number, dt: number) => Move;

/** 손의 솜씨 */
export interface Skill {
  /** 눈으로 본 때와 손이 움직이는 때의 차이(초) */
  lag: number;
  /** 겨눈 자리에서 빗나가는 정도(m) */
  blur: number;
  /** 수레를 끄는 빠르기(m/s) */
  pace: number;
  /** 이만큼 품으면 배출구로 간다 */
  want: number;
}

/** 손 모형 셋 */
export const HANDS: Record<"good" | "fair" | "poor", Skill> = {
  good: { lag: 0.1, blur: 0.03, pace: 1.7, want: 3 },
  fair: { lag: 0.2, blur: 0.08, pace: 1.5, want: 2 },
  poor: { lag: 0.35, blur: 0.115, pace: 1, want: 2 },
};

/** 그 자리에 떨어지면 품는 값 */
function worthAt(crane: Crane, x: number, after: number): number {
  let worth = 0;
  for (const toy of crane.toys) {
    if (!crane.canCatch(toy)) continue;
    const away = crane.xOf(toy, after) - x,
      off = Math.abs(away);
    if (toy.kind === "cactus" && off < 0.2) worth -= 6;
    if (toy.kind !== "cactus" && off < reachOf(toy.kind) + 0.03)
      worth += WORTH[toy.kind] * (1.2 - off);
  }
  return worth;
}

/** 보고 겨누는 손 */
export function player({ lag, blur, pace, want }: Skill): Hand {
  let aim = 0,
    goal = 0,
    off = 0,
    ready = 0,
    think = 0,
    wasHanging = false,
    // 더 잡을 것이 마땅치 않으면 가진 것만 넣으러 간다
    isPoor = false;
  return (crane, rng, dt) => {
    const isHanging = crane.phase === "hang",
      isFull =
        crane.held.length >= Math.min(ROOM, want) ||
        crane.held.some((toy) => toy.kind === "king") ||
        (crane.stage === FINALE && crane.held.length > 0);
    if (isHanging && !wasHanging) {
      think = lag + rng() * lag;
      off = (rng() + rng() - 1) * blur * 1.6;
      ready = 0;
    }
    wasHanging = isHanging;
    if (crane.phase === "fall" || crane.phase === "dip") return { aim, isLetGo: false };
    think -= dt;
    const seen = crane.aimed();
    if (crane.held.length === 0) isPoor = false;
    if (isFull || isPoor) goal = CHUTE.x + off * 0.5;
    else if (isHanging) {
      let best = -9;
      for (let x = RAIL.left; x <= BODY.dive; x += 0.05) {
        const away = x - crane.x,
          worth = worthAt(crane, x, 0.5) - Math.abs(away) * 0.4;
        if (worth <= best) continue;
        best = worth;
        const wished = x + off,
          inside = Math.min(BODY.dive, wished);
        goal = Math.max(RAIL.left, inside);
      }
      isPoor = best < 0.5 && crane.held.length > 0;
    }
    const step = pace * dt,
      left = goal - aim;
    const capped = Math.min(step, left);
    aim += Math.max(-step, capped);
    const isGoing = isFull || isPoor,
      tolerance = isGoing ? 0.09 + blur * 0.35 : 0.07 + blur * 0.4,
      away = seen.x - goal,
      isNear = Math.abs(away) < tolerance,
      isOpen = !isGoing || crane.doorAt(seen.after) > 0.5,
      isSide = isGoing === crane.isOverChute;
    if (isHanging && isNear && isOpen && isSide && think <= 0) ready += dt;
    else if (ready > 0) ready += dt;
    const isLetGo = ready >= lag;
    if (isLetGo) {
      ready = 0;
      think = 0.35 + lag;
      off = (rng() + rng() - 1) * blur * 1.6;
    }
    return { aim, isLetGo };
  };
}

/** 한 판을 끝까지(또는 limit 초까지) 논다. 걸린 초를 돌려준다 */
export function play(crane: Crane, hand: Hand, rng: () => number, limit = 300): number {
  const tick = 1 / 120;
  while (!crane.isClear && crane.time < limit) {
    const { aim, isLetGo } = hand(crane, rng, tick);
    crane.advance(tick, aim);
    if (isLetGo) crane.release();
  }
  return crane.time;
}

/** 꼼수: 끝에서 끝까지 끌고 놓기를 되풀이한다 */
export function swiper(round: number): Hand {
  let left = round,
    side = 1;
  return (_crane, rng, dt) => {
    left -= dt;
    const aim = side * 9,
      isLetGo = left <= 0;
    if (isLetGo) {
      // 사람의 손은 박자가 조금씩 어긋난다
      left = round * (0.94 + rng() * 0.12);
      side = -side;
    }
    return { aim, isLetGo };
  };
}

/** 꼼수: 아무 데나 마구 끌고 놓는다 */
export function masher(round: number): Hand {
  let time = 0,
    aim = 0;
  return (_crane, rng, dt) => {
    time += dt;
    if (time < round) return { aim, isLetGo: false };
    time = 0;
    aim = rng() * 2.4 - 1;
    return { aim, isLetGo: true };
  };
}
