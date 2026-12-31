import { HEARTS } from "../goal";

// 금요일 노래방: 박자에 맞춰 화살표가 오고, 그때 그쪽으로 쓱 밀면 그 춤을 춘다.
// 딱 맞을수록, 이어질수록 하트가 많이 차서 먼저 끝난다. 마지막 한 소절은 네 번을 모두 맞혀야 끝난다. 그림은 모른다

/** 미는 쪽 */
export type Way = "left" | "right" | "up" | "down";
const WAYS: readonly Way[] = ["left", "right", "up", "down"];
/** 거꾸로 추는 별난 음표가 뜻하는 쪽 */
const FLIP: Record<Way, Way> = { left: "right", right: "left", up: "down", down: "up" };

/** 판정 */
export type Verdict = "perfect" | "good" | "miss";
/** 박자에서 벗어난 시간(초): 딱 · 괜찮음 */
const PERFECT = 0.085,
  GOOD = 0.19;
/** 하트: 딱 · 괜찮음 · 놓침 */
const PAY: Record<Verdict, number> = { perfect: 2, good: 1, miss: -1 };
/** 이만큼 이으면 딱 맞은 것이 하트를 하나 더 준다 */
const HOT = 10;
/** 음표가 보이기 시작하는 때(박자 몇 초 전) */
const LEAD = 1.6;

/** 판: 하트가 이만큼 차면 · 한 박의 길이(초) · 음표 열 개마다 엇박과 거꾸로의 수(늘 같아서 곡의 길이에 운이 없다) */
export const STAGES = [
  { from: 0, beat: 0.74, off: 0, flip: 0 },
  { from: 20, beat: 0.62, off: 2, flip: 0 },
  { from: 75, beat: 0.6, off: 2, flip: 3 },
  { from: 135, beat: 0.52, off: 3, flip: 3 },
  // 마지막 한 소절: 크게 다가오다 점점 몰아치는 네 음표
  { from: HEARTS - 8, beat: 0.9, off: 0, flip: 0 },
] as const;
/** 마지막 소절의 판 */
export const FINALE = STAGES.length - 1;
const BAG = 10;
/** 마지막 소절: 음표 사이(초). 넷이 몰아치고 한숨 돌린 뒤 다시 온다 */
const ROLL = [0.8, 0.62, 0.48, 1.3] as const;

/** 화살표 하나 */
export interface Note {
  id: number;
  /** 화면에 그려진 쪽 · 밀어야 하는 쪽 */
  shown: Way;
  way: Way;
  isFlipped: boolean;
  /** 처음 보는 것: 맞게 밀 때까지 고리에서 기다린다 */
  isLesson: boolean;
  at: number;
  verdict: Verdict | null;
}

/** 한 걸음 사이에 일어난 일 */
export type Happening =
  | { type: "judged"; note: Note; verdict: Verdict; combo: number; early: number }
  | { type: "stage"; stage: number }
  | { type: "stray" }
  | { type: "lesson"; note: Note }
  | { type: "beat"; beat: number }
  | { type: "clear" };

/** 한 곡 */
export class Song {
  time = 0;
  hearts = 0;
  combo = 0;
  bestCombo = 0;
  misses = 0;
  stage = 0;
  isClear = false;
  notes: Note[] = [];
  private nextAt: number;
  private nextId = 0;
  private last: Way = "up";
  private beatAt = 0;
  private beats = 0;
  private stray = 0;
  private slips = 0;
  private bag: { isOff: boolean; isFlipped: boolean }[] = [];
  private hasFlipped = false;
  private rolled = 0;
  /** 고리에서 기다리는 연습 음표 */
  waiting: Note | null = null;

  constructor(private readonly rand: () => number) {
    // 첫 음표는 고리 안에서 기다린다 — 그것을 밀면 곡이 시작된다
    this.nextAt = 0;
    this.fill();
  }

  get beat(): number {
    return STAGES[this.stage].beat;
  }

  /** dt 초 흐른다 */
  advance(dt: number): Happening[] {
    const out: Happening[] = [];
    if (this.isClear) return out;
    if (this.waiting) return out;
    this.time += dt;
    const lesson = this.notes.find((note) => note.isLesson && !note.verdict);
    if (lesson && this.time >= lesson.at) {
      this.time = lesson.at;
      this.waiting = lesson;
      out.push({ type: "lesson", note: lesson });
      return out;
    }
    while (this.time >= this.beatAt) {
      out.push({ type: "beat", beat: this.beats });
      this.beats += 1;
      this.beatAt += this.beat / 2;
    }
    for (const note of this.notes)
      if (!note.verdict && this.time > note.at + GOOD) this.judge(note, "miss", out);
    this.notes = this.notes.filter((note) => note.at > this.time - 0.6);
    this.fill();
    return out;
  }

