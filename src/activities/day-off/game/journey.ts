import { smooth } from "@/lib/game-kit/maths";

import type { Borders } from "./scenery";

// 여정: 도장을 모은 만큼 구간이 넘어간다. 경계는 넘어가는 순간 저 앞에 그어지고, 하늘빛은 그 경계가 다가오며 물든다

/** 이만큼 모으면 다음 구간으로(목표의 비율): 구름 위로 · 바다로 */
const TO_CLOUD = 0.28,
  TO_SEA = 0.6;
/** 경계를 긋는 거리(m, 비행기 앞) — 화면 밖 먼 곳이라 풍경이 눈앞에서 바뀌지 않는다 */
const AHEAD = 75;
/** 경계의 이만큼 앞에서부터 하늘빛이 넘어가기 시작해 이만큼의 길에 걸쳐 다 넘어간다(m) */
const TINT_BEFORE = 55,
  TINT_SPAN = 70;

/** 아직 경계가 없는 여정 */
export function startJourney(): Borders {
  return { city: Infinity, cloud: Infinity };
}

/** 모은 비율(0..1)과 지금의 자리(m)로 경계를 긋는다 */
export function advanceJourney(borders: Borders, progress: number, x: number) {
  if (progress >= TO_CLOUD && borders.city === Infinity) borders.city = x + AHEAD;
  if (progress >= TO_SEA && borders.cloud === Infinity) {
    // 구름 구간이 너무 짧지 않게
    const least = borders.city + 60;
    const ahead = x + AHEAD;
    borders.cloud = Math.max(least, ahead);
  }
}

/** x 에서의 구간(0 빌딩 숲 … 1 구름 위 … 2 바다와 노을) */
export function moodAt(borders: Borders, x: number): number {
  const toCloud = (x - borders.city + TINT_BEFORE) / TINT_SPAN,
    toSea = (x - borders.cloud + TINT_BEFORE) / TINT_SPAN;
  return smooth(toCloud) + smooth(toSea);
}
