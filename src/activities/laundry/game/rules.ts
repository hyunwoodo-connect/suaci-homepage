// 빨래 끝의 판정: 갠 빨래 탑을 안고 복도를 걸어 옷장까지 다섯 번 나른다.
// 탑은 가만두면 옆으로 기울어 넘어간다 — 기우는 반대로 밀어 세운다. 곧게 오래 들수록 신이 나 걸음이 빨라지고 기록이 줄어든다

/** 날라야 하는 탑의 수 */
export const TRIPS = 5;
/** 빨래방에서 옷장까지(m) */
export const HALL = 11;
/** 복도 가운데 러그: 탑을 가눈 채(STEADY 안쪽) 밟으면 그 뒤로는 엎어도 여기서 다시 든다.
 * 넘어가는 탑에 끌려 지나친 것은 치지 않는다 — 가만히 있거나 마구 흔들어서는 러그를 얻지 못한다 */
export const RUG = 5.5;
const STEADY = { lean: 0.28, spin: 0.4 } as const;
/** 이만큼 기울면 엎는다(rad) */
export const FALL = 0.62;
/** 탑마다 쌓인 빨래의 수 */
export const PILE = [3, 4, 5, 6, 8] as const;
/** 탑마다 기우는 빠르기(1/s) — 기운 만큼 더 빨리 기운다. 높을수록 금방 넘어간다 */
const TIP = [0.8, 1, 1.2, 1.4, 1.7] as const;
/** 탑마다 저절로 흔들리는 세기(rad/s) */
const SWAY = [0.05, 0.14, 0.2, 0.26, 0.32] as const;
/** 끝까지 밀었을 때 탑이 서는 빠르기(rad/s) — 관성은 없다: 민 만큼 바로 선다(늦게 보는 손도 가눌 수 있게) */
const PUSH = 1.5;
/** 걸음(m/s): 처음에는 STRIDE, 탑을 곧게(CALM 안쪽) 들고 있으면 신이 나서 RUSH 만큼 더 빨라진다.
 * 기울면 신이 식고 걸음도 느려진다. 신이 날수록 탑은 더 흔들린다 — 빨리 가려면 더 잘 가눠야 한다 */
const STRIDE = 1,
  RUSH = 0.95,
  CREEP = 0.4;
const CALM = 0.2,
  ZEST_UP = 0.45,
  ZEST_DOWN = 1.3,
  ZEST_SWAY = 0.5;
/** 같은 탑을 엎을 때마다 흔들림·걸림돌·기우는 빠르기가 이만큼 약해진다(서툰 손도 끝은 본다) — 흔들림은 MERCY_FLOOR,
 * 기우는 빠르기는 첫 탑의 것 아래로는 안 내려간다: 아무리 엎어도 가만두면 넘어간다 */
const MERCY = 0.75,
  MERCY_FLOOR = 0.25;
/** 서툰 손 돕기: 같은 탑을 세 번째 엎은 때부터 엎을 때마다 한 단계씩(HELP_MAX 까지) 탑이 묵직해진다 —
 * 흔들림이 SOFTER 배로 줄고, 민 만큼 서는 빠르기가 HEAVY 배로 느려지고(늦게 보는 손이 지나치게 밀어 반대로 엎지 않게), 기우는 빠르기도 SLOWER 배가 된다.
 * 한번 붙은 돕기는 다음 탑으로 그대로 넘어가고, 그 뒤로는 엎을 때마다 바로 한 단계씩 는다. 한 번도 세 번을 엎지 않은 손에는 없다(잘하는 손의 기록은 그대로).
 * 그래도 가만두면 넘어간다: 기우는 빠르기는 TIP_FLOOR 아래로 안 내려간다 */
const HELP_FROM = 3,
  HELP_MAX = 3,
  SOFTER = 0.75,
  HEAVY = 0.75,
  SLOWER = 0.7,
  TIP_FLOOR = 0.6;
/** 엎은 뒤 다시 개는 시간, 옷장에 넣는 시간(초) */
export const REFOLD = 1.5,
  STOW = 1.7;
/** 다시 들 때 탑이 살짝 기운 채 시작한다(rad) — 가만두면 반드시 넘어간다 */
const START_LEAN = 0.12;
/** 탑을 든 직후 이만큼은 탑이 가만히 있는다(초) — 손이 자리를 잡을 틈 */
export const SETTLE = 0.7;

