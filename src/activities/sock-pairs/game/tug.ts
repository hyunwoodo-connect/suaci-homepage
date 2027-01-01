import type { Rng } from "@/lib/game-kit/random";

// 줄다리기의 판정(순수 함수). 양말의 저쪽 끝을 무언가가 붙들고 있다 — 힘을 줬다(팽팽) 풀었다(느슨)를 되풀이한다.
// 저쪽이 힘을 주는 동안 손가락을 더 멀리 끌고 있거나 확 당기면 툭 놓치고(한 번 당긴 만큼을 잃는다),
// 한 번 딸려 나온 뒤에는 당긴 손을 그 자리에 둬도 된다 — 거기서 더 당기면 다음 번이다.
// 손가락을 발끝 쪽으로 늦춰 기다리다가 느슨해진 틈에 끝까지 확 당기면 한 번 딸려 나온다. 버티는 수만큼 당기면 뽑힌다.
// 힘을 주는 길이는 버틸 때마다 크게 다르다(0.6~2.6초) — 박자를 외워서는 못 맞추고, 풀리는 순간을 보고 당겨야 한다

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
  /** 헛당긴 뒤 당김을 안 받는 남은 시간(ms) — 연타로는 틈을 못 찾는다 */
  deafMs: number;
  /** 아깝게 늦은 수: 풀린 틈을 보고 당겼는데 막 다시 붙든 참이었다 */
  nears: number;
  /** 이미 딸려 나온 만큼(끄는 정도). 당긴 손을 그 자리에 둬도 다시 팽팽해지지 않는다 — 거기서 더 당기면 다음 번이다 */
  given: number;
  /** 당긴 손놀림이 마저 나가는 남은 시간(ms) — 그동안 더 나간 만큼은 같은 당김으로 친다 */
  swingMs: number;
}

/** 한 걸음에 일어난 일: 없음 · 한 번 딸려 나옴 · 다 뽑힘 · 놓침 · 헛당김(틈을 놓치고 막 붙들 때 당겼다 — 벌은 없고, 잠깐 당김을 안 받는다) */
export type TugStep = "none" | "yank" | "out" | "slip" | "late";

/** 끄는 정도(손가락이 끈 거리 ÷ 다 끄는 거리)의 두 선: 이보다 늦추면 무리가 없고, 여기까지 당기면 뽑힌다 */
export const EASE_LINE = 0.45,
  YANK_LINE = 1;
/** 저쪽이 붙드는 데 걸리는 시간 · 끝까지 당긴 채 버티면 놓치기까지 · 늦추면 무리가 가시는 시간(ms) */
export const CATCH_MS = 450,
  SNAP_MS = 300,
  CALM_MS = 600;
/** 한 번 당긴 손이 마저 나가는 시간(ms): 이 안에 더 나간 거리는 새로 당긴 것이 아니다 */
const SWING_MS = 300;
/** 헛당긴 뒤 당김을 안 받는 시간(ms) */
export const DEAF_MS = 350;
/** 버티는 시간의 범위(ms): 느슨한 틈보다 훨씬 넓게 흩어져, 어떤 고정 박자로도 다 맞출 수 없다 */
const SHORTEST_HOLD_MS = 600,
  HOLD_SPREAD_MS = 2000,
  LESSON_TURN = 2,
  LESSON_HOLD_MS = 1500;

/** 넣은 켤레의 수마다 버티는 횟수 — 처음 둘은 그냥 뽑히고, 뒤로 갈수록 질기다(가장 질긴 것이 셋) */
const HOLD_COUNTS = [0, 0, 1, 2, 2, 2, 3, 2, 3, 3, 3, 3] as const;
/** 같은 양말에서 이만큼 놓치면 느슨한 틈이 이만큼 길어진다 — 굼뜬 손도 끝내 뽑는다. 더는 안 늘어난다 */
const EASE_AFTER_SLIPS = 4,
  EASED_SLACK = 1.5;
/** 풀렸다가 다시 붙든 지 이 안에(ms) 당긴 것은 아깝게 늦은 것이다. 한 판에 이만큼 쌓여도 느슨한 틈이 같은 만큼 길어진다 — 보고 당기지만 손이 느린 사람도 끝내 뽑는다 */
const NEAR_MS = 200,
  EASE_AFTER_NEARS = 3;

/** 그 차례의 양말이 버티는 박자. 버티는 시간은 버틸 때마다 0.6~2.6초에서 뽑고, 느슨한 틈은 뒤로 갈수록 조금 짧다 */
export function makeBeat(count: number, rng: Rng): Beat {
  const last = HOLD_COUNTS.length - 1,
    turn = Math.min(count, last),
    slackMs = 820 - turn * 18,
    draw = () => {
      const hold = SHORTEST_HOLD_MS + rng() * HOLD_SPREAD_MS;
      return Math.round(hold);
    },
    // 처음 버티는 양말은 늘 같은 길이로 버틴다 — HOLD 와 PULL! 을 한 번씩 천천히 본다
    isLesson = turn === LESSON_TURN,
    holds = Array.from({ length: HOLD_COUNTS[turn] }, () => (isLesson ? LESSON_HOLD_MS : draw()));
  return { holds, slackMs };
}

