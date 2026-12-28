import { lightOf, reachOf } from "./push";
import type { Round } from "./round";
import {
  BAY_HALF,
  CATCH_ARM,
  CHOCK_SPEED,
  DAYS,
  PULL_MOST,
  PUSH_MOST,
  RUNAWAY_SPEED,
} from "./rules";

// 대신 하는 손의 머리 — 판을 읽고 "지금 무엇을 할까"를 정한다(테스트의 손 모형과 개발용 읽기 창이 같이 쓴다).
// 손은 이 답에 저마다의 서툶(늦음·들쭉날쭉한 세기)을 얹는다

/** 지금 할 손짓: 그 빠르기(m/초, 왼쪽이 -)로 끌기 · 댄 채 멈추기 · 손 떼기 · 톡 누르기 */
export type Advice =
  { do: "drag"; speed: number } | { do: "hold" } | { do: "lift" } | { do: "tap" };

/** 손의 눈: 판의 숫자를 다 안다(know) · 화면의 "여기까지" 표시와 차·칸의 자리만 본다(watch) */
export type Eye = "know" | "watch";

const LIFT: Advice = { do: "lift" };
/** 빈 칸 가운데보다 이만큼 앞을 겨눈다(모자란 쪽이 넘치는 쪽보다 싸다) */
const AIM_SHORT = 0.2;
/** 표시가 없는 날, 화면만 보는 손이 미는 빠르기(m/초) — 느려서 칸 앞까지 밀고 가서 놓는다 */
const BLIND_PACE = 2.2;

/**
 * 그 손이 지금 할 손짓. zeal(0..1 남짓)은 미는 빠르기의 배수다 — 서툰 손은 이것이 들쭉날쭉하다.
 * 화면만 보는 손(watch)은 표시가 칸에 닿으면 놓고, 표시가 없는 날은 천천히 칸 앞까지 밀고 간다
 */
export function advise(round: Round, now: number, eye: Eye = "know", zeal = 1): Advice {
  if (round.isCleared || round.isLeaving || round.isScooting || round.isTied(now)) return LIFT;
  const { car, mode, job, make, ground } = round,
    light = lightOf(make.mass),
    full = (PUSH_MOST / light) * zeal;
  if (mode === "warn") return LIFT;
  if (mode === "runaway") {
    // 닿기 조금 전부터 마주 민다
    const lead = CATCH_ARM + RUNAWAY_SPEED * 0.12;
    return round.rear - round.heroAt <= lead ? { do: "drag", speed: full } : LIFT;
  }
  const off = car.s - job.bay,
    isOver = off > BAY_HALF - 0.15;
  if (ground.slope > 0 && mode === "roll") {
    const isSlow = Math.abs(car.v) <= CHOCK_SPEED * 0.8;
    if (isSlow && round.isOverBay) return { do: "tap" };
    return car.v > 0 ? LIFT : { do: "hold" };
  }
  if (isOver) return { do: "drag", speed: -PULL_MOST / light };
  if (mode === "roll" && car.v > 0) return LIFT;
  const goal = job.bay - AIM_SHORT,
    left = goal - car.s;
  if (ground.slope > 0 && left <= 0.1)
    return mode === "push" && car.v === 0 ? LIFT : { do: "hold" };
  if (eye === "watch") return watch(round, full, left);
  const coast = reachOf(car.v, ground);
  if (mode === "push" && coast >= left) return LIFT;
  return { do: "drag", speed: full };
}

/* ─── 내부 ─────────────────────────── */

// 화면만 보는 손: 표시가 칸의 앞쪽 끝을 넘으면 놓는다. 표시가 없으면 천천히 밀다가 칸 앞에서 놓는다
function watch(round: Round, full: number, left: number): Advice {
  const { flag, job, make, ground } = round,
    hasHint = DAYS[round.dayAt].hint > 0;
  if (hasHint) {
    const isThere = flag !== null && flag >= job.bay - BAY_HALF * 0.5;
    return isThere ? LIFT : { do: "drag", speed: full * 0.8 };
  }
  const slow = BLIND_PACE / lightOf(make.mass),
    coast = reachOf(BLIND_PACE, ground);
  return left <= coast ? LIFT : { do: "drag", speed: slow };
}