/** 길에 놓인 것: 밟으면 휘청하는 장난감, 다리에 몸을 비비는 고양이, 복도를 가로질러 오가는 고양이(stroll).
 * side 쪽에서 걸려 탑이 반대쪽으로 쏠린다(-1 왼쪽, 1 오른쪽) */
export interface Bump {
  at: number;
  kind: "toy" | "cat" | "stroll";
  side: -1 | 1;
}

/** 탑마다 길에 놓인 것(기본 차림). 판마다 좌우가 뒤집히고 자리가 조금 밀리고, 종류와 순서가 섞인다(mixUp) — 탑마다의 수와 자리는 같다(기록을 다투므로) */
const BUMPS: readonly (readonly Bump[])[] = [
  [],
  [{ at: 7.6, kind: "toy", side: -1 }],
  [
    { at: 4.2, kind: "stroll", side: 1 },
    { at: 8.2, kind: "toy", side: 1 },
  ],
  [
    { at: 2.8, kind: "toy", side: -1 },
    { at: 6.6, kind: "cat", side: -1 },
    { at: 9.2, kind: "toy", side: 1 },
  ],
  [
    { at: 2.4, kind: "cat", side: 1 },
    { at: 4.6, kind: "toy", side: -1 },
    { at: 7.2, kind: "toy", side: 1 },
    { at: 9.4, kind: "cat", side: -1 },
  ],
];
/** 이 걸음보다 느리게 지나가면 걸리지 않는다(살살 넘어간다, m/s) */
export const TIPTOE = 0.8;
/** 탑이 이 각 안으로 서 있으면 달려도 걸리지 않는다(rad). 걸리면 STALL 초 멈칫한다.
 * 곧은 각이 좁고 멈칫이 길어서, 방해물 앞에서는 살살 가는 쪽이 늘 달리는 쪽보다 빠르다(rules.test 의 400판) */
const STRAIGHT = 0.06,
  STALL = 2.5;
/** 서 있을 때의 흔들림·기욺(걸을 때를 1로) — 멈추면 탑을 가누기 쉽다 */
const STILL = { sway: 0.35, tip: 0.6 } as const;
/** 첫 탑은 이 각을 넘어 기울지 않는다(엎지 않는다, rad) */
const FIRST_CAP = 0.5;
/** 이 판에서 지금 탑의 길에 놓인 것(좌우와 자리를 판에 맞춘 것) */
export function bumpsOf(round: Pick<Round, "trip" | "mirror" | "shift"> & Partial<Mix>): Bump[] {
  const all = round.bumps ?? BUMPS,
    last = all.length - 1,
    trip = Math.min(round.trip, last);
  return all[trip].map((bump) => {
    const side = bump.side * round.mirror > 0 ? 1 : -1,
      at = bump.at + round.shift;
    return { kind: bump.kind, at, side };
  });
}

/** 그 판의 방해물 차림: 탑마다 길에 놓인 것(좌우·밀림을 입히기 전)과 불이 나가는 탑(0부터) */
export interface Mix {
  bumps: readonly (readonly Bump[])[];
  dark: number;
}

/** 방해물을 섞는다: 불이 나가는 탑(3·4번째 중 하나), 고양이가 오가는 탑(2~4번째 중 불이 안 나가는 하나)과 그 자리, 나머지 자리의 오리·고양이.
 * 탑마다 놓인 수와 자리는 그대로다. 첫 탑은 비어 있고 다섯째 탑은 닫히는 문이다. random: 0 이상 1 미만의 수를 주는 것 */
export function mixUp(random: () => number): Mix {
  const pick = (count: number) => Math.floor(random() * count);
  const dark = 2 + pick(2),
    free = [1, 2, 3].filter((trip) => trip !== dark),
    strollTrip = free[pick(free.length)];
  const bumps = BUMPS.map((slots, trip) => {
    const strollAt = trip === strollTrip ? pick(slots.length) : -1;
    // 오리와 고양이는 한 탑에 둘씩까지 있다(소품의 수) — 남은 것 중에서 고른다
    const left = { toy: 2, cat: 2 };
    return slots.map((slot, at): Bump => {
      if (at === strollAt) return { ...slot, kind: "stroll" };
      const isToy = random() * (left.toy + left.cat) < left.toy,
        kind = isToy ? "toy" : "cat";
      left[kind] -= 1;
      return { ...slot, kind };
    });
  });
  return { bumps, dark };
}

/** 걸렸을 때 탑이 쏠리는 각(rad) */
const KICK = { toy: 0.4, cat: 0.34, stroll: 0.34 } as const;