  /** 그쪽으로 밀었다: 가장 가까운 음표와 맞춘다. 올 것이 없는데 밀면 헛손질이다. held: 손을 대고 민 것을 알기까지(초) */
  swipe(way: Way, held = 0): Happening[] {
    const out: Happening[] = [];
    if (this.isClear) return out;
    const note = this.notes.find((one) => !one.verdict);
    if (!note) return out;
    const away = this.time - held - note.at,
      off = Math.abs(away);
    if (this.waiting) {
      // 연습: 틀려도 벌이 없다. 맞게 밀면 이어진다
      if (note.way !== way) return [{ type: "stray" }];
      this.waiting = null;
      this.judge(note, "perfect", out);
      return out;
    }
    // 연습 음표에 이르게 손이 갔다: 벌하지 않고 고리에서 기다려 가르친다
    if (note.isLesson && (off > GOOD || note.way !== way)) return [{ type: "stray" }];
    if (off > GOOD) {
      // 박자 사이의 헛손질: 두 번째부터 콤보와 하트를 잃는다(마구 밀기 막기)
      this.stray += 1;
      out.push({ type: "stray" });
      if (this.stray < 2) return out;
      this.stray = 0;
      this.combo = 0;
      this.pay(-1, out);
      return out;
    }
    const isRight = note.way === way,
      verdict = !isRight ? "miss" : off <= PERFECT ? "perfect" : "good";
    this.judge(note, verdict, out, away);
    return out;
  }

  /* ─── 내부 ─────────────────────────── */

  private judge(note: Note, verdict: Verdict, out: Happening[], early = 0) {
    note.verdict = verdict;
    if (verdict === "miss") {
      this.misses += 1;
      this.slips += 1;
      this.combo = 0;
    } else {
      this.stray = 0;
      this.slips = 0;
      this.combo += 1;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
    }
    out.push({ type: "judged", note, verdict, combo: this.combo, early });
    // 첫 판에서 놓친 것과 한 번 놓친 것은 하트를 깎지 않는다 — 거듭 놓칠 때만 잃는다
    const isForgiven = verdict === "miss" && (this.stage === 0 || this.slips < 2);
    const bonus = verdict === "perfect" && this.combo >= HOT && this.stage < FINALE ? 1 : 0;
    const count = isForgiven ? 0 : this.worth(verdict) + bonus;
    this.pay(count, out);
  }

  // 마지막 소절은 맞기만 하면 한 음표가 하트 둘이다
  private worth(verdict: Verdict): number {
    if (this.stage < FINALE) return PAY[verdict];
    return verdict === "miss" ? 0 : 2;
  }

  private pay(count: number, out: Happening[]) {
    // 넘어온 판의 아래로는 줄지 않는다
    const floor = STAGES[this.stage].from,
      sum = this.hearts + count,
      paid = Math.max(floor, sum);
    // 판의 문턱에서 한 번 멈춘다 — 마지막 소절은 늘 네 음표다
    const goal = STAGES[this.stage + 1]?.from ?? HEARTS;
    this.hearts = Math.min(goal, paid);
    if (this.hearts >= HEARTS) {
      this.isClear = true;
      out.push({ type: "clear" });
      return;
    }
    const next = STAGES[this.stage + 1];
    if (!next || this.hearts < next.from) return;
    this.stage += 1;
    this.bag = [];
    if (this.stage === FINALE) this.breathe();
    out.push({ type: "stage", stage: this.stage });
  }

  // 남은 음표를 걷고 한 박 쉰 뒤 마지막 소절을 시작한다
  private breathe() {
    this.notes = this.notes.filter((note) => note.verdict);
    this.nextAt = this.time + 1.5;
  }

  // 앞으로 LEAD 초 동안의 음표를 채운다
  private fill() {
    while (this.nextAt <= this.time + LEAD) {
      const beat = this.pace(),
        { isOff, isFlipped } = this.draw(),
        shown = this.pick(),
        isLesson = isFlipped && !this.hasFlipped;
      if (isFlipped) this.hasFlipped = true;
      this.notes.push({
        id: this.nextId,
        shown,
        way: isFlipped ? FLIP[shown] : shown,
        isFlipped,
        isLesson,
        at: this.nextAt,
        verdict: null,
      });
      this.nextId += 1;
      this.nextAt += isOff ? beat * 1.5 : beat;
    }
  }

  // 다음 음표까지의 박자. 마지막 소절은 네 음표마다 갈수록 빨라진다
  private pace(): number {
    const { beat } = STAGES[this.stage];
    if (this.stage < FINALE) return beat;
    const at = this.rolled % ROLL.length;
    this.rolled += 1;
    return ROLL[at];
  }

  // 열 개씩 섞어 꺼낸다
  private draw() {
    const { off, flip } = STAGES[this.stage];
    if (this.bag.length === 0) {
      const at = Array.from({ length: BAG }, (_, i) => i),
        offs = this.shuffle(at).slice(0, off),
        flips = this.shuffle(at).slice(0, flip);
      this.bag = at.map((i) => ({ isOff: offs.includes(i), isFlipped: flips.includes(i) }));
    }
    return this.bag.pop() ?? { isOff: false, isFlipped: false };
  }

  private shuffle(list: readonly number[]): number[] {
    const keyed = list.map((value) => ({ value, key: this.rand() }));
    keyed.sort((a, b) => a.key - b.key);
    return keyed.map(({ value }) => value);
  }

  // 같은 쪽이 거듭 나오는 일을 줄인다
  private pick(): Way {
    // rand 는 1 보다 작아 늘 넷 안이다
    const roll = this.rand() * WAYS.length,
      at = Math.floor(roll),
      way = WAYS[at],
      isAgain = way === this.last && this.rand() < 0.7;
    if (!isAgain) this.last = way;
    else this.last = WAYS[(at + 1) % WAYS.length];
    return this.last;
  }
}
