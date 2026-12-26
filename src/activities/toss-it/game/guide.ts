import type { Throw } from "./flick";
import { FAR_REACH, HAND, NEAR_REACH, launch } from "./flick";
import type { FlightEvent, Target } from "./flight";
import { rimHeight, stepBall } from "./flight";
import type { Round } from "./round";

// 밀어 보라고 보여 주는 시연: 손이 위로 밀리는 동안 점선이 통까지 자라고, 아바타가 팔을 젖힌다.
// 첫 손길 전에 돌고, 첫 골을 넣기 전에 한동안 가만히 있으면 다시 돈다. 글을 읽지 않아도 조작을 알게 하는 것이 목적이다

/** 시연 한 바퀴(초): 나타나기 · 밀기 · 머물기 · 사라지기 */
const APPEAR = 0.25,
  PUSH = 0.8,
  STAY = 0.4,
  LEAVE = 0.3;
/** 첫 골 전에 이만큼 가만히 있으면 다시 보여 준다(초) */
const IDLE_LIMIT = 3.2;
const noEvents: FlightEvent[] = [];

/** 시연 */
export class Guide {
  /** 손의 또렷함(0..1) */
  fade = 0;
  private idle = 0;
  private cycle = 0;
  private readonly shown: Throw = { yaw: 0, power: 0 };

  /** 손님이 화면을 건드렸다 */
  touch() {
    this.idle = 0;
    this.cycle = 0;
  }

  /** 처음부터(한 번 더) */
  rest() {
    this.touch();
    this.fade = 0;
  }

  /** 한 프레임. 시연 중이면 지금 보여 줄 던지기, 아니면 null */
  update(round: Round, isHeld: boolean, dt: number): Throw | null {
    const isWaiting = round.phase === "aim" && round.made === 0;
    this.idle = isWaiting ? this.idle + dt : 0;
    const isOn = !isHeld && (round.phase === "ready" || this.idle > IDLE_LIMIT);
    if (!isOn) {
      this.cycle = 0;
      this.fade = 0;
      return null;
    }
    const whole = APPEAR + PUSH + STAY + LEAVE;
    this.cycle = (this.cycle + dt) % whole;
    const pushed = (this.cycle - APPEAR) / PUSH,
      begun = Math.max(0, pushed),
      along = Math.min(1, begun),
      eased = 1 - (1 - along) * (1 - along);
    const leaving = (whole - this.cycle) / LEAVE,
      coming = this.cycle / APPEAR;
    this.fade = Math.min(1, coming, leaving);
    const ideal = idealThrow(round.target);
    this.shown.yaw = ideal.yaw;
    this.shown.power = ideal.power * eased;
    return this.shown;
  }
}

/** 바람이 없을 때 그 통에 들어가는 던지기(몇 번 고쳐 겨눈다) */
export function idealThrow(target: Target): Throw {
  const dx = target.x - HAND.x,
    dz = HAND.z - target.z,
    reach = Math.hypot(dx, dz),
    span = FAR_REACH - NEAR_REACH,
    top = rimHeight(target);
  const yaw = Math.atan2(dx, dz);
  let power = (reach - NEAR_REACH) / span;
  for (let i = 0; i < 5; i += 1) {
    const ball = launch({ yaw, power });
    for (let step = 0; step < 900; step += 1) {
      stepBall(ball, null, 0, noEvents);
      if (ball.vy < 0 && ball.y <= top) break;
    }
    const gone = ball.x - HAND.x,
      flown = ball.z - HAND.z,
      landed = Math.hypot(gone, flown);
    power += (reach - landed) / span;
  }
  return { yaw, power };
}