/** 3번째 탑: 고양이가 복도를 가로질러 오간다 — 좌우로 reach(m)까지, 빠르기 rate(rad/s). 길 가운데에서 block(m) 안에 있으면 길을 막은 것이다.
 * 막고 있을 때는 서서 보내거나 살살 지나간다. 비켜 있을 때는 달려도 된다 */
export const STROLL = { reach: 1, rate: 1.4, block: 0.45 } as const;
/** 오가는 고양이가 지금 있는 자리(x, m) — 시계에 묶여 있어 미리 보고 때를 맞출 수 있다 */
export function strollX(round: Pick<Round, "time" | "mirror">): number {
  const phase = round.time * STROLL.rate,
    swing = Math.sin(phase);
  return round.mirror * STROLL.reach * swing;
}

/** 불이 나가는 탑(기본은 4번째, 판마다 섞인다): 복도 가운데(from~to m)에서 불이 나간다. 들어설 때 flicker(m) 동안 깜빡인다 */
export const DARK = { trip: 3, from: 2, to: 9.3, flicker: 0.7 } as const;
const BLINK = [1, 0, 1, 1, 0, 1, 0] as const;
/** 지금 복도의 밝기(0 어둠..1 환함). isSteady: 깜빡이지 않고 한 번에 어두워진다(움직임 줄이기) */
export function lightAt(
  round: Pick<Round, "trip" | "dist"> & Partial<Mix>,
  isSteady = false,
): number {
  const { trip, dist } = round,
    darkTrip = round.dark ?? DARK.trip;
  if (trip !== darkTrip || dist < DARK.from || dist > DARK.to) return 1;
  const into = (dist - DARK.from) / DARK.flicker;
  if (into >= 1 || isSteady) return 0;
  const beats = into * BLINK.length,
    beat = Math.floor(beats);
  return BLINK[beat];
}

/** 섞지 않은 기본 차림 */
const PLAIN: Mix = { bumps: BUMPS, dark: DARK.trip };

/** 5번째 탑: from(m)을 지나면 옷장 문이 저절로 닫히기 시작해 seconds 초 뒤에 다 닫힌다(엎을 때마다 ease 만큼 느려진다).
 * 닫힌 뒤에 닿으면 문이 다시 열리는 reopen 초를 기다린다. 엎으면 문은 다시 열린다 */
export const DOOR = { from: 6, seconds: 6.5, ease: 0.35, reopen: 2 } as const;

/** 엎은 뒤 다시 드는 자리: 같은 탑을 두 번째 엎은 때부터는, 탑을 가눈 채(든 지 GRACE 초가 지나서) 가 본 가장 먼 곳에서 BACK 만큼 물러난 데서 든다.
 * 가만히 두거나 마구 흔드는 손은 GRACE 를 못 버텨 얻는 것이 없다 */
const GRACE = 3.5,
  BACK = 1.5;

/** 한 탑을 나르는 동안 있었던 일: 고양이에 걸렸다 · 장난감에 걸렸다 · 불이 나간 데서 걸리거나 엎었다 · 문이 닫힌 뒤에 닿았다 */
export interface Mark {
  cat: boolean;
  toy: boolean;
  dark: boolean;
  late: boolean;
}

/** 엎은 까닭: 방금 걸린 것 · 불이 나가서(dark) · 그냥 놓쳤다(null) */
export type SpillCause = Bump["kind"] | "dark" | null;
/** 걸린 뒤 이 시간(초) 안에 엎으면 그것에 걸려 엎은 것이다 */
const BLAME_WITHIN = 3.2;

/** 판의 단계: 첫 손길을 기다림 · 걷는 중 · 엎어서 다시 개는 중 · 옷장에 넣는 중 · 다 날랐다 */
export type Phase = "ready" | "walk" | "spill" | "stow" | "done";

