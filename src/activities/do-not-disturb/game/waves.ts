import { NICE_KINDS, WORK_KINDS, isNice } from "./kinds";
import type { Item, Queued, Rand, Round, RoundEvent } from "./round";

// 묶음을 짜고 쏘아 올린다: 언제 몇 개가(빠르기·상한·차례), 어느 칸에서 얼마나 높이.
// 한 묶음은 한꺼번에 부채꼴로 튀어나온다 — 이웃한 칸은 한 박자 늦게, 그만큼 느리게 나서 나는 내내 나란히 떨어져 있다.
// 반가운 것은 맨 끝 칸에서 가장 먼저, 가장 높이 난다 — 일 알림을 꿰는 획이 그 밑으로 지나간다

/** 알림이 튀어나오는 폰의 높이·사라지는 높이(m) */
export const PHONE_Y = 0.95,
  EXIT_Y = 0.12;
/** 반가운 것이 이 높이 아래로 내려오는 동안에는 새 알림이 튀어나오지 않는다(m) */
const LANDING_Y = 2;
/** 떨어지는 빠르기(m/s²) — 느긋해야 여러 개를 한 획에 꿸 수 있다 */
export const GRAVITY = 3.1;
/** 꼭대기 높이의 범위(m) — 엄지가 닿는 화면 가운데에서 꺾인다 */
const APEX_LOW = 1.85,
  APEX_HIGH = 2.6;
/** 꼭대기는 화면 위 단추 줄에서 이만큼 아래(m), 꼭대기 높이의 폭은 적어도 이만큼(m) */
const HEADROOM = 0.35,
  APEX_SPAN = 0.45;
/** 가만히 둬도 나오는 빠르기(초당 일 알림 수): 처음·1초마다 느는 만큼, LATE_FROM 초 뒤로는 더 가파르게, 끝 */
const RATE_START = 0.7,
  RATE_GROW = 0.01,
  LATE_FROM = 45,
  LATE_GROW = 0.06,
  RATE_TOP = 4;
/** 그 시각까지 나올 수 있는 일 알림의 상한: 처음 몇 개 + 초당 몇 개 + 뒤로 갈수록 가파르게 */
const CAP_START = 1,
  CAP_RATE = 1.6,
  CAP_CURVE = 0.024;
/** 묶음이 정해지고 튀어나오기까지(초) — 폰이 먼저 울린다. 상한에 걸리면 길게는 MAX_LEAD 까지 미리 울린다 */
const BEAT = 0.4,
  MAX_LEAD = 1.2;
/** 묶음의 차례 [일 알림 수, 반가운 것 수]: 하나씩 → 반가운 것이 혼자 한 번 → 점점 여럿 */
const OPENING: readonly Wave[] = [
  [1, 0],
  [2, 0],
  [2, 0],
  [3, 0],
  [0, 1],
  [3, 0],
  [3, 1],
  [4, 0],
  [3, 1],
  [4, 0],
  [4, 1],
  [5, 0],
];
/** 그 뒤로 되풀이되는 차례 — 반가운 것이 낀 묶음 사이에는 늘 일 알림만 나오는 묶음을 둔다(앞선 반가운 것이 도착할 틈) */
const LOOP: readonly Wave[] = [
  [4, 0],
  [4, 1],
  [3, 0],
  [5, 1],
  [4, 0],
  [4, 2],
  [3, 0],
  [5, 1],
];
/** 반가운 것이 혼자 나온 뒤 다음 묶음을 미루는 만큼(알림 수) */
const ALONE = 0.5;
/** 떨어질 자리까지의 거리 가운데 이만큼은 벌어진 채로 튀어나온다 */
const START_SPREAD = 0.9;
/** 한 묶음이 나오는 두 가지: 줄줄이(하나씩 STAGGER 초 사이로), 우르르(이웃한 칸끼리만 BURST 초 어긋나게 한꺼번에) */
const STAGGER = 0.2,
  BURST = 0.08;
/** 반가운 것은 같은 묶음의 일 알림보다 이만큼 먼저 난다(초) — 먼저 올라 내내 그 위에 떠 있다 */
const NICE_AHEAD = 0.2;
/** 반가운 것 하나가 낀 묶음은 이만큼에 한 번만 끝 칸, 나머지는 한가운데로. 가운데로 치는 너비(반너비의 몇 배) */
const MID_CYCLE = 3,
  MID_SPAN = 0.3;
/** 반가운 것의 칸은 일 알림의 칸보다 이만큼 넓다(배) */
const NICE_LANE = 1.3;

/** 한 묶음: [일 알림 수, 반가운 것 수] */
export type Wave = readonly [number, number];

/** 그 시각에 일 알림이 저절로 나오는 빠르기(초당) */
export function rateAt(time: number): number {
  const late = time > LATE_FROM ? time - LATE_FROM : 0,
    grown = RATE_START + RATE_GROW * time + LATE_GROW * late;
  return Math.min(RATE_TOP, grown);
}

