import { TURNS } from "../goal";

// 오늘부터 운동: 손가락으로 그리는 원을 따라 허리가 돌고, 훌라후프가 그 힘으로 돈다.
// 후프는 갑자기 빨라지지 못한다 — 조금 앞서 당기면 빨라지고, 확 돌리면 헛돈다. 딱 맞춰 돌리면 흥(groove)이 올라
// 더 빨리 돌 수 있다: 잘하는 손과 서툰 손이 여기서 갈린다. 그림은 모른다. 빠르기는 1초의 바퀴 수

/** 한 바퀴의 각 */
const ROUND = Math.PI * 2;
/** 후프가 손을 따라 빨라지는 정도(바퀴/초²) · 저절로 느려지는 정도 · 손이 이만큼 앞서면 헛돈다(바퀴/초) */
const PULL = 1.5,
  DRAG = 0.55,
  SLIP = 1.35;
/** 첫 판은 신나서 확 돌려도 후프가 따라온다 */
const EASY_PULL = 3.2;
/** 흥: 다 오르는 데 걸리는 시간(초) · 헛돌거나 흘러내릴 때 식는 시간(초) · 다 올랐을 때 더 빨라지는 만큼(바퀴/초) */
const WARM = 21,
  COOL = 2.2,
  BOOST = 1.7;
/** 헛돌아도 후프가 조금은 따라온다(바퀴/초²) — 세게만 돌리는 손도 갇히지 않는다 */
const SLIP_PULL = 0.5;
/** 바뀐 쪽을 이 안에 따라잡으면(초) 흥이 이만큼 껑충 오른다 */
const CATCH = 0.4,
  LEAP = 0.09;
/** 바뀐 뒤 거꾸로 돌리고 있어도 봐주는 시간(초) */
const NOTICE = 0.3;
/** 알림을 듣고 이만큼(초) 새 쪽으로 돌리면, 기다리지 않고 바로 바뀐다 */
const OBEY = 0.06;
/** 방향을 놓칠 때마다 더 봐주는 시간과 그 한도(초) */
const WAIT = 0.35,
  WAIT_MOST = 0.7;
/** 손이 이만큼 멈추면(초) 저절로 도는 바퀴는 세지 않는다 */
const IDLE = 0.35;
/** 떨어졌을 때 잃는 바퀴 */
const LOST = 4,
  LOST_OVER = 8;
/** 놓치고 다시 돌기까지(초): 후프가 떨어지고, 몸은 모르고 돌다가, 마지막 이만큼 동안 엉덩이를 흔들어 올린다 */
export const PICK_UP = 1.3;
const SHIMMY = 0.45;
/** 떨어지는 빠르기(허리 높이/초) — 목에서 벗겨진 후프도 바닥까지 눈에 보이게 떨어진다 */
const FALL = 6;

/** 느린 박자에서 이보다 빠르면 후프가 몸을 타고 오른다(바퀴/초) · 놓칠 때마다 이만큼 봐준다 */
export const CALM = 1.3;
const MERCY = 0.1;
/** 느린 박자에서는 이만큼 늦춰도 떨어지지 않는다 · 빠른 박자에서 떨어지지 않는 가장 느린 빠르기 · 박자가 바뀐 뒤 봐주는 시간(초) */
const LAZY = 0.45,
  LIVELY = 1.65,
  SETTLE = 0.8;
/** 처음 돌리기 시작해 이만큼은(초) 느려도 떨어지지 않는다 */
const WELCOME = 6;
/** 느려서 놓칠 때마다 떨어지지 않는 빠르기가 이만큼, 이만큼까지 낮아진다(바퀴/초) — 느린 손도 갇히지 않는다 */
const EASE = 0.2,
  EASE_MOST = 0.65;
/** 아무리 봐줘도 이보다 느리면 떨어진다(바퀴/초) — 멈춘 후프가 허리에 떠 있지 않게 */
const STILL = 0.15;
/** 이보다 느린 손은 돌리지 않는 손이다(바퀴/초) · 손을 기다리는 후프가 혼자 도는 빠르기 */
const RESTING = 0.25,
  ALONE = 0.7;