/** 한 판 */
export interface Round {
  phase: Phase;
  /** 지금 나르는 탑(0부터) */
  trip: number;
  /** 복도를 걸어온 거리(m) */
  dist: number;
  /** 탑이 기운 각(rad, +가 화면 오른쪽)과 그 빠르기 */
  lean: number;
  spin: number;
  /** 시계(초) — 첫 손길부터 */
  time: number;
  /** 지금 단계에 들어선 뒤(초) */
  since: number;
  /** 이번 탑에서 이미 지난 걸림돌의 수 */
  passed: number;
  /** 엎은 횟수(판 전체)와 이번 탑에서 엎은 횟수 */
  spills: number;
  tripSpills: number;
  /** 이번 탑에서 러그를 얻었는가 */
  hasRug: boolean;
  /** 이번 탑에서 탑을 가눈 채 가 본 가장 먼 곳(m) */
  held: number;
  /** 옷장 문이 열린 정도(1 열림..0 닫힘)와, 닫힌 뒤에 닿았는가 */
  door: number;
  isLate: boolean;
  /** 탑마다 걸린 시간(초) — 넣기를 마친 때에 적는다 */
  laps: number[];
  /** 이 판에서 한 번이라도 밀어 봤는가(손 시연을 고르는 데 쓴다) */
  hasPushed: boolean;
  /** 걸려서 멈칫하는 남은 시간(초) */
  stall: number;
  /** 이 판의 좌우(1 그대로, -1 뒤집힘)와 방해물이 밀린 거리(m) */
  mirror: number;
  shift: number;
  /** 이 판의 방해물 차림: 탑마다 길에 놓인 것과 불이 나가는 탑 */
  bumps: Mix["bumps"];
  dark: number;
  /** 앞 탑에서 넘어온 돕기 단계(서툰 손 돕기) */
  aid: number;
  /** 탑마다 실제로 있었던 일(끝 한 줄이 탓할 것) */
  marks: Mark[];
  /** 마지막으로 걸린 것과 그때(시계, 초) — 엎었을 때 무엇에 걸려 엎었는지 안다 */
  hitKind: Bump["kind"] | null;
  hitAt: number;
  /** 신이 난 정도(0..1)와 지금 걸음(m/s) */
  zest: number;
  pace: number;
}

/** 판에서 일어난 일 */
export type RoundEvent =
  | { type: "bump"; kind: Bump["kind"]; side: Bump["side"] }
  | { type: "dodge"; kind: Bump["kind"]; side: Bump["side"]; isQuick: boolean }
  | { type: "rug" }
  | { type: "spill"; cause: SpillCause }
  | { type: "refolded" }
  | { type: "door" }
  | { type: "arrive"; trip: number; isClean: boolean; isLate: boolean }
  | { type: "next"; trip: number }
  | { type: "clear"; seconds: number };

/** 새 판 */
export function newRound(mirror = 1, shift = 0, mix: Mix = PLAIN): Round {
  return {
    phase: "ready",
    trip: 0,
    dist: 0,
    lean: START_LEAN,
    spin: 0,
    time: 0,
    since: 0,
    passed: 0,
    spills: 0,
    tripSpills: 0,
    hasRug: false,
    held: 0,
    door: 1,
    isLate: false,
    laps: [],
    hasPushed: false,
    stall: 0,
    mirror,
    shift,
    bumps: mix.bumps,
    dark: mix.dark,
    aid: 0,
    marks: [],
    hitKind: null,
    hitAt: 0,
    zest: 0,
    pace: 0,
  };
}

/** 한 걸음 나아간다. push: 손이 미는 쪽과 세기(-1..1, +가 오른쪽) */
export function stepRound(round: Round, dt: number, push: number, drive = 1): RoundEvent[] {
  const events: RoundEvent[] = [];
  if (round.phase === "ready" || round.phase === "done") return events;
  round.time += dt;
  if (push !== 0) round.hasPushed = true;
  round.since += dt;
  if (round.phase === "walk") walk(round, dt, push, drive, events);
  else if (round.phase === "spill") refold(round, events);
  else stow(round, events);
  return events;
}

/** 첫 손길: 시계를 켠다 */
export function begin(round: Round) {
  if (round.phase !== "ready") return;
  round.phase = "walk";
  round.since = 0;
}

/** 목표 없이 계속 논다: 마지막 탑을 끝없이 나른다 */
export function keepGoing(round: Round) {
  round.phase = "walk";
  round.trip = TRIPS - 1;
  round.tripSpills = 0;
  round.hasRug = false;
  round.held = 0;
  lift(round, 0);
}

/** 넣는 동안 문이 다시 열리기를 기다리는 시간(초) — 문이 닫힌 뒤에 닿았을 때만 */
export function stowWait(round: Pick<Round, "isLate">): number {
  return round.isLate ? DOOR.reopen : 0;
}

/** 그 판의 돌아보기: 가장 오래 걸린 탑(0부터)과 그 시간(초). 아직 넣은 탑이 없으면 null */
export function slowest(round: Pick<Round, "laps">): { trip: number; seconds: number } | null {
  const { laps } = round;
  if (laps.length === 0) return null;
  const seconds = Math.max(...laps),
    trip = laps.indexOf(seconds);
  return { trip, seconds };
}

