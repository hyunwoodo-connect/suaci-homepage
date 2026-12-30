import { pointAt } from "../path";
import type { Outcome, Round } from "../round";
import { drag, lift, nextSticker, press } from "../round";
import { LAND } from "../tapes";

// 테스트가 쓰는 손: 테이프를 따라 긋는 손과 마구 휘젓는 손

/** 한 상자를 긋는 손의 버릇: 한 번에 가는 길이와 선에서 흔들리는 폭(상자 칸) */
export interface Hand {
  step: number;
  wobble: number;
  random: () => number;
}

/** 지금 상자를 테이프 따라 긋는다. 상자가 뜯기거나(open·clear) 삐끗하면(slip) 그 결과를 돌려준다. 손은 뗀다.
 * 파손주의 스티커가 있으면 바로 앞에서 손을 떼어 건너뛰고 이어 긋는다 */
export function traceBox(round: Round, hand: Hand, finger = 1): Outcome {
  press(round, finger);
  for (let guard = 0; guard < 5000; guard += 1) {
    if (!round.knife) break;
    const stop = stopBefore(round);
    if (round.cut >= stop - 0.01) {
      lift(round, finger);
      press(round, finger);
      continue;
    }
    const next = Math.min(round.cut + hand.step, stop),
      aim = pointAt(round.tape.line, next),
      shakeX = (hand.random() - 0.5) * 2 * hand.wobble,
      shakeY = (hand.random() - 0.5) * 2 * hand.wobble,
      out = drag(round, finger, aim.x - round.knife.x + shakeX, aim.y - round.knife.y + shakeY);
    if (out === "astray") {
      lift(round, finger);
      return "slip";
    }
    if (out === "slip" || out === "open" || out === "clear") {
      lift(round, finger);
      return out;
    }
  }
  lift(round, finger);
  return "none";
}

/** 아직 안 넘은 스티커가 있으면 손을 뗄 자리(건너뛰는 자리의 한가운데, 길이). 없으면 끝없이 멀다 */
export function stopBefore(round: Round): number {
  const sticker = nextSticker(round.tape, round.cut);
  if (!sticker) return Infinity;
  return sticker.from - LAND / 2;
}

/** 깔끔한 손: 흔들림 없이 끝까지 */
export const STEADY: Hand = { step: 6, wobble: 0, random: () => 0.5 };

/** 마구 휘젓는다: 눌렀다 뗐다 하며 아무 쪽으로나 moves 번 움직인다. 뜯은 상자의 수를 돌려준다 */
export function scribble(
  round: Round,
  random: () => number,
  moves: number,
  reach = 60,
  liftRate = 0.08,
): number {
  let finger = 1;
  press(round, finger);
  for (let k = 0; k < moves; k += 1) {
    if (random() < liftRate) {
      lift(round, finger);
      finger += 1;
      press(round, finger);
    }
    drag(round, finger, (random() - 0.5) * 2 * reach, (random() - 0.5) * 2 * reach);
  }
  lift(round, finger);
  return round.opened;
}