/** 마지막 판에서 연달아 칠 때 두 번 사이(바퀴) */
const TWICE = 0.8;
/** 후프가 목까지 오르면 머리 위로 벗겨진다(허리가 1) */
const NECK = 2;

/** 판: 이만큼 돌리면 · 떨어지지 않는 가장 느린 빠르기 · 흥 없이 낼 수 있는 가장 빠른 빠르기 · 후프의 수 · 방향이 바뀌는 간격(바퀴) · 박자가 바뀌는 간격(초). 0 이면 안 바뀐다 */
export const STAGES = [
  { from: 0, low: 0.3, top: 1.5, hoops: 1, flipEvery: 0, tempoEvery: 0 },
  { from: 12, low: 0.8, top: 1.55, hoops: 1, flipEvery: 9, tempoEvery: 0 },
  { from: 40, low: 0.95, top: 1.6, hoops: 2, flipEvery: 8, tempoEvery: 4.5 },
  { from: 70, low: 1, top: 1.65, hoops: 3, flipEvery: 7, tempoEvery: 4 },
  // 마지막 열 바퀴: 후프가 넷, 박자가 숨 가쁘게 바뀌고 고양이가 연달아 두 번 친다
  { from: 90, low: 1.05, top: 1.7, hoops: 4, flipEvery: 5, tempoEvery: 3.2 },
] as const;
/** 방향이 바뀐다고 알리고 바뀔 때까지(초) · 바뀐 뒤 떨어지지 않게 봐주는 시간(초) */
const WARN = 0.45;
/** 방향이 처음 바뀌는 판에서는 넉넉히 알린다 */
const FIRST_WARN = 1;
const GRACE = 2,
  FLIP_GRACE = 1.2;

/** 박자: 느리게 돌려야 하는 때와 빠르게 돌려야 하는 때 */
export type Tempo = "free" | "slow" | "fast";

/** 게임에 알리는 일 */
export type Happening =
  | { type: "turn"; count: number }
  | { type: "warn"; way: 1 | -1 }
  | { type: "flip"; way: 1 | -1 }
  /** 바뀐 쪽을 바로 따라잡았다 */
  | { type: "caught" }
  | { type: "tempo"; tempo: Tempo }
  /** isStray: 거꾸로 돌려서, isOver: 너무 빨리 돌려서 놓쳤다 */
  | { type: "drop"; isStray: boolean; isOver: boolean }
  | { type: "up" }
  | { type: "stage"; stage: number }
  | { type: "clear" };

/** 한 판 */
export class Spin {
  time = 0;
  /** 돌린 바퀴(소수까지) · 후프의 빠르기(늘 0 이상) · 후프의 각(rad) */
  turns = 0;
  speed = 0;
  angle = 0;
  /** 돌려야 하는 쪽: 1 이면 시계 방향 */
  way: 1 | -1 = 1;
  /** 후프의 높이: 2 면 목, 1 이면 허리, 0 이면 바닥 */
  height = 1;
  stage = 0;
  misses = 0;
  tempo: Tempo = "free";
  isClear = false;
  /** 손이 너무 앞서 헛도는 중 */
  isSlipping = false;
  /** 놓친 뒤 손이 없어 기다리는 중 — 세지도 떨어지지도 않는다 */
  isWaiting = false;
  /** 흥(0~1): 딱 맞춰 돌리면 오른다 */
  groove = 0;
  private flipLeft = Infinity;
  private tempoLeft = Infinity;
  private settling = 0;
  private wasTwice = false;
  /** 느린 박자를 놓친 횟수 */
  private overshot = 0;
  /** 느려서 놓친 횟수 · 거꾸로 돌려 놓친 횟수 */
  private sagged = 0;
  private strayed = 0;
  private warned = 0;
  private grace = 0;
  private down = 0;
  private isStarted = false;
  /** 돌리기 시작하고 지난 시간(초) */
  private spun = 0;
  private isAgainst = false;
  /** 거꾸로 돌리고 있는 시간(초) */
  private against = 0;
  /** 알림을 듣고 새 쪽으로 돌리고 있는 시간(초) */
  private obeyed = 0;
  private sinceFlip = Infinity;
  private idle = 0;