/** 지금 탑의 돕기 단계(0 없음..HELP_MAX): 앞 탑에서 넘어온 것 + 이 탑에서 얻은 것(세 번째 엎은 때부터, 이미 돕기가 붙은 손은 엎을 때마다 하나) */
export function helpOf(round: Pick<Round, "aid" | "tripSpills">): number {
  const fresh = round.tripSpills - HELP_FROM + 1,
    over = round.aid > 0 ? round.tripSpills : fresh,
    earned = Math.max(0, over),
    help = round.aid + earned;
  return Math.min(HELP_MAX, help);
}

/* ─── 내부 ─────────────────────────── */

// 이 탑의 일지(없으면 만든다)
function markOf(round: Round): Mark {
  const { marks, trip } = round;
  marks[trip] ??= { cat: false, toy: false, dark: false, late: false };
  return marks[trip];
}

function walk(round: Round, dt: number, push: number, drive: number, events: RoundEvent[]) {
  const { trip } = round;
  const go = Math.min(1, drive),
    gas = Math.max(0, go),
    swayBy = STILL.sway + (1 - STILL.sway) * gas,
    tipBy = STILL.tip + (1 - STILL.tip) * gas;
  const help = helpOf(round),
    heavy = HEAVY ** help,
    hand = Math.min(1, push),
    force = Math.max(-1, hand) * PUSH * heavy;
  // 저절로 흔들린다: 느린 두 물결을 겹친다(시계에 묶여 있어 같은 손이면 같은 판이 된다)
  const slowPhase = round.time * 1.9 + trip * 1.3,
    quickPhase = round.time * 3.7 + trip * 2.1;
  const slow = Math.sin(slowPhase),
    quick = Math.sin(quickPhase),
    lively = 1 + round.zest * ZEST_SWAY,
    sway = (slow * 0.65 + quick * 0.35) * SWAY[trip] * lively * swayBy;
  const mercy = MERCY ** round.tripSpills,
    calm = Math.max(MERCY_FLOOR, mercy) * SOFTER ** help;
  const isSettling = round.since < SETTLE;
  const slower = SLOWER ** help,
    eased = TIP[trip] * mercy * slower,
    slowed = TIP[0] * slower,
    tipFloor = Math.max(TIP_FLOOR, slowed),
    tip = Math.max(tipFloor, eased) * tipBy;
  round.spin = isSettling ? 0 : tip * round.lean + sway * calm + force;
  round.lean += round.spin * dt;
  // 첫 탑은 엎지 않는다 — 기울어도 끝에서 멈춘다
  const held = Math.min(FIRST_CAP, round.lean);
  if (trip === 0) round.lean = Math.max(-FIRST_CAP, held);
  const isCalm = Math.abs(round.lean) < CALM && !isSettling,
    gain = isCalm ? ZEST_UP : -ZEST_DOWN,
    zest = round.zest + gain * dt;
  const capped = Math.min(1, zest);
  round.zest = Math.max(0, capped);
  const tilt = Math.abs(round.lean) / FALL,
    eager = STRIDE + round.zest * RUSH - tilt * tilt * (STRIDE - CREEP);
  // 걷는 빠르기는 손이 정한다: 위로 밀수록 빨리 가고, 놓으면 선다
  const stride = Math.max(CREEP, eager);
  const stalled = round.stall - dt;
  round.stall = Math.max(0, stalled);
  round.pace = round.stall > 0 ? 0 : stride * gas;
  round.dist += round.pace * dt;
  const bumps = bumpsOf(round);
  while (round.passed < bumps.length && round.dist >= bumps[round.passed].at) {
    const { kind } = bumps[round.passed];
    round.passed += 1;
    // 오가는 고양이는 지금 있는 쪽에서 걸린다. 길에서 비켜 있으면 달려도 걸리지 않는다
    const catX = strollX(round),
      isStroll = kind === "stroll",
      catSide = catX < 0 ? -1 : 1,
      side = isStroll ? catSide : bumps[round.passed - 1].side,
      isClear = isStroll && Math.abs(catX) > STROLL.block;
    // 살살 지나가거나, 탑이 곧게 서 있으면 걸리지 않는다. 흔들리는 채로 달려들면 걸려서 멈칫한다
    const isSlow = round.pace < TIPTOE,
      isStraight = Math.abs(round.lean) < STRAIGHT;
    if (isClear) {
      events.push({ type: "dodge", kind, side, isQuick: true });
      continue;
    }
    if (isSlow || isStraight) {
      events.push({ type: "dodge", kind, side, isQuick: !isSlow });
      continue;
    }
    round.lean -= side * KICK[kind] * calm;
    round.stall = STALL;
    round.hitKind = kind;
    round.hitAt = round.time;
    const mark = markOf(round);
    if (kind === "toy") mark.toy = true;
    else mark.cat = true;
    if (lightAt(round) === 0) mark.dark = true;
    events.push({ type: "bump", kind, side });
  }
  // 묵직해진 탑은 미는 힘도 약하다 — 가눈 것으로 치는 빠르기도 그만큼 좁힌다(마구 흔드는 손이 묵직한 탑에서 자리를 얻지 못하게)
  const still = STEADY.spin * heavy,
    isSteady = Math.abs(round.lean) < STEADY.lean && Math.abs(round.spin) < still;
  if (!round.hasRug && round.dist >= RUG && isSteady) {
    round.hasRug = true;
    events.push({ type: "rug" });
  }
  if (isSteady && round.since >= GRACE) round.held = Math.max(round.held, round.dist);
  closeDoor(round, dt, events);
  if (Math.abs(round.lean) >= FALL) {
    round.phase = "spill";
    round.since = 0;
    round.spills += 1;
    round.tripSpills += 1;
    round.pace = 0;
    const isDark = lightAt(round) === 0,
      isTripped = round.hitKind !== null && round.time - round.hitAt < BLAME_WITHIN,
      unseen: SpillCause = isDark ? "dark" : null,
      cause = isTripped ? round.hitKind : unseen;
    if (isDark) markOf(round).dark = true;
    events.push({ type: "spill", cause });
    return;
  }
  if (round.dist < HALL) return;
  round.dist = HALL;
  round.phase = "stow";
  round.since = 0;
  round.pace = 0;
  round.isLate = round.door <= 0;
  if (round.isLate) markOf(round).late = true;
  events.push({ type: "arrive", trip, isClean: round.tripSpills === 0, isLate: round.isLate });
}

