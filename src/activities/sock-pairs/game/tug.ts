import type { Rng } from "./kinds";

// 줄다리기의 판정(순수 함수). 양말의 저쪽 끝을 무언가가 붙들고 있다 — 힘을 줬다(팽팽) 풀었다(느슨)를 되풀이한다.
// 저쪽이 힘을 주는 동안 손가락을 멀리 끌고 있거나 확 당기면 툭 놓치고(한 번 당긴 만큼을 잃는다),
// 손가락을 발끝 쪽으로 늦춰 기다리다가 느슨해진 틈에 끝까지 확 당기면 한 번 딸려 나온다. 버티는 수만큼 당기면 뽑힌다.
// 힘을 주는 길이는 양말마다 다르지만(판마다 다른 박자) 풀리기 직전에 서서히 풀려 눈으로 읽을 수 있다

/** 한 양말의 박자: 버틸 때마다 힘을 주는 시간들(ms)과 풀려 있는 시간(ms). 버팀이 없으면 그냥 뽑힌다 */
export interface Beat {
  holds: readonly number[];
  slackMs: number;
}

/** 당기는 중인 줄다리기 */
export interface Tug {
  /** 지금까지 당겨 낸 수 */
  stage: number;
  /** 이번 힘겨루기가 시작된 뒤 흐른 시간(ms) */
  sinceMs: number;
  /** 버티는 힘에 맞서 쌓인 무리(0..1) — 1 이면 놓친다 */
  strain: number;
  /** 바로 앞 걸음의 끄는 정도 — 힘을 줄 때 확 당겼는지 본다 */
  pull: number;
}

/** 한 걸음에 일어난 일: 없음 · 한 번 딸려 나옴 · 다 뽑힘 · 놓침 · 헛당김(틈을 놓치고 막 붙들 때 당겼다 — 벌은 없고, 놓침처럼 세어 늦는 손의 틈을 늘린다) */
export type TugStep = "none" | "yank" | "out" | "slip" | "late";

/** 끄는 정도(손가락이 끈 거리 ÷ 다 끄는 거리)의 두 선: 이보다 늦추면 무리가 없고, 여기까지 당기면 뽑힌다 */
export const EASE_LINE = 0.45,
  YANK_LINE = 1;
/** 저쪽이 붙드는 데 걸리는 시간 · 풀리기 전 서서히 풀리는 시간 · 끝까지 당긴 채 버티면 놓치기까지 · 늦추면 무리가 가시는 시간(ms) */
export const CATCH_MS = 450,
  FADE_MS = 280,
  SNAP_MS = 300,
  CALM_MS = 600;

/** 넣은 켤레의 수마다 버티는 횟수 — 처음 둘은 그냥 뽑히고, 뒤로 갈수록 질기다(가장 질긴 것이 셋) */
const HOLD_COUNTS = [0, 0, 1, 2, 2, 2, 3, 2, 3, 3, 3, 3] as const;
/** 같은 양말에서 이만큼 놓치면 느슨한 틈이 이만큼 길어진다 — 서툰 손도, 아주 굼뜬 손도 끝내 뽑는다 */
const EASE_AFTER_SLIPS = 2,
  EASED_SLACK = 1.5,
  WIDE_AFTER_SLIPS = 4,
  WIDE_SLACK = 2;

/** 그 차례의 양말이 버티는 박자. 뒤로 갈수록 짧고 빠르다 */
export function makeBeat(count: number, rng: Rng): Beat {
  const last = HOLD_COUNTS.length - 1,
    turn = Math.min(count, last),
    shortest = 950 - turn * 35,
    slack = 720 - turn * 18,
    slackMs = Math.max(520, slack),
    holds = Array.from({ length: HOLD_COUNTS[turn] }, () => Math.round(shortest + rng() * 500));
  return { holds, slackMs };
}

/** 그 양말에서 slips 번 놓친 뒤의 박자: 두 번 놓치면 느슨한 틈이 1.5배, 네 번 놓치면 2배로 길어진다(버티는 시간은 그대로다) */
export function easedBeat(beat: Beat, slips: number): Beat {
  if (slips < EASE_AFTER_SLIPS) return beat;
  const longer = slips < WIDE_AFTER_SLIPS ? EASED_SLACK : WIDE_SLACK,
    slackMs = beat.slackMs * longer;
  return { holds: beat.holds, slackMs };
}

/** 막 잡았다 */
export function startTug(): Tug {
  return { stage: 0, sinceMs: 0, strain: 0, pull: 0 };
}

/** 저쪽이 지금 주는 힘(0 = 느슨, 1 = 팽팽). 붙들 때 차오르고, 풀리기 직전에 서서히 풀린다 */
export function tensionAt(beat: Beat, tug: Tug): number {
  const hold = beat.holds[tug.stage];
  if (hold === undefined) return 0;
  const phase = tug.sinceMs % (hold + beat.slackMs);
  if (phase >= hold) return 0;
  const rise = phase / CATCH_MS,
    fall = (hold - phase) / FADE_MS;
  return Math.min(1, rise, fall);
}

/** 지금 느슨한가(확 당길 때) */
export function isSlack(beat: Beat, tug: Tug): boolean {
  const hold = beat.holds[tug.stage];
  if (hold === undefined) return true;
  return tug.sinceMs % (hold + beat.slackMs) >= hold;
}

/** dtMs 만큼 흘렀다. pull: 지금 끄는 정도. tug 를 고치고 일어난 일을 돌려준다 */
export function stepTug(beat: Beat, tug: Tug, pull: number, dtMs: number): TugStep {
  const need = beat.holds.length,
    hasYanked = tug.pull < YANK_LINE && pull >= YANK_LINE,
    eased = tug.strain - dtMs / CALM_MS,
    calmed = Math.max(0, eased),
    lost = tug.stage - 1;
  tug.pull = pull;
  if (isSlack(beat, tug)) {
    tug.strain = calmed;
    if (pull >= YANK_LINE) {
      tug.stage += 1;
      tug.sinceMs = 0;
      tug.strain = 0;
      return tug.stage >= need ? "out" : "yank";
    }
    tug.sinceMs += dtMs;
    return "none";
  }
  const reach = (pull - EASE_LINE) / (YANK_LINE - EASE_LINE),
    over = Math.max(0, reach),
    // 막 붙드는 동안은 아직 힘이 약하다 — 당긴 손을 늦출 틈. 풀리기 직전의 서서히는 눈에만 보이고 힘은 그대로다
    hold = beat.holds[tug.stage] ?? 0,
    phase = tug.sinceMs % (hold + beat.slackMs),
    grip = phase / CATCH_MS,
    caught = Math.min(1, grip),
    force = over * caught * caught;
  // 저쪽이 단단히 붙든 뒤에 확 당기면 그대로 놓친다
  if (hasYanked && caught >= 1) tug.strain = 1;
  const isLate = hasYanked && caught < 1;
  if (over > 0) tug.strain += (force * dtMs) / SNAP_MS;
  else tug.strain = calmed;
  tug.sinceMs += dtMs;
  // 헛당기면 저쪽이 처음부터 다시 붙든다 — 틈이 길어져도 박자가 건너뛰지 않고, 마구 당기는 손은 틈을 못 본다
  if (isLate) tug.sinceMs = 0;
  if (tug.strain < 1) return isLate ? "late" : "none";
  tug.stage = Math.max(0, lost);
  tug.sinceMs = 0;
  tug.strain = 0;
  return "slip";
}