  /** random: 0 이상 1 미만 — 방향이 바뀌는 때를 판마다 다르게 한다 */
  constructor(
    private readonly random: () => number,
    /** 처음 돌리는 쪽은 손님이 정한다 */
    way: 1 | -1 = 1,
  ) {
    this.way = way;
  }

  get plan(): (typeof STAGES)[number] {
    return STAGES[this.stage];
  }

  /** 느린 박자인데 너무 빨라 후프가 오르는 중 */
  get isClimbing(): boolean {
    const most = CALM + this.overshot * MERCY;
    return this.tempo === "slow" && this.settling <= 0 && this.speed > most;
  }

  /** 느린 박자를 지키는 중 — 한 바퀴를 두 바퀴로 센다 */
  get isCareful(): boolean {
    return this.tempo === "slow" && this.settling <= 0 && !this.isClimbing && this.height <= 1;
  }

  get isDown(): boolean {
    return this.down > 0;
  }

  /** 놓친 뒤 지난 시간(초). 놓치지 않았으면 null */
  get downFor(): number | null {
    return this.down > 0 ? PICK_UP - this.down : null;
  }

  /** 돌려야 하는 쪽과 거꾸로 돌리고 있다 */
  get isWrongWay(): boolean {
    return this.isAgainst;
  }

  private get other(): 1 | -1 {
    return this.way === 1 ? -1 : 1;
  }

  // 지금 떨어지지 않는 가장 느린 빠르기. 느린 박자에서는 시키는 대로 늦춘 손을 벌하지 않는다
  private get slowest(): number {
    const { low } = this.plan;
    // 빠른 박자로 막 바뀌었을 때도, 늦추던 손이 다시 올릴 틈을 준다
    if (this.tempo === "slow" || this.isHurrying) return Math.min(LAZY, low);
    return this.tempo === "fast" ? LIVELY : low;
  }

  /** 빠른 박자로 막 바뀌어 손이 빨라지는 중 */
  private get isHurrying(): boolean {
    return this.tempo === "fast" && this.settling > 0;
  }

  private get isLast(): boolean {
    return this.stage === STAGES.length - 1;
  }

  /** 곧 방향이 바뀐다 */
  get isWarned(): boolean {
    return this.warned > 0;
  }

  /** dt 초 흐른다. hand: 손가락이 도는 빠르기(시계 방향이 +) */
  advance(dt: number, hand: number): Happening[] {
    const out: Happening[] = [];
    if (this.isClear) return out;
    this.time += dt;
    if (this.isWaiting) {
      this.wait(dt, hand);
      return out;
    }
    if (this.down > 0) {
      this.down -= dt;
      this.speed = 0;
      if (this.down > 0) {
        this.tumble(dt);
        return out;
      }
      this.height = 1;
      this.speed = this.plan.low + 0.35;
      this.grace = GRACE;
      this.settling = GRACE;
      out.push({ type: "up" });
      if (Math.abs(hand) < RESTING) {
        this.isWaiting = true;
        return out;
      }
    }
    const graceLeft = this.grace - dt;
    this.grace = Math.max(0, graceLeft);
    const settleLeft = this.settling - dt;
    this.settling = Math.max(0, settleLeft);
    this.obey(dt, hand, out);
    const along = hand * this.way;
    this.drive(dt, along);
    this.answer(dt, along, out);
    this.sink(dt, out);
    if (this.down > 0) return out;
    this.count(dt, out);
    if (this.isClear) return out;
    this.turnTempo(dt, out);
    this.turnBack(dt, out);
    return out;
  }

  /* ─── 내부 ─────────────────────────── */

  // 손이 돌아올 때까지 처음처럼 혼자 돈다
  private wait(dt: number, hand: number) {
    this.speed = ALONE;
    this.angle += ALONE * dt * ROUND * this.way;
    if (Math.abs(hand) < RESTING) return;
    this.isWaiting = false;
    this.grace = GRACE;
    this.settling = GRACE;
  }

  // "REVERSE!" 를 듣고 바로 돌린 손: 고양이를 기다리지 않고 그 자리에서 바뀐다
  private obey(dt: number, hand: number, out: Happening[]) {
    const isTurned = this.warned > 0 && hand * this.way < -0.2;
    this.obeyed = isTurned ? this.obeyed + dt : 0;
    if (this.obeyed >= OBEY) this.flip(out);
  }