/** 그 양말에서 slips 번 놓쳤거나 이 판에서 nears 번 아깝게 늦은 뒤의 박자: 네 번 놓치거나 세 번 아깝게 늦으면 느슨한 틈이 1.5배로 길어진다(둘이 겹쳐도 1.5배다. 버티는 시간은 그대로다) */
export function easedBeat(beat: Beat, slips: number, nears = 0): Beat {
  if (slips < EASE_AFTER_SLIPS && nears < EASE_AFTER_NEARS) return beat;
  return { holds: beat.holds, slackMs: beat.slackMs * EASED_SLACK };
}

/** 막 잡았다 */
export function startTug(): Tug {
  return { stage: 0, sinceMs: 0, strain: 0, pull: 0, deafMs: 0, nears: 0, given: 0, swingMs: 0 };
}

/** 저쪽이 지금 주는 힘(0 = 느슨, 1 = 팽팽). 붙드는 순간 이미 반은 팽팽하고 곧 다 차오른다. 풀리는 것은 한순간이다 — 보이는 그대로 당기면 된다 */
export function tensionAt(beat: Beat, tug: Tug): number {
  const hold = beat.holds[tug.stage];
  if (hold === undefined) return 0;
  const phase = tug.sinceMs % (hold + beat.slackMs);
  if (phase >= hold) return 0;
  const rise = 0.5 + (phase / CATCH_MS) * 0.5;
  return Math.min(1, rise);
}

/** 지금 느슨한가(확 당길 때) */
export function isSlack(beat: Beat, tug: Tug): boolean {
  const hold = beat.holds[tug.stage];
  if (hold === undefined) return true;
  return tug.sinceMs % (hold + beat.slackMs) >= hold;
}

/** dtMs 만큼 흘렀다. reach: 손가락이 지금 끈 정도. tug 를 고치고 일어난 일을 돌려준다 */
export function stepTug(beat: Beat, tug: Tug, reach: number, dtMs: number): TugStep {
  // 손을 늦추면 딸려 나온 만큼도 따라 줄어, 늦춘 손은 늘 무리 없는 자리에 있다
  const beyond = reach - EASE_LINE,
    slackened = Math.max(0, beyond);
  const isSwinging = tug.swingMs > 0,
    swingLeft = tug.swingMs - dtMs;
  tug.swingMs = Math.max(0, swingLeft);
  tug.given = isSwinging ? slackened : Math.min(tug.given, slackened);
  const pull = reach - tug.given,
    need = beat.holds.length,
    isDeaf = tug.deafMs > 0,
    hasYanked = !isDeaf && tug.pull < YANK_LINE && pull >= YANK_LINE,
    eased = tug.strain - dtMs / CALM_MS,
    calmed = Math.max(0, eased),
    lost = tug.stage - 1;
  tug.pull = pull;
  const deafLeft = tug.deafMs - dtMs;
  tug.deafMs = Math.max(0, deafLeft);
  if (isSlack(beat, tug)) {
    tug.strain = calmed;
    if (pull >= YANK_LINE && !isDeaf) {
      tug.given = slackened;
      tug.swingMs = SWING_MS;
      tug.pull = reach - tug.given;
      tug.stage += 1;
      tug.sinceMs = 0;
      tug.strain = 0;
      return tug.stage >= need ? "out" : "yank";
    }
    tug.sinceMs += dtMs;
    return "none";
  }
  const past = (pull - EASE_LINE) / (YANK_LINE - EASE_LINE),
    over = Math.max(0, past),
    // 막 붙드는 동안은 아직 힘이 약하다 — 당긴 손을 늦출 틈
    hold = beat.holds[tug.stage] ?? 0,
    phase = tug.sinceMs % (hold + beat.slackMs),
    grip = phase / CATCH_MS,
    caught = Math.min(1, grip),
    force = over * caught * caught;
  // 저쪽이 단단히 붙든 뒤에 확 당기면 그대로 놓친다
  if (hasYanked && caught >= 1) tug.strain = 1;
  const isLate = hasYanked && caught < 1,
    hasLoosened = tug.sinceMs >= hold + beat.slackMs;
  if (isLate && hasLoosened && phase < NEAR_MS) tug.nears += 1;
  if (over > 0) tug.strain += (force * dtMs) / SNAP_MS;
  else tug.strain = calmed;
  tug.sinceMs += dtMs;
  // 헛당겨도 저쪽 박자는 그대로 흐른다(손이 저쪽 시계를 맞출 수 없다) — 대신 잠깐 당김을 안 받는다
  if (isLate) {
    tug.deafMs = DEAF_MS;
    // 헛당긴 손도 그 자리에 둬도 된다 — 거기서 더 당기면 다시 당기는 것이다
    tug.given = slackened;
    tug.swingMs = SWING_MS;
    tug.pull = reach - tug.given;
  }
  if (tug.strain < 1) return isLate ? "late" : "none";
  tug.stage = Math.max(0, lost);
  tug.sinceMs = 0;
  tug.strain = 0;
  return "slip";
}
