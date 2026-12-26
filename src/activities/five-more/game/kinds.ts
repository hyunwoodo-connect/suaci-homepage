import type { Rand, Round, ThingKind } from "./round";

// 무엇이 몇 번째에 솟나: 판마다 섞지만 종류의 수는 같다 — 운이 기록을 가르지 않게

/** 새로 나오는 것은 늘 혼자 처음 보여 준다(휴대폰은 다섯 번째, 도망가는 알람은 열 번째) */
const OPENING: readonly ThingKind[] = [
  ...["clock", "clock", "clock", "clock", "phone"],
  ...["clock", "clock", "phone", "clock", "runner"],
] as ThingKind[];
/** 그 뒤 열여섯은 섞어서 — 휴대폰 여섯, 도망가는 알람 넷, 탁상 알람 여섯 */
const MIDDLE: readonly ThingKind[] = [
  ...["phone", "phone", "phone", "phone", "phone", "phone"],
  ...["runner", "runner", "runner", "runner"],
  ...["clock", "clock", "clock", "clock", "clock", "clock"],
] as ThingKind[];
/** 마지막 넷에는 휴대폰이 없다 — 다 끄고도 다시 울리기를 기다리는 일이 없게 */
const CLOSING: readonly ThingKind[] = ["clock", "clock", "runner", "clock"];

/** 그 차례(stage)에 솟을 종류. 판의 차례표(round.bag)는 처음 물을 때 섞어 둔다 */
export function kindOf(round: Round, stage: number, rand: Rand): ThingKind {
  if (round.bag.length === 0) round.bag = [...OPENING, ...shuffled(MIDDLE, rand), ...CLOSING];
  if (stage < round.bag.length) return round.bag[stage];
  // 끝없이 놀 때
  const dice = rand();
  if (dice > 0.78) return "runner";
  return dice > 0.52 ? "phone" : "clock";
}

/* ─── 내부 ─────────────────────────── */

function shuffled<T>(list: readonly T[], rand: Rand): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const dice = rand() * (i + 1),
      at = Math.floor(dice);
    [out[i], out[at]] = [out[at], out[i]];
  }
  return out;
}