  // 손이 멈췄는지, 바뀐 쪽을 얼마나 빨리 따라잡았는지 본다
  private answer(dt: number, hand: number, out: Happening[]) {
    this.idle = hand > 0.25 ? 0 : this.idle + dt;
    const before = this.sinceFlip;
    this.sinceFlip += dt;
    if (before > CATCH || hand < 0.5) return;
    this.sinceFlip = Infinity;
    const leapt = this.groove + LEAP;
    this.groove = Math.min(1, leapt);
    out.push({ type: "caught" });
  }

  // 손이 후프보다 조금 앞서면 당겨지고, 뒤처지거나 반대로 돌면 느려진다
  private drive(dt: number, hand: number) {
    const ahead = hand - this.speed,
      // 첫 판, 그리고 방향이 바뀌거나 다시 든 직후에는 확 돌려도 따라온다
      isEasy = this.stage === 0 || this.grace > 0 || this.isHurrying;
    this.isSlipping = !isEasy && ahead > SLIP;
    if (hand > 0.25) this.isStarted = true;
    if (this.isSlipping) {
      // 빠르게 돌리라는 때에는 헛돌아도 떨어질 만큼 느려지지는 않는다
      const calmest = this.plan.top * 0.85,
        most = this.tempo === "fast" ? LIVELY + 0.05 : calmest,
        gain = SLIP_PULL * dt;
      this.speed += this.speed < most ? gain : -gain;
    } else if (ahead > 0) {
      const pull = isEasy ? EASY_PULL : PULL;
      const gained = pull * dt;
      this.speed += Math.min(gained, ahead);
    } else {
      // 느린 박자에서는 손을 늦추면 후프도 금세 따라 늦춰진다
      const against = hand < -0.2 || this.tempo === "slow" ? 2.2 : 1,
        dragged = DRAG * against * dt * 1.6,
        slowed = Math.min(-ahead, dragged);
      this.speed -= slowed;
    }
    const waited = this.strayed * WAIT,
      notice = NOTICE + Math.min(WAIT_MOST, waited);
    this.against = hand < -0.2 ? this.against + dt : 0;
    this.isAgainst = this.against > notice;
    this.warm(dt, ahead, hand);
    const roused = this.plan.top + this.groove * BOOST,
      least = this.tempo === "fast" ? LIVELY + 0.1 : 0,
      top = Math.max(roused, least);
    const forward = Math.max(0, this.speed);
    this.speed = Math.min(top, forward);
  }

  // 손이 후프를 살짝 앞서 끌면 흥이 오르고, 헛돌거나 뒤처지면 식는다
  private warm(dt: number, ahead: number, hand: number) {
    if (!this.isStarted) return;
    const isMatched = hand > RESTING && ahead > -0.25 && !this.isSlipping && this.height > 0.9,
      isCold = this.isSlipping || this.height < 0.9;
    if (isMatched) this.groove += dt / WARM;
    else if (isCold) this.groove -= dt / COOL;
    else this.groove -= dt / (COOL * 4);
    const warmed = Math.max(0, this.groove);
    this.groove = Math.min(1, warmed);
  }

  // 놓친 후프: 바닥까지 떨어졌다가, 끝에 허리까지 올라온다
  private tumble(dt: number) {
    if (this.down > SHIMMY) {
      const fallen = this.height - FALL * dt;
      this.height = Math.max(0, fallen);
      return;
    }
    const along = 1 - this.down / SHIMMY;
    this.height = along * along * (3 - 2 * along);
  }

