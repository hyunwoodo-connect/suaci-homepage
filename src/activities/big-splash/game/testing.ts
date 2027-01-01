import type { Diver } from "./rules";
import { offUpright } from "./rules";

// 자동 손: 규칙만으로 한 판을 논다. 테스트가 난이도를 재고, 시작 전의 시연도 이 손이 한다

/** 이번 틱에 누르고 있나 */
export type Hand = (diver: Diver, dt: number) => boolean;

/** 손의 솜씨 */
export interface Skill {
  /** 물까지 이만큼(초) 남으면 펼 때를 찾는다 — 늦게 펼수록 많이 돈다 */
  brave: number;
  /** 떼는 때가 어긋나는 정도(초) */
  jitter: number;
  /** 떨어질 각을 잘못 보는 정도(rad) */
  blur: number;
  /** 편 뒤에 다시 고치기까지 걸리는 시간(초). 고칠 줄 모르면 Infinity */
  lag: number;
}

/** 손 모형 셋 */
export const HANDS: Record<"good" | "fair" | "poor", Skill> = {
  good: { brave: 0.6, jitter: 0.05, blur: 0.2, lag: 0.22 },
  fair: { brave: 0.8, jitter: 0.085, blur: 0.42, lag: 0.34 },
  poor: { brave: 1.05, jitter: 0.13, blur: 0.6, lag: 0.5 },
};

/** 떼고 나서도 몸이 펴지는 동안 더 도는 각은 이 시간(초)만큼 빨리 돈 것과 같다 */
const COAST = 1 / 26;

/** 보고 떼는 손 */
export function player(skill: Skill, rng: () => number): Hand {
  const { brave, jitter, blur, lag } = skill;
  const bell = () => (rng() + rng() + rng() - 1.5) * 1.15;
  let isDown = true,
    delay = -1,
    think = 0,
    tap = 0,
    wrong = 0,
    jump = -1;
  return (diver, dt) => {
    if (diver.phase !== "air") return true;
    if (diver.jumps !== jump) {
      jump = diver.jumps;
      isDown = true;
      delay = -1;
      think = 0;
      tap = 0;
      wrong = bell() * blur;
    }
    const { left, level } = diver,
      slow = level.slow * Math.PI * 2,
      fast = level.fast * Math.PI * 2;
    if (isDown && tap <= 0) {
      const open = diver.angle + (fast - slow) * COAST + slow * left + wrong,
        ahead = open + fast * 0.02;
      // 지금 떼면 똑바로 떨어진다
      const aheadHalves = ahead / Math.PI,
        openHalves = open / Math.PI - 0.06,
        isCrossing = Math.floor(aheadHalves) > Math.floor(openHalves),
        isNow = left < brave && isCrossing;
      if (delay < 0 && isNow && offUpright(open) < 0.22) {
        const late = bell() * jitter;
        delay = Math.max(0, late);
      }
      if (delay < 0 && left < 0.16 + jitter) delay = 0;
      if (delay < 0) return true;
      delay -= dt;
      if (delay > 0) return true;
      isDown = false;
      think = lag;
      return false;
    }
    if (tap > 0) {
      tap -= dt;
      if (tap <= 0) {
        isDown = false;
        think = lag;
      }
      return tap > 0;
    }
    think -= dt;
    if (think > 0 || left < 0.2) return false;
    // 잘못 편 것을 보고 짧게 눌러 고친다
    const seen = diver.angle + slow * left + wrong * 0.6,
      turned = seen / Math.PI,
      short = (Math.ceil(turned) - turned) * Math.PI;
    if (offUpright(seen) < diver.wide * 0.6) return false;
    tap = short / (fast - slow) + bell() * jitter * 0.6;
    tap = Math.max(0.03, tap);
    isDown = true;
    return true;
  };
}

/** 꼼수: 박자만 지켜 누르고 뗀다. 사람의 손은 박자가 조금씩 어긋난다 */
export function masher(down: number, up: number, rng: () => number): Hand {
  let left = down,
    isDown = true;
  return (_diver, dt) => {
    left -= dt;
    if (left <= 0) {
      isDown = !isDown;
      left = (isDown ? down : up) * (0.85 + rng() * 0.3);
    }
    return isDown;
  };
}

/** 한 판을 끝까지(또는 limit 초까지) 논다. 걸린 초를 돌려준다 */
export function play(diver: Diver, hand: Hand, limit = 300): number {
  const tick = 1 / 120;
  diver.begin();
  while (!diver.isClear && diver.time < limit) {
    diver.isHeld = hand(diver, tick);
    diver.advance(tick);
  }
  return diver.time;
}