// 마지막 탑: 문이 닫히는 줄을 지나면 문이 저절로 닫혀 간다(서 있어도 닫힌다)
function closeDoor(round: Round, dt: number, events: RoundEvent[]) {
  if (round.trip !== TRIPS - 1 || round.dist < DOOR.from || round.door <= 0) return;
  if (round.door >= 1) events.push({ type: "door" });
  const seconds = DOOR.seconds * (1 + DOOR.ease * round.tripSpills),
    left = round.door - dt / seconds;
  round.door = Math.max(0, left);
}

function refold(round: Round, events: RoundEvent[]) {
  if (round.since < REFOLD) return;
  round.phase = "walk";
  const rug = round.hasRug ? RUG : 0,
    again = round.tripSpills >= 2 ? round.held - BACK : 0,
    from = Math.max(rug, again);
  lift(round, from);
  events.push({ type: "refolded" });
}

function stow(round: Round, events: RoundEvent[]) {
  // 문이 닫힌 뒤에 닿았으면 문이 다시 열리기를 기다린다
  const wait = stowWait(round);
  const reopened = wait > 0 ? round.since / wait : 1;
  if (wait > 0) round.door = Math.min(1, reopened);
  if (round.since < STOW + wait) return;
  const before = round.laps.reduce((sum, lap) => sum + lap, 0);
  const lap = round.time - before;
  round.laps.push(lap);
  if (round.trip + 1 >= TRIPS) {
    round.phase = "done";
    events.push({ type: "clear", seconds: round.time });
    return;
  }
  round.aid = helpOf(round);
  round.trip += 1;
  round.phase = "walk";
  round.tripSpills = 0;
  round.hasRug = false;
  round.held = 0;
  lift(round, 0);
  events.push({ type: "next", trip: round.trip });
}

/** 탑을 다시 든다: from 에서, 살짝 기운 채(엎을 때마다 반대쪽으로) */
function lift(round: Round, from: number) {
  const side = (round.spills + round.trip) % 2 === 0 ? 1 : -1;
  round.dist = from;
  round.lean = START_LEAN * side;
  round.spin = 0;
  round.since = 0;
  round.zest = 0;
  round.stall = 0;
  round.pace = 0;
  round.hitKind = null;
  round.door = 1;
  round.isLate = false;
  round.passed = bumpsOf(round).filter((bump) => bump.at < from).length;
}
