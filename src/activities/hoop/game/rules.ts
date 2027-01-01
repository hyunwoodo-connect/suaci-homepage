import { unit } from "@/lib/game-kit/maths";
import type { Rng } from "@/lib/game-kit/random";
import { shuffled } from "@/lib/game-kit/random";

import { TURNS } from "../goal";

// 후프의 규칙(화면을 모른다): 몸에 건 후프는 힘이 빠지며 처지고, 돌던 방향으로 쓸어 주면 다시 돈다.
// 쌩쌩 도는 후프만 바퀴를 센다 — 여럿이면 그만큼 빨리 찬다. 몇 개를 걸지는 손님이 정한다

/** 후프가 걸리는 자리(왼쪽·오른쪽은 화면에서 본 쪽) */
export type Slot = "waist" | "knees" | "left" | "right" | "neck";

/** 앞쪽이 움직이는 쪽: 몸통의 후프는 1 이 화면 오른쪽, 팔의 후프는 1 이 아래쪽 */
export type Way = 1 | -1;

/** 쓸기의 판정 */
export type Verdict = "good" | "save" | "wrong" | "jammed";

/** 몸에 걸린 후프 하나 */
export interface Hoop {
  readonly slot: Slot;
  way: Way;
  /** 힘(0~1). DROOP 아래면 처져서 세지 않고, 0이면 떨어진다 */
  vigor: number;
  /** 돈 바퀴와 지금 빠르기(바퀴/초) */
  angle: number;
  /** 몸에 걸리기까지(초). 날아오는 동안은 0 보다 크다 */
  flight: number;
  /** 거꾸로 쓸려 엉킨 시간(초) */
  jam: number;
  /** 이번에 힘이 빠지는 빠르기의 배수 — 쓸 때마다 조금 달라 박자로 외울 수 없다 */
  tire: number;
}

/** 한 번에 일어난 일 */
export type Happening =
  | { type: "turn"; count: number }
  | { type: "land" | "droop" | "drop"; slot: Slot }
  | { type: "stage"; stage: number }
  | { type: "toss" | "ready" | "clear" };

/** 이보다 힘이 없으면 처진다 */
export const DROOP = 0.38;
/** 이보다 힘이 없을 때 살리면 아슬아슬하게 살린 것이다 */
export const BRINK = 0.14;
/** 던진 후프가 몸에 걸리기까지(초) */
export const FLIGHT = 0.7;
/** 몸에 걸 수 있는 수 */
export const MOST = 5;

/** 가득 찬 힘이 다 빠지기까지(초) */
const LIFE = 7.4;
/** 바퀴가 이만큼 차면 더 빨리 지친다 · 그때마다의 배수 */
const STAGES = [25, 50, 75] as const,
  TIRING = [1, 1.25, 1.55, 1.8] as const;
/** 후프가 하나 늘 때마다 모두가 더 빨리 지치는 몫 */
const CROWD = 0.06;
/** 처지기 직전과 가득 찼을 때의 빠르기(바퀴/초) */
const SLOW = 0.66,
  FAST = 0.88;
/** 막 걸린 후프의 힘 — 처진 채로 걸려 첫 쓸기를 기다린다 */
const FRESH = 0.34;
/** 거꾸로 쓸면 잃는 힘 · 엉켜 있는 시간(초) */
const SNAG = 0.16,
  JAM = 0.35;
/** 고양이가 처음 후프를 들고 오기까지 · 다음 것을 들고 오기까지 · 떨어진 후프를 쫓아갔다 오기까지(초) */
const FIRST = 2.6,
  NEXT = 4,
  CHASE = 2;
/** 하나도 없으면 고양이가 이만큼 기다렸다 알아서 던진다(초) */
const LONELY = 0.7;
/** 떨어뜨린 만큼 덜 지친다: 하나마다의 몫 · 한도 */
const MERCY = 0.06,
  MERCY_MOST = 0.5;

/** 한 판 */
export class Round {
  /** 몸에 걸렸거나 날아오는 후프 */
  readonly hoops: Hoop[] = [];
  turns = 0;
  /** 떨어뜨린 수 · 거꾸로 쓴 수 */
  misses = 0;
  slips = 0;
  combo = 0;
  bestCombo = 0;
  stage = 0;
  isClear = false;
  /** 고양이가 후프를 들고 오기까지(초). 0이면 들고 있다 */
  private fetching = FIRST;
  private lonely = 0;
  private readonly order: Slot[];

  constructor(private readonly rng: Rng) {
    // 둘째는 늘 같은 손짓(옆으로)이 통하는 무릎이고, 그 뒤는 판마다 다르다
    this.order = ["waist", "knees", ...shuffled<Slot>(["left", "right", "neck"], rng)];
  }

  /** 첫 쓸기: 손님이 쓴 쪽으로 허리의 후프가 돈다 */
  begin(way: Way) {
    this.hoops.push({ slot: "waist", way, vigor: 1, angle: 0, flight: 0, jam: 0, tire: 1 });
    this.combo = 1;
    this.bestCombo = 1;
  }

  /** 지금 세고 있는 후프의 수 */
  get spinning(): number {
    return this.hoops.filter(isSpinning).length;
  }

