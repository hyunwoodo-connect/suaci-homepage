import { LOST_WORD } from "./copy";
import type { Hero } from "./hero";
import type { Hud } from "./hud";
import type { Round } from "./rules";

// 마지막 한 짝. 열한 켤레를 넣으면 빈 바닥에 한 짝만 떨어진다 — 짝이 없다. 나는 머리를 긁다가("한 짝 어디 갔지?")
// 제 발을 들어 본다: 거기 신겨 있다. 눈치 빠른 사람은 기다리지 않고 바로 발을 누른다

/** 한 짝만 남은 뒤: 머리를 긁기 시작할 때 · 발을 들어 볼 때(ms) */
const PUZZLED_MS = 1200,
  REVEAL_MS = 3400;

/** 마지막 한 짝을 찾는 장면 */
export class LastSock {
  /** 한 짝만 남은 때(ms). 아니면 null */
  private since: number | null = null;
  private hasAsked = false;

  constructor(private readonly hud: Hud) {}

  /** 새 판 */
  reset() {
    this.since = null;
    this.hasAsked = false;
  }

  /** 한 프레임. isOver: 끝 장면인가 */
  update(now: number, round: Round, hero: Hero, isOver: boolean) {
    if (!round.isFootLeft || isOver) {
      this.reset();
      hero.liftFoot(false);
      return;
    }
    this.since ??= now;
    const waited = now - this.since,
      isHeld = round.picked === round.footId,
      isHinted = round.hintAt(now) === round.footId;
    if (waited > PUZZLED_MS && !this.hasAsked) {
      this.hasAsked = true;
      hero.scratch(1.6);
      this.hud.say(LOST_WORD, 2);
    }
    hero.liftFoot(waited > REVEAL_MS || isHeld || isHinted);
  }
}
