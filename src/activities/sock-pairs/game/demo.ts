import * as THREE from "three";

import type { Point } from "./hud";

// 시작 시연: 처음 한 짝을 들기 전에는 손 그림이 같은 무늬 두 짝을 차례로 누른다 — 첫 짝이 들리고, 둘째를 누르면 그것이 들썩인다.
// 글을 읽지 않아도 "같은 것 둘을 차례로 누른다"가 보인다

/** 시연의 한 바퀴(ms)와 그 안의 박자(0..1): 첫 짝을 누를 때 · 둘째 짝을 누를 때 · 손을 거둘 때 */
const LAP_MS = 2600,
  FIRST = 0.28,
  SECOND = 0.62,
  END = 0.86;
/** 손가락이 눌려 있는 길이(0..1) */
const PRESS = 0.1;

/** 시연의 한 순간 */
export interface DemoFrame {
  /** 손 그림의 자리(쉬는 동안은 null)와 누르는 정도(0·1) */
  finger: Point | null;
  press: number;
  /** 첫 짝이 들려 있나 · 둘째 짝이 들썩이나 */
  isFirstUp: boolean;
  isSecondUp: boolean;
}

/** 지금(now ms) 시연이 보일 것. from·to: 두 짝의 화면 자리 */
export function demoAt(now: number, from: Point, to: Point): DemoFrame {
  const lap = (now % LAP_MS) / LAP_MS,
    // 첫 짝 위에 머물다가 둘째 짝으로 미끄러져 간다
    leave = FIRST + 0.08,
    arrive = SECOND - 0.04,
    slide = THREE.MathUtils.smoothstep(lap, leave, arrive),
    at = { x: from.x + (to.x - from.x) * slide, y: from.y + (to.y - from.y) * slide },
    isFirstDown = lap > FIRST && lap < FIRST + PRESS,
    isSecondDown = lap > SECOND && lap < SECOND + PRESS;
  return {
    finger: lap < END ? at : null,
    press: isFirstDown || isSecondDown ? 1 : 0,
    isFirstUp: lap > FIRST && lap < END,
    isSecondUp: lap > SECOND && lap < END,
  };
}
