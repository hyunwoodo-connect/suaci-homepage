import { powerOf, speedFor } from "./push";
import type { Round } from "./round";
import { BUDGE, CATCH_ARM, CHOCK_SPEED } from "./rules";

// 대신 하는 손의 머리 — 판을 읽고 "지금 무엇을 할까"를 정한다(테스트의 손 모형과 개발용 읽기 창이 같이 쓴다).
// 손은 이 답에 저마다의 서툶(늦음·들쭉날쭉한 세기)을 얹는다

/** 지금 할 손짓: 그 세기로 쓸기 · 톡 누르기 · 기다리기 */
export type Advice = { do: "swipe"; power: number } | { do: "tap" } | { do: "wait" };

const WAIT: Advice = { do: "wait" };
/** 빈 칸 가운데보다 이만큼 앞을 겨눈다(모자란 쪽이 넘치는 쪽보다 싸다) */
const AIM_SHORT = 0.15;

/** 잘하는 손이 지금 할 손짓 */
export function advise(round: Round, now: number): Advice {
  if (round.isCleared || round.isLeaving || round.isScooting || round.isTied(now)) return WAIT;
  const { car, mode, job, make, ground } = round,
    gap = round.rear - round.heroAt;
  if (mode === "warn") return WAIT;
  if (mode === "runaway") return gap <= CATCH_ARM - 0.4 ? { do: "swipe", power: 0.7 } : WAIT;
  if (mode === "roll" && ground.slope > 0) {
    const isSlow = Math.abs(car.v) <= CHOCK_SPEED * 0.8;
    return isSlow && round.isOverBay ? { do: "tap" } : WAIT;
  }
  if (!round.isInReach) return WAIT;
  // 굴러가는 차에는 모자란 빠르기만 보탠다
  const rolling = Math.max(0, car.v),
    left = job.bay - AIM_SHORT - car.s,
    far = Math.max(0, left),
    wanted = speedFor(far, ground),
    lacking = wanted - rolling,
    power = powerOf(lacking, make.mass),
    least = powerOf(BUDGE, make.mass);
  if (power < least) return mode === "roll" ? WAIT : { do: "swipe", power: least * 1.05 };
  return { do: "swipe", power: Math.min(1, power) };
}