/** 그 시각까지 나올 수 있는 일 알림의 상한 — 아무리 빨리 꺼도 이보다 많이 나오지 않는다 */
export function capAt(time: number): number {
  return CAP_START + CAP_RATE * time + CAP_CURVE * time * time;
}

/** n 번째(0부터) 묶음 */
export function waveAt(index: number): Wave {
  if (index < OPENING.length) return OPENING[index];
  return LOOP[(index - OPENING.length) % LOOP.length];
}

/** 상한 안에서 이 묶음이 튀어나올 수 있는 가장 이른 때까지(초). 한참 멀면 null — 아직 정하지 않는다 */
export function leadFor(round: Round, work: number): number | null {
  for (let lead = BEAT; lead <= MAX_LEAD; lead += 0.05) {
    const when = round.time + lead,
      room = capAt(when) - round.spawned;
    if (room >= work) return lead;
  }
  return null;
}

/** 한 묶음을 짠다: lead 초 뒤에 한꺼번에 부채꼴로. 반가운 것은 양 끝 칸에서 가장 높이 — 나는 내내 일 알림과 떨어져 있다 */
export function planWave(round: Round, lead: number) {
  const { rand } = round;
  const [work, nice] = waveAt(round.waves);
  // 반가운 것이 혼자 나온 뒤에는 잠깐 조용하다 — 무엇인지 볼 틈
  round.budget = work > 0 ? 0 : -ALONE;
  round.rush = work > 0 ? null : 0;
  round.hasMissed = false;
  round.whiffs = 0;
  round.spawned += work;
  round.waves += 1;
  if (nice === 1 && work > 1) round.singles += 1;
  // 칸: 반가운 것은 왼쪽 끝·오른쪽 끝, 하나뿐이면 절반은 한가운데 — 가운데만 보지 않고 비비는 손이 걸리게.
  // 일 알림은 남은 칸에. 아직 날고 있는 반가운 것의 칸도 비워 두고, 새 반가운 것은 그 반대쪽으로
  const isOldLeft = hasNiceOn(round, -1),
    isOldRight = hasNiceOn(round, 1),
    isOldMid = hasNiceOn(round, 0),
    // 하나면 세 번에 두 번은 가운데(차례로 돌린다 — 끝 칸만 이어지는 운 좋은 판이 없게), 둘이면 하나는 늘 가운데
    turn = round.singles % MID_CYCLE,
    isChosen = nice > 1 || (nice === 1 && turn !== 0),
    isMid = isChosen && work > 1 && !isOldMid,
    mids = isMid ? 1 : 0,
    isLeft = isOldLeft === isOldRight ? rand() < 0.5 : isOldRight,
    sides = nice - mids,
    left = sides > 1 || (sides === 1 && isLeft) ? 1 : 0,
    keptMid = isMid || isOldMid ? 1 : 0,
    // 가운데를 비울 때는 좌우를 똑같이 짠다(끝 칸도 양쪽 다 비우거나 다 쓴다) — 가운데 칸이 정말 한가운데에 오게
    isOldSide = isOldLeft || isOldRight || sides > 0,
    isEven = keptMid > 0,
    keptLeft = left > 0 || isOldLeft || (isEven && isOldSide) ? 1 : 0,
    keptRight = sides > left || isOldRight || (isEven && isOldSide) ? 1 : 0,
    // 가운데 칸의 왼쪽에 서는 일 알림의 수(홀수면 오른쪽에 한 칸이 남는다)
    half = (work + (work % 2)) / 2,
    lanes = isEven ? half * 2 : work,
    total = lanes + (keptLeft + keptRight + keptMid) * NICE_LANE,
    cell = 2 / total,
    start = -1 + keptLeft * NICE_LANE * cell;
  const order = Array.from({ length: work }, (_, i) => i);
  shuffle(order, rand);
  // 줄줄이는 셋까지만(칸이 넓을 때만) — 꼭대기에서 높이가 엇갈려도 옆으로 넉넉히 떨어져 있다
  const isStream = nice === 0 && work <= 3 && round.waves % 2 === 0,
    ahead = nice > 0 ? NICE_AHEAD : 0,
    top = nice > 0 ? 1 : 0.2 + rand() * 0.4;
  order.forEach((slot, i) => {
    const jitter = (rand() - 0.5) * 0.2,
      skip = keptMid > 0 && slot >= half ? NICE_LANE : 0,
      land = start + cell * (slot + skip + 0.5 + jitter),
      // 우르르: 이웃한 칸은 한 박자 늦게, 그만큼 느리게 — 처음 벌어진 높이 그대로 나란히 난다
      turn = isStream ? 0 : slot % 2,
      late = ahead + turn * BURST,
      wait = isStream ? i * STAGGER : late,
      kind = pick(WORK_KINDS, rand);
    const drop = GRAVITY * late,
      after = lead + wait;
    round.queue.push({ kind, land, lift: top, drop, after });
  });
  // 혼자 나오는 반가운 것도 한쪽으로 — 뒤따르는 묶음이 그 칸을 비워 둘 수 있게
  const inset = cell * NICE_LANE * 0.5,
    edge = work > 0 ? 1 - inset : 0.5;
  const middle = start + cell * (half + NICE_LANE * 0.5);
  for (let i = 0; i < nice; i += 1) {
    const side = i - mids < left ? -1 : 1,
      kind = pick(NICE_KINDS, rand);
    const land = i < mids ? middle : side * edge;
    round.queue.push({ kind, land, lift: 1, drop: 0, after: lead });
  }
}