  // 느리면 흘러내리고, 살아나면 다시 올라온다
  private sink(dt: number, out: Happening[]) {
    if (!this.isStarted) return;
    this.spun += dt;
    const eased = this.sagged * EASE,
      forgiving = this.slowest - Math.min(EASE_MOST, eased),
      low = Math.max(STILL, forgiving),
      isWeak = this.speed < low && this.grace <= 0 && this.spun > WELCOME;
    if (this.isClimbing) this.height += 1.8 * dt;
    if (this.height >= NECK) {
      this.overshot += 1;
      this.drop(out, LOST_OVER);
      return;
    }
    if (this.isClimbing) return;
    if (this.height > 1) {
      const fallen = this.height - 1.8 * dt;
      this.height = Math.max(1, fallen);
      return;
    }
    // 거꾸로 돌리는 손은 후프를 금세 떨어뜨린다
    const rise = this.isAgainst ? -3.2 : isWeak ? -1.1 : 1.2;
    const moved = this.height + rise * dt,
      risen = Math.min(1, moved);
    // 바닥 아래로는 가지 않는다 — 0보다 낮으면 그리는 쪽이 자리를 못 셈해 후프가 사라진다
    this.height = Math.max(0, risen);
    if (this.height > 0) return;
    // 거꾸로 돌려 놓친 것은 느린 탓이 아니다
    const isStray = this.isAgainst;
    if (isStray) this.strayed += 1;
    else this.sagged += 1;
    this.drop(out, LOST, isStray);
  }

  private drop(out: Happening[], lost: number, isStray = false) {
    this.down = PICK_UP;
    this.misses += 1;
    this.groove = 0;
    // 마지막 열 바퀴에서 놓치면 그 앞 판까지 밀린다
    const floor = Math.min(this.plan.from, STAGES[3].from),
      kept = this.turns - lost;
    this.turns = Math.max(floor, kept);
    const isOver = lost === LOST_OVER;
    out.push({ type: "drop", isStray, isOver });
  }

  private count(dt: number, out: Happening[]) {
    const before = Math.floor(this.turns),
      moved = this.speed * dt;
    this.angle += moved * ROUND * this.way;
    // 흘러내리는 후프도, 손을 놓아 저절로 도는 후프도 세지 않는다
    if (this.height < 0.55 || this.height > 1.25 || this.idle > IDLE) return;
    this.turns += this.isCareful ? moved * 2 : moved;
    this.flipLeft -= moved;
    const now = Math.floor(this.turns);
    if (now === before) return;
    out.push({ type: "turn", count: now });
    if (now >= TURNS) {
      this.isClear = true;
      out.push({ type: "clear" });
      return;
    }
    const next = STAGES[this.stage + 1];
    if (!next || now < next.from) return;
    this.stage += 1;
    this.grace = GRACE;
    this.warned = 0;
    // 판이 바뀐 것을 읽을 틈을 준다
    const soon = next.flipEvery * 0.4;
    this.flipLeft = Math.max(3, soon);
    this.tempoLeft = next.tempoEvery > 0 ? 1 : Infinity;
    out.push({ type: "stage", stage: this.stage });
  }

  // 박자가 바뀐다. 방향이 막 바뀌는 때와 겹치지 않게 기다린다
  private turnTempo(dt: number, out: Happening[]) {
    const { tempoEvery } = this.plan;
    this.tempoLeft -= dt;
    if (this.tempoLeft > 0 || this.warned > 0 || this.grace > 0) return;
    this.tempo = this.tempo === "slow" ? "fast" : "slow";
    this.settling = SETTLE;
    const spread = 0.8 + this.random() * 0.5;
    this.tempoLeft = tempoEvery * spread;
    out.push({ type: "tempo", tempo: this.tempo });
  }

  // 고양이가 후프를 툭 쳐서 반대로 돌린다: 먼저 알리고, 조금 뒤에 바뀐다
  private turnBack(dt: number, out: Happening[]) {
    if (this.plan.flipEvery === 0) return;
    if (this.warned > 0) {
      this.warned -= dt;
      if (this.warned <= 0) this.flip(out);
      return;
    }
    // 막 바뀐 박자의 말을 읽는 동안에는 방향 말로 덮지 않는다
    if (this.flipLeft > 0 || this.settling > 0) return;
    this.warned = this.stage === 1 ? FIRST_WARN : WARN;
    out.push({ type: "warn", way: this.other });
  }

