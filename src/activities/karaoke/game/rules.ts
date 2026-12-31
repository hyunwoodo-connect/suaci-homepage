import { HEARTS } from "../goal";

// 금요일 노래방: 박자에 맞춰 화살표가 오고, 그때 그쪽으로 쓱 밀면 그 춤을 춘다.
// 딱 맞을수록 하트가 많이 차서 먼저 끝난다. 그림은 모른다

export type Way = "left" | "right" | "up" | "down";
const WAYS: readonly Way[] = ["left", "right", "up", "down"];
/** 거꾸로 추는 별난 음표가 뜻하는 쪽 */
const FLIP: Record<Way, Way> = { left: "right", right: "left", up: "down", down: "up" };

export type Verdict = "perfect" | "good" | "miss";
/** 박자에서 벗어난 시간(초): 딱 · 괜찮음 */
const PERFECT = 0.085,
  GOOD = 0.19;
/** 하트: 딱 · 괜찮음 · 놓침 */
const PAY: Record<Verdict, number> = { perfect: 2, good: 1, miss: -2 };
/** 음표가 보이기 시작하는 때(박자 몇 초 전) */
export const LEAD = 1.9;

/** 판: 하트가 이만큼 차면 · 한 박의 길이(초) · 엇박이 끼는 비율 · 거꾸로 음표의 비율 */
export const STAGES = [
  { from: 0, beat: 0.74, off: 0, flip: 0 },
  { from: 20, beat: 0.62, off: 0.14, flip: 0 },
  { from: 62, beat: 0.6, off: 0.2, flip: 0.28 },
  { from: 112, beat: 0.52, off: 0.3, flip: 0.24 },
] as const;

export interface Note {
  id: number;
  /** 화면에 그려진 쪽 · 밀어야 하는 쪽 */
  shown: Way;
  way: Way;
  isFlipped: boolean;
  at: number;
  verdict: Verdict | null;
}

export type Happening =
  | { type: "judged"; note: Note; verdict: Verdict; combo: number; early: number }
  | { type: "stage"; stage: number }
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
    this.time += dt;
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
    if (off > GOOD) {
      // 박자 사이의 헛손질: 두 번째부터 콤보와 하트를 잃는다(마구 밀기 막기)
      this.stray += 1;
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
      this.combo = 0;
    } else {
      this.stray = 0;
      this.combo += 1;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
    }
    out.push({ type: "judged", note, verdict, combo: this.combo, early });
    // 첫 판에서 놓친 것은 하트를 깎지 않는다(배우는 동안)
    const isLearning = this.stage === 0 && verdict === "miss";
    this.pay(isLearning ? 0 : PAY[verdict], out);
  }

  private pay(count: number, out: Happening[]) {
    // 넘어온 판의 아래로는 줄지 않는다
    const floor = STAGES[this.stage].from,
      paid = Math.max(floor, this.hearts + count);
    this.hearts = Math.min(HEARTS, paid);
    if (this.hearts >= HEARTS) {
      this.isClear = true;
      out.push({ type: "clear" });
      return;
    }
    const next = STAGES[this.stage + 1];
    if (!next || this.hearts < next.from) return;
    this.stage += 1;
    out.push({ type: "stage", stage: this.stage });
  }

  // 앞으로 LEAD 초 동안의 음표를 채운다
  private fill() {
    while (this.nextAt <= this.time + LEAD) {
      const { beat, off, flip } = STAGES[this.stage];
      const shown = this.pick(),
        isFlipped = this.rand() < flip;
      this.notes.push({
        id: this.nextId,
        shown,
        way: isFlipped ? FLIP[shown] : shown,
        isFlipped,
        at: this.nextAt,
        verdict: null,
      });
      this.nextId += 1;
      const isOff = this.rand() < off;
      this.nextAt += isOff ? beat * 1.5 : beat;
    }
  }

  // 같은 쪽이 거듭 나오는 일을 줄인다
  private pick(): Way {
    const at = Math.floor(this.rand() * WAYS.length),
      way = WAYS[Math.min(at, WAYS.length - 1)],
      isAgain = way === this.last && this.rand() < 0.7;
    if (!isAgain) this.last = way;
    else this.last = WAYS[(at + 1) % WAYS.length];
    return this.last;
  }
}
