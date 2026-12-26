// 보는 눈: 누가 언제 복도의 어디를 보고 있나. 복도는 한 줄(s — 층 입구에서 엘리베이터 쪽으로 몇 m)이고, 눈은 그 줄의 한 토막을 본다.
// 시각만 주면 답이 정해진다(난수 없음) — 같은 층은 늘 같은 박자라 외워서 빨라질 수 있고, 화면(watchers)과 판정(round)이 같은 답을 쓴다

/** 보는 눈의 종류: 책상에서 의자를 돌리는 동료 · 문을 열고 내다보는 팀장 · 복도를 훑는 카메라 · 복도를 오가는 팀장 */
export type WatcherKind = "desk" | "door" | "camera" | "patrol";

/** 복도에 놓인 눈 하나 */
export interface Watcher {
  kind: WatcherKind;
  /** 복도의 어디(m) */
  at: number;
  /** 왼쪽 벽(-1)·오른쪽 벽(1) */
  side: -1 | 1;
  /** 박자를 얼마나 밀어 시작하나(초) */
  offset: number;
  /** 딴 데 보는 길이가 번번이 달라지나(책상·문) — 3층부터는 박자를 외워서 지나갈 수 없다 */
  isUneven?: boolean;
}

/** 지금 무엇을 하나: 딴 데를 본다 · 곧 본다(예고) · 본다 */
export type GazeState = "rest" | "tell" | "look";

/** 한 순간의 눈: 상태, 그 상태가 얼마나 지났나(0..1), 보는 토막(from..to) */
export interface Gaze {
  state: GazeState;
  ratio: number;
  from: number;
  to: number;
}

/** 복도의 한 토막(m) */
export interface Span {
  from: number;
  to: number;
}

/** 박자가 있는 눈: 딴 데 보기·예고·보기의 길이(초)와, 보는 토막의 반(m) */
interface Beat {
  rest: number;
  tell: number;
  look: number;
  reach: number;
}

const BEATS: Readonly<Record<"desk" | "door", Beat>> = {
  desk: { rest: 1.7, tell: 0.6, look: 1.3, reach: 1.6 },
  door: { rest: 1.9, tell: 0.5, look: 1.0, reach: 1.9 },
};
/** 딴 데 보는 길이에 차례로 곱하는 수. 난수가 아니라 정해진 차례라 같은 층은 누구에게나 같다(평균은 1) */
const EVEN: readonly number[] = [1],
  UNEVEN: readonly number[] = [1, 0.65, 1.35];
/** 카메라: 훑는 폭(가운데에서 m)·보는 동그라미 반지름(m)·한 번 오가는 시간(초) */
const CAMERA_SWING = 2.1,
  CAMERA_REACH = 0.9,
  CAMERA_PERIOD = 4.4;
/** 오가는 팀장: 걷는 폭(가운데에서 m)·한쪽으로 걷는 시간과 돌아서는 시간(초)·앞으로 보는 토막(m) */
const PATROL_SWING = 2.6,
  PATROL_WALK = 3.4,
  PATROL_TURN = 0.7,
  PATROL_NEAR = 0.2,
  PATROL_FAR = 2.8;

/** 오가는 팀장이 그 시각에 선 자리와 보는 쪽(facing: 1 = 엘리베이터 쪽). turn 은 돌아서는 정도(0..1, 걷는 동안 0) */
export function patrolAt(w: Watcher, time: number): { s: number; facing: -1 | 1; turn: number } {
  const half = PATROL_WALK + PATROL_TURN;
  const at = time + w.offset,
    round = half * 2,
    t = wrap(at, round);
  const isBack = t >= half;
  const local = isBack ? t - half : t;
  const share = local / PATROL_WALK,
    walked = Math.min(1, share);
  const along = -PATROL_SWING + walked * PATROL_SWING * 2;
  const rest = local - PATROL_WALK,
    turn = Math.max(0, rest) / PATROL_TURN;
  return { s: w.at + (isBack ? -along : along), facing: isBack ? -1 : 1, turn };
}

/** 그 시각의 눈 */
export function gazeAt(w: Watcher, time: number): Gaze {
  if (w.kind === "camera") {
    const phase = ((time + w.offset) / CAMERA_PERIOD) * Math.PI * 2;
    const center = w.at + Math.sin(phase) * CAMERA_SWING;
    return { state: "look", ratio: 0, from: center - CAMERA_REACH, to: center + CAMERA_REACH };
  }
  if (w.kind === "patrol") {
    const { s, facing, turn } = patrolAt(w, time);
    // 돌아서는 동안은 아무 데도 보지 않는다 — 대신 돌아설 쪽의 토막을 예고한다(돌자마자 자리가 불쑥 생기지 않게)
    const isTurning = turn > 0,
      ahead = isTurning ? -facing : facing;
    const near = s + PATROL_NEAR * ahead,
      far = s + PATROL_FAR * ahead;
    const state = isTurning ? "tell" : "look";
    return { state, ratio: turn, from: Math.min(near, far), to: Math.max(near, far) };
  }
  const beat = BEATS[w.kind];
  const span: Span = { from: w.at - beat.reach, to: w.at + beat.reach };
  const stretches = w.isUneven ? UNEVEN : EVEN;
  const busy = beat.tell + beat.look,
    rests = stretches.reduce((sum, stretch) => sum + beat.rest * stretch, 0),
    round = rests + busy * stretches.length;
  const at = time + w.offset;
  let t = wrap(at, round);
  for (const stretch of stretches) {
    const rest = beat.rest * stretch;
    if (t < rest + busy) return beatAt(beat, rest, t, span);
    t -= rest + busy;
  }
  // 소수 오차로 끝을 넘으면 처음이다
  return { state: "rest", ratio: 0, ...span };
}

/** 그 눈이 언제든 볼 수 있는 토막 모두(층을 짤 때 서로 겹치지 않게, 들켰을 때 그 앞으로 돌려보내는 데 쓴다) */
export function reachOf(w: Watcher): Span {
  let half = CAMERA_SWING + CAMERA_REACH;
  if (w.kind === "patrol") half = PATROL_SWING + PATROL_FAR;
  if (w.kind === "desk" || w.kind === "door") half = BEATS[w.kind].reach;
  return { from: w.at - half, to: w.at + half };
}

/** 그 자리를 지금 보고 있나 */
export function isSeeing(gaze: Gaze, s: number): boolean {
  return gaze.state === "look" && s >= gaze.from && s <= gaze.to;
}

/* ─── 내부 ─────────────────────────── */

// 박자 한 바퀴 안의 그 시각(t): 딴 데 보기(rest 초) → 예고 → 보기
function beatAt(beat: Beat, rest: number, t: number, span: Span): Gaze {
  if (t < rest) return { state: "rest", ratio: t / rest, ...span };
  const told = t - rest;
  if (told < beat.tell) return { state: "tell", ratio: told / beat.tell, ...span };
  return { state: "look", ratio: (told - beat.tell) / beat.look, ...span };
}

// 음수도 0..length 로 감는다
function wrap(value: number, length: number): number {
  return ((value % length) + length) % length;
}