  /** 고양이가 후프를 들고 있나 */
  get isOffering(): boolean {
    return this.fetching <= 0 && this.hoops.length < MOST;
  }

  /** 다음에 걸릴 자리. 다 걸었으면 null */
  get next(): Slot | null {
    return this.order.find((each) => !this.hoops.some((hoop) => hoop.slot === each)) ?? null;
  }

  /** 고양이가 후프를 가지러 멀리 가 있는 정도(0~1) */
  get away(): number {
    return unit(this.fetching);
  }

  /** 고양이에게서 후프를 하나 더 받는다 */
  toss(): boolean {
    const slot = this.next;
    if (!this.isOffering || !slot || this.isClear) return false;
    const way = this.rng() < 0.5 ? 1 : -1,
      tire = this.roll();
    this.hoops.push({ slot, way, vigor: FRESH, angle: 0, flight: FLIGHT, jam: 0, tire });
    this.fetching = NEXT;
    this.lonely = 0;
    return true;
  }

  /** 후프를 way 쪽으로 쓴다. quick: 얼마나 휙 쓸었나(0~1) */
  flick(slot: Slot, way: Way, quick: number): Verdict | null {
    const hoop = this.hoops.find((each) => each.slot === slot);
    if (!hoop || hoop.flight > 0 || this.isClear) return null;
    if (hoop.way !== way) {
      const left = hoop.vigor - SNAG;
      hoop.vigor = Math.max(0.02, left);
      hoop.jam = JAM;
      this.slips += 1;
      this.combo = 0;
      return "wrong";
    }
    if (hoop.jam > 0) return "jammed";
    const isSaved = hoop.vigor < BRINK,
      // 아직 쌩쌩한 후프를 거푸 쓸어도 이은 수는 오르지 않는다
      isNeeded = hoop.vigor < 0.75,
      filled = hoop.vigor + 0.6 + 0.4 * quick;
    hoop.vigor = Math.min(1, filled);
    hoop.tire = this.roll();
    if (isNeeded) this.combo += 1;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    return isSaved ? "save" : "good";
  }

  /** dt 초를 보낸다 */
  advance(dt: number): Happening[] {
    if (this.isClear) return [];
    const events: Happening[] = [],
      before = Math.floor(this.turns);
    this.fetch(dt, events);
    const pity = this.misses * MERCY,
      crowd = 1 + (this.hoops.length - 1) * CROWD,
      forgiven = Math.min(MERCY_MOST, pity),
      drain = (TIRING[this.stage] * crowd * (1 - forgiven)) / LIFE;
    for (const hoop of [...this.hoops]) this.turn(hoop, dt, drain, events);
    const whole = Math.floor(this.turns),
      count = Math.min(TURNS, whole);
    if (count > before) events.push({ type: "turn", count });
    const stage = STAGES.filter((each) => count >= each).length;
    if (stage > this.stage) {
      this.stage = stage;
      events.push({ type: "stage", stage });
    }
    if (count >= TURNS) {
      this.isClear = true;
      events.push({ type: "clear" });
    }
    return events;
  }

  /* ─── 내부 ─────────────────────────── */

  // 고양이: 다음 후프를 들고 온다. 몸에 하나도 없으면 알아서 던져 준다
  private fetch(dt: number, events: Happening[]) {
    const was = this.fetching,
      left = was - dt;
    this.fetching = Math.max(0, left);
    if (was > 0 && this.isOffering) events.push({ type: "ready" });
    this.lonely = this.hoops.length === 0 && this.isOffering ? this.lonely + dt : 0;
    if (this.lonely > LONELY && this.toss()) events.push({ type: "toss" });
  }

  private turn(hoop: Hoop, dt: number, drain: number, events: Happening[]) {
    const { slot } = hoop;
    if (hoop.flight > 0) {
      hoop.flight -= dt;
      if (hoop.flight <= 0) events.push({ type: "land", slot });
      return;
    }
    const wasSpinning = isSpinning(hoop),
      unjammed = hoop.jam - dt,
      pace = spinRate(hoop);
    hoop.jam = Math.max(0, unjammed);
    hoop.vigor -= drain * hoop.tire * dt;
    hoop.angle += pace * dt;
    if (isSpinning(hoop)) this.turns += pace * dt;
    else if (wasSpinning) events.push({ type: "droop", slot });
    if (hoop.vigor > 0) return;
    const at = this.hoops.indexOf(hoop);
    this.hoops.splice(at, 1);
    this.misses += 1;
    this.combo = 0;
    this.fetching = Math.max(CHASE, this.fetching);
    events.push({ type: "drop", slot });
  }

  private roll(): number {
    return 0.85 + this.rng() * 0.3;
  }
}

/** 그 후프가 쌩쌩 돌아 바퀴를 세나 */
export function isSpinning(hoop: Hoop): boolean {
  return hoop.flight <= 0 && hoop.vigor >= DROOP;
}

/** 그 후프의 빠르기(바퀴/초). 처지면 눈에 띄게 느려진다 */
export function spinRate({ vigor, jam }: Hoop): number {
  if (jam > 0) return 0;
  const full = (vigor - DROOP) / (1 - DROOP);
  if (full >= 0) return SLOW + (FAST - SLOW) * full;
  const left = vigor / DROOP;
  return SLOW * (0.2 + 0.5 * unit(left));
}