// 그쪽(-1 왼쪽, 0 가운데, 1 오른쪽)에 반가운 것이 날고 있거나 곧 나오나
function hasNiceOn(round: Round, side: number): boolean {
  const isQueued = round.queue.some(
    (queued) => isNice(queued.kind) && sideOf(queued.land, MID_SPAN) === side,
  );
  return isQueued || hasFlyingNice(round, side);
}

function hasFlyingNice(round: Round, side: number): boolean {
  const span = round.reach * MID_SPAN;
  return round.items.some((item) => item.isNice && sideOf(item.x, span) === side);
}

function sideOf(x: number, span: number): number {
  if (Math.abs(x) < span) return 0;
  return x < 0 ? -1 : 1;
}

/** 때가 된 알림을 쏘아 올린다 */
export function launchQueued(round: Round, dt: number, events: RoundEvent[]) {
  // 반가운 것이 폰 앞으로 내려오는 중이면 그것이 도착할 때까지 잠깐 미룬다 — 올라가는 것과 엇갈리지 않게
  const isDue = round.queue.some((queued) => queued.after <= dt),
    isLanding = round.items.some((item) => item.isNice && item.vy < 0 && item.y < LANDING_Y),
    // 같은 쪽에 반가운 것이 아직 날고 있으면 새 반가운 것도 기다린다 — 둘이 겹쳐 보이지 않게
    isCrowded = round.queue.some(
      (queued) => isNice(queued.kind) && hasFlyingNice(round, sideOf(queued.land, MID_SPAN)),
    ),
    isBlocked = isLanding || isCrowded;
  if (isDue && isBlocked) return;
  const waiting: Queued[] = [];
  for (const queued of round.queue) {
    queued.after -= dt;
    if (queued.after > 0) {
      waiting.push(queued);
      continue;
    }
    const item = launch(round, queued);
    if (!item.isNice) round.launchedAt = round.time;
    round.items.push(item);
    events.push({ type: "spawn", item });
  }
  round.queue = waiting;
}

// 폰에서 쏘아 올린다: 꼭대기 높이와 떨어질 자리를 정하고 거기 맞는 속도를 준다
function launch(round: Round, { kind, land, lift, drop }: Queued): Item {
  const { rand } = round;
  // 오르는 높이로 속도를, 꼭대기에서 화면 아래까지의 거리로 떨어지는 시간을 구한다
  const roof = round.ceiling - HEADROOM,
    high = roof < APEX_HIGH ? roof : APEX_HIGH,
    floor = high - APEX_SPAN,
    low = floor < APEX_LOW ? floor : APEX_LOW;
  const aimed = low + lift * (high - low),
    upSquared = 2 * GRAVITY * (aimed - PHONE_Y),
    vy = Math.sqrt(upSquared) - drop,
    apex = PHONE_Y + (vy * vy) / (2 * GRAVITY),
    downSquared = (2 * (apex - EXIT_Y)) / GRAVITY;
  const air = vy / GRAVITY + Math.sqrt(downSquared);
  const nice = isNice(kind),
    turn = nice ? 1.2 : 2.6;
  // 폰 위에서 이미 조금 벌어져 나온다 — 한 점에 뭉쳐 서로를 가리지 않게
  const target = land * (round.reach - 0.08),
    from = target * START_SPREAD;
  const item: Item = {
    id: round.nextId,
    kind,
    isNice: nice,
    x: from,
    y: PHONE_Y,
    vx: (target - from) / air,
    vy,
    spin: (rand() - 0.5) * turn,
    angle: (rand() - 0.5) * 0.8,
    age: 0,
  };
  round.nextId += 1;
  return item;
}

function pick<T>(from: readonly T[], rand: Rand): T {
  const roll = rand() * from.length,
    at = Math.floor(roll),
    last = from.length - 1;
  return from[at < last ? at : last];
}

function shuffle(list: number[], rand: Rand) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const roll = rand() * (i + 1),
      j = Math.floor(roll);
    [list[i], list[j]] = [list[j], list[i]];
  }
}