  private flip(out: Happening[]) {
    const { flipEvery, low } = this.plan;
    this.warned = 0;
    this.obeyed = 0;
    this.way = this.other;
    const slowed = this.speed * 0.6;
    this.speed = Math.max(low, slowed);
    this.grace = FLIP_GRACE;
    this.sinceFlip = 0;
    const spread = 0.65 + this.random() * 0.7;
    const isTwice = this.isLast && !this.wasTwice;
    this.wasTwice = isTwice;
    this.flipLeft = isTwice ? TWICE : flipEvery * spread;
    out.push({ type: "flip", way: this.way });
  }
}

/** 원인지 볼 때 돌아보는 시간(초) · 가장 작은 원의 지름(px) */
const TRACE = 0.9,
  SMALLEST = 26;
/** 이만큼 긋고도(px) 이만큼도 못 돌았으면(바퀴) 원이 아니다 */
const DRAWN = 150,
  BARELY = 0.25;

/**
 * 손가락이 그리는 원을 읽는다: 어디에 얼마나 크게 그리든, 가는 쪽이 도는 빠르기를 잰다.
 * 갔다 왔다 하는 직선은 원이 아니다
 */
export class Stirrer {
  private x = 0;
  private y = 0;
  private heading: number | null = null;
  private turned = 0;
  private sharp = 0;
  private clock = 0;
  private trace: { x: number; y: number; at: number; long: number; bend: number }[] = [];
  /** 돌고는 있는데 원이 아니다(납작하거나 너무 작다) */
  isFlat = false;
  /** 손이 도는 빠르기(바퀴/초, 화면에서 시계 방향이 +) */
  rate = 0;

  down(x: number, y: number) {
    this.x = x;
    this.y = y;
    this.heading = null;
  }

  move(x: number, y: number) {
    const dx = x - this.x,
      dy = y - this.y;
    const long = Math.hypot(dx, dy);
    if (long < 7) return;
    this.x = x;
    this.y = y;
    const heading = Math.atan2(dy, dx);
    let turn = 0;
    if (this.heading !== null) {
      const raw = heading - this.heading,
        rounds = raw / ROUND,
        over = Math.round(rounds),
        bend = raw - over * ROUND;
      // 홱 꺾인 것은 직선으로 왔다 간 것이다
      if (Math.abs(bend) > 1.9) this.sharp += 1;
      else turn = bend;
    }
    this.turned += turn;
    // 도는 쪽을 막 바꾼 손이 직선으로 읽히지 않게, 어느 쪽이든 휜 만큼을 더한다
    const bend = Math.abs(turn);
    this.trace.push({ x, y, at: this.clock, long, bend });
    this.heading = heading;
  }

  // 요즘 지나온 자리가 원처럼 둥근지 본다: 비비는 손과 제자리에서 떠는 손을 거른다
  private look() {
    const since = this.clock - TRACE;
    this.trace = this.trace.filter((spot) => spot.at >= since);
    const { trace } = this;
    if (trace.length < 4) {
      this.isFlat = false;
      return;
    }
    const xs = trace.map((spot) => spot.x),
      ys = trace.map((spot) => spot.y),
      wide = Math.max(...xs) - Math.min(...xs),
      tall = Math.max(...ys) - Math.min(...ys),
      thin = Math.min(wide, tall),
      isWhole = this.clock - trace[0].at > TRACE * 0.6,
      drawn = trace.reduce((sum, spot) => sum + spot.long, 0),
      bent = trace.reduce((sum, spot) => sum + spot.bend, 0),
      // 손을 떼었다 다시 긋는 손은 꺾인 데가 없어 넓이로는 안 걸린다
      isStraight = drawn > DRAWN && bent < BARELY * ROUND;
    this.isFlat = isWhole && (isStraight || thin < SMALLEST || thin < Math.max(wide, tall) * 0.25);
  }

  up() {
    this.heading = null;
  }

  /** dt 초 동안 돈 만큼을 빠르기로 바꾼다(부드럽게) */
  settle(dt: number): number {
    this.clock += dt;
    this.look();
    const now = this.sharp > 0 || this.isFlat ? 0 : this.turned / ROUND / Math.max(dt, 0.001),
      fade = -9 * dt,
      share = 1 - Math.exp(fade);
    this.rate += (now - this.rate) * share;
    this.turned = 0;
    this.sharp = 0;
    return this.rate;
  }
}
