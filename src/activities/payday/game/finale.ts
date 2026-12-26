import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Tone } from "./hud";
import { CATCH_Y } from "./rules";

// 끝 장면: 다 모아서 폴짝거리는데 고지서가 날아와 저금통 옆구리에 철썩 붙고, 동전이 몽땅 빠져나간다.
// 빈 저금통을 거꾸로 들고 탈탈 털어 보면 마지막 동전 하나가 톡 떨어져 또르르 굴러가 버린다. 어이가 없어 웃음이 난다.
// 월급은 통장을 스쳐 갈 뿐이다

/** 깬 뒤(초): 고지서가 나타나는 때·붙는 때·동전이 다 빠져나간 때·마지막 동전이 떨어지는 때·웃는 때·끝 화면이 뜨는 때 */
const BILL_AT = 1.45,
  STRIKE_AT = 1.95,
  DRAINED_AT = 3.25,
  LAST_COIN_AT = 4.2,
  LAUGH_AT = 4.75,
  ENDING_AT = 5.25;
/** 웃음이 다 번진 때 — 눌러 넘기면 여기로 건너뛴다(끝 화면 뒤로 웃는 모습이 보이게) */
const LAUGH_SECONDS = 0.2,
  LAUGHING_AT = LAUGH_AT + LAUGH_SECONDS;
/** 끝 화면이 떠 있는 시간(초) */
const ENDING_SECONDS = 1.6;
/** 뒤집는 데 걸리는 시간(초)과, 거꾸로 든 저금통을 터는 횟수 */
const FLIP_SECONDS = 0.28,
  SHAKES = 3;
/** 빠져나가는 동전 사이(초) */
const LEAK_EVERY = 0.035;
/** 마지막 고지서: 크기(보통 것의 몇 배)·붙는 자리(저금통 가운데에서 옆으로, m)·기운 각 — 저금통과 얼굴을 가리지 않게 옆구리에 비스듬히 */
const BILL_SIZE = 1.7,
  BILL_ASIDE = 0.4,
  BILL_SLANT = -0.42;
/** 고지서가 날아오는 시간(끝에 살짝 남겨 붙는 순간까지 보인다)·동전이 빠져나가는 시간(초) */
const BILL_FALL = STRIKE_AT - BILL_AT + 0.12,
  DRAIN_SECONDS = DRAINED_AT - STRIKE_AT;
/** 고지서가 나타나는 높이(m) */
const BILL_FROM = 7.4;
/** 눌러 넘기기는 깬 뒤 이만큼(초) 지나야 듣는다 — 받느라 누르던 손에 잔치가 날아가지 않게 */
const SKIP_AFTER = 0.35;

/** 끝 장면이 쓰는 것들 */
export interface FinaleParts {
  items: {
    slap(
      kind: "bill",
      x: number,
      look: { size: number; hold: number; aside: number; slant: number },
    ): void;
    toss(
      kind: "bill" | "coin",
      from: { x: number; y: number },
      speed: { x: number; y: number },
      look: { life: number; size: number; spin: number },
    ): void;
    roll(kind: "coin", from: { x: number; y: number }, speed: { x: number; y: number }): void;
  };
  hud: {
    setCount(count: number, change?: "up" | "down" | "none"): void;
    frame: { showEnding(note: string, title: string, fromY?: number, extra?: string): void };
  };
  sounds: { play(key: "hit" | "drain" | "oink" | "whoosh" | "coin", rate?: number): void };
  stage: { bump(power: number): void; zoom(power: number): void };
  say(text: string, tone: Tone): void;
  onFinished(): void;
}

/** 끝 화면에 쓸 글: 농담 한 줄, 크게 보일 걸린 시간, 그 아래 내 최고와 견준 한 줄(없으면 빈 글) */
export interface FinaleWords {
  note: string;
  title: string;
  extra: string;
}

/** 끝 장면 */
export class Finale {
  /** 깬 뒤 지난 시간(깨기 전에는 null) */
  private since: number | null = null;
  private step = 0;
  private leak = 0;
  private saved = 0;
  private shaken = 0;
  private hasLaughed = false;
  private words: FinaleWords = { note: "", title: "", extra: "" };

  constructor(private readonly parts: FinaleParts) {}

  /** 끝 장면이 돌고 있나 */
  get isOn(): boolean {
    return this.since !== null;
  }

  /** 폴짝거릴 때인가(고지서가 붙기 전까지) */
  get isCheering(): boolean {
    return this.since !== null && this.since < STRIKE_AT;
  }

  /** 저금통이 털리기 시작했나 */
  get isDrained(): boolean {
    return this.since !== null && this.since >= STRIKE_AT;
  }

  /** 빈 저금통을 거꾸로 뒤집은 정도(0..1) */
  get flip(): number {
    return this.ramp(DRAINED_AT, FLIP_SECONDS);
  }

  /** 거꾸로 든 저금통을 터는 손짓(-1..1) — 뒤집고 나서 마지막 동전이 떨어질 때까지 SHAKES 번 */
  get shake(): number {
    if (REDUCED_MOTION) return 0;
    const from = DRAINED_AT + FLIP_SECONDS,
      span = LAST_COIN_AT - from,
      ratio = this.ramp(from, span);
    if (ratio <= 0 || ratio >= 1) return 0;
    const phase = ratio * SHAKES * Math.PI * 2;
    return Math.sin(phase);
  }

