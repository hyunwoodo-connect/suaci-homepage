import type { Throw } from "./flick";
import { idealThrow } from "./flick";
import type { Round } from "./round";
import { leadThrow } from "./round";

// 밀어 보라고 보여 주는 시연: 손이 위로 밀리는 동안 점선이 통까지 자라고, 아바타가 팔을 젖힌다.
// 첫 손길 전에 돌고, 첫 골을 넣기 전에 한동안 가만히 있으면 다시 돈다. 글을 읽지 않아도 조작을 알게 하는 것이 목적이다.
// 움직이는 통이 처음 나오면 한 번 더 돈다 — 흰 고리를 노란 고리(종이가 닿을 때 통이 있을 자리)에 맞추는 모습

/** 시연 한 바퀴(초): 나타나기 · 밀기 · 머물기 · 사라지기 */
const APPEAR = 0.25,
  PUSH = 0.8,
  STAY = 0.4,
  LEAVE = 0.3;
/** 첫 골 전에 이만큼 가만히 있으면 다시 보여 준다(초) */
const IDLE_LIMIT = 3.2;

/** 시연 */
export class Guide {
  /** 손의 또렷함(0..1) */
  fade = 0;
  private idle = 0;
  private cycle = 0;
  /** 움직이는 통의 시연을 보여 줬나, 지금 보여 주는 중인가 */
  private isTaught = false;
  private isTeaching = false;
  private readonly shown: Throw = { yaw: 0, power: 0 };

  /** 손님이 화면을 건드렸다 */
  touch() {
    this.idle = 0;
    this.cycle = 0;
    // 손을 댔으면 수업은 끝이다
    if (this.isTeaching) this.isTaught = true;
    this.isTeaching = false;
  }

  /** 처음부터(한 번 더) */
  rest() {
    this.touch();
    this.fade = 0;
    this.isTaught = false;
  }

  /** 한 프레임. 시연 중이면 지금 보여 줄 던지기, 아니면 null */
  update(round: Round, isHeld: boolean, dt: number): Throw | null {
    const isWaiting = round.phase === "aim" && round.made === 0;
    this.idle = isWaiting ? this.idle + dt : 0;
    const isMoving = round.spot.sway > 0;
    this.isTeaching = !isHeld && !this.isTaught && isMoving && round.phase === "aim";
    const isOn = !isHeld && (round.phase === "ready" || this.idle > IDLE_LIMIT || this.isTeaching);
    if (!isOn) {
      this.cycle = 0;
      this.fade = 0;
      return null;
    }
    const whole = APPEAR + PUSH + STAY + LEAVE;
    const turned = this.cycle + dt;
    this.cycle = turned % whole;
    // 수업은 한 바퀴만
    if (this.isTeaching && turned >= whole) {
      this.isTaught = true;
      this.isTeaching = false;
      this.fade = 0;
      return null;
    }
    const pushed = (this.cycle - APPEAR) / PUSH,
      begun = Math.max(0, pushed),
      along = Math.min(1, begun),
      eased = 1 - (1 - along) * (1 - along);
    const leaving = (whole - this.cycle) / LEAVE,
      coming = this.cycle / APPEAR;
    this.fade = Math.min(1, coming, leaving);
    const ideal = isMoving ? leadThrow(round) : idealThrow(round.target, round.spot.wind);
    this.shown.yaw = ideal.yaw;
    this.shown.power = ideal.power * eased;
    return this.shown;
  }
}