  /** 어이없어 웃는 정도(0..1) */
  get laugh(): number {
    return this.ramp(LAUGH_AT, LAUGH_SECONDS);
  }

  /** 깬 순간에 부른다. saved: 모은 수, words: 끝 화면의 글 */
  start(saved: number, words: FinaleWords) {
    this.since = 0;
    this.step = 0;
    this.leak = 0;
    this.shaken = 0;
    this.hasLaughed = false;
    this.saved = saved;
    this.words = words;
  }

  /** 거둔다(한 번 더, 계속 놀기) */
  reset() {
    this.since = null;
    this.step = 0;
  }

  /** 눌러 넘긴다(깬 적 있는 사람만): 첫 번은 곧바로 끝 화면으로, 끝 화면에서 누르면 바로 마친다. 넘겼으면 true */
  skip(): boolean {
    if (this.since === null || this.since < SKIP_AFTER || this.step >= 6) return false;
    if (this.step === 5) {
      this.finish();
      return true;
    }
    this.parts.hud.setCount(0);
    this.since = Math.max(this.since, LAUGHING_AT);
    this.showEnding();
    return true;
  }

  /** x: 받는 사람의 가로 자리 */
  update(dt: number, x: number) {
    if (this.since === null) return;
    this.since += dt;
    const { parts } = this;
    if (this.step === 0 && this.since >= BILL_AT) {
      this.step = 1;
      const fall = (BILL_FROM - CATCH_Y) / (STRIKE_AT - BILL_AT),
        from = { x: x + BILL_ASIDE, y: BILL_FROM },
        speed = { x: 0, y: 3 - fall };
      parts.items.toss("bill", from, speed, { life: BILL_FALL, size: BILL_SIZE, spin: 0.6 });
      parts.sounds.play("whoosh", 0.7);
    }
    if (this.step === 1 && this.since >= STRIKE_AT) {
      this.step = 2;
      parts.items.slap("bill", x, {
        size: BILL_SIZE,
        hold: DRAIN_SECONDS,
        aside: BILL_ASIDE,
        slant: BILL_SLANT,
      });
      parts.sounds.play("hit", 0.8);
      parts.sounds.play("drain");
      parts.say("카드값", "bad");
      if (!REDUCED_MOTION) parts.stage.bump(1);
    }
    if (this.step === 2) this.drain(dt, x);
    if (this.step === 3) this.rattle(x);
    if (this.step === 4 && !this.hasLaughed && this.since >= LAUGH_AT) {
      this.hasLaughed = true;
      parts.say("허허", "good");
    }
    if (this.step === 4 && this.since >= ENDING_AT) this.showEnding();
    if (this.step === 5 && this.since >= ENDING_AT + ENDING_SECONDS) this.finish();
  }

  /* ─── 내부 ─────────────────────────── */

  // from 부터 seconds 에 걸쳐 0 에서 1 로
  private ramp(from: number, seconds: number): number {
    if (this.since === null) return 0;
    const ratio = (this.since - from) / seconds,
      capped = Math.min(1, ratio);
    return Math.max(0, capped);
  }

  // 동전이 줄줄이 위로 빠져나가고 수가 0 까지 내려간다
  private drain(dt: number, x: number) {
    const { parts } = this;
    const done = this.ramp(STRIKE_AT, DRAIN_SECONDS);
    const kept = this.saved * (1 - done),
      left = Math.round(kept);
    parts.hud.setCount(left);
    this.leak += dt;
    const mouth = { x, y: CATCH_Y + 0.1 };
    while (this.leak >= LEAK_EVERY) {
      this.leak -= LEAK_EVERY;
      const side = Math.random() < 0.5 ? -1 : 1;
      const speed = { x: side * (0.6 + Math.random() * 2.6), y: 9 + Math.random() * 5 };
      parts.items.toss("coin", mouth, speed, { life: 1.1, size: 1, spin: 9 });
    }
    if (done < 1) return;
    this.step = 3;
    parts.hud.setCount(0, "down");
    parts.sounds.play("oink", 0.7);
  }

  // 거꾸로 들고 턴다: 털 때마다 휙 소리가 나고, 끝에 동전 하나가 톡 떨어져 굴러간다
  private rattle(x: number) {
    const { parts } = this;
    const since = this.since ?? 0,
      from = DRAINED_AT + FLIP_SECONDS,
      each = (LAST_COIN_AT - from) / SHAKES,
      beats = (since - from) / each,
      due = Math.floor(beats);
    if (due >= this.shaken && this.shaken < SHAKES && since >= from) {
      this.shaken += 1;
      parts.sounds.play("whoosh", 1.5);
      // 털 때마다 바짝 당겨 본다
      if (!REDUCED_MOTION) parts.stage.zoom(1);
    }
    if (since < LAST_COIN_AT) return;
    this.step = 4;
    const side = x > 0 ? -1 : 1,
      slot = { x: x + side * 0.1, y: CATCH_Y - 0.5 },
      speed = { x: side * 1.5, y: 0.6 };
    parts.items.roll("coin", slot, speed);
    parts.sounds.play("coin", 0.55);
    parts.say("어?", "bad");
  }

  private showEnding() {
    this.step = 5;
    const { note, title, extra } = this.words;
    this.parts.hud.frame.showEnding(note, title, 70, extra);
  }

  private finish() {
    this.step = 6;
    this.parts.onFinished();
  }
}
