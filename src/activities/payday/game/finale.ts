import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Tone } from "./hud";
import { CATCH_Y } from "./rules";

// 끝 장면: 다 모아서 폴짝거리는데 커다란 고지서가 내리꽂히고, 저금통의 동전이 몽땅 빠져나간다. 빈 저금통을 뒤집어 털어 봐도 없다.
// 월급은 통장을 스쳐 갈 뿐이다

/** 깬 뒤(초): 고지서가 나타나는 때·꽂히는 때·동전이 다 빠져나간 때·끝 화면이 뜨는 때·끝 화면이 떠 있는 시간 */
const BILL_AT = 1.45,
  STRIKE_AT = 1.95,
  DRAINED_AT = 3.25,
  ENDING_AT = 4.35,
  ENDING_SECONDS = 2.4;
/** 빠져나가는 동전 사이(초) */
const LEAK_EVERY = 0.035;
/** 마지막 고지서의 크기(보통 것의 몇 배) */
const BILL_SIZE = 2.6;
/** 고지서가 날아오는 시간(끝에 살짝 남겨 꽂히는 순간까지 크게 보인다)·동전이 빠져나가는 시간(초) */
const BILL_FALL = STRIKE_AT - BILL_AT + 0.12,
  DRAIN_SECONDS = DRAINED_AT - STRIKE_AT;
/** 커다란 고지서가 나타나는 높이(m) */
const BILL_FROM = 7.4;

/** 끝 장면이 쓰는 것들 */
export interface FinaleParts {
  items: {
    slap(kind: "bill", x: number, size: number, hold: number): void;
    toss(
      kind: "bill" | "coin",
      from: { x: number; y: number },
      speed: { x: number; y: number },
      look: { life: number; size: number; spin: number },
    ): void;
  };
  hud: {
    setCount(count: number, change?: "up" | "down" | "none"): void;
    frame: { showEnding(note: string, title: string, fromY?: number): void };
  };
  sounds: { play(key: "hit" | "drain" | "oink" | "whoosh", rate?: number): void };
  stage: { bump(power: number): void };
  say(text: string, tone: Tone): void;
  onFinished(): void;
}

/** 끝 장면 */
export class Finale {
  /** 깬 뒤 지난 시간(깨기 전에는 null) */
  private since: number | null = null;
  private step = 0;
  private leak = 0;
  private saved = 0;
  private note = "";

  constructor(private readonly parts: FinaleParts) {}

  /** 끝 장면이 돌고 있나 */
  get isOn(): boolean {
    return this.since !== null;
  }

  /** 폴짝거릴 때인가(고지서가 꽂히기 전까지) */
  get isCheering(): boolean {
    return this.since !== null && this.since < STRIKE_AT;
  }

  /** 저금통이 털리기 시작했나 */
  get isDrained(): boolean {
    return this.since !== null && this.since >= STRIKE_AT;
  }

  /** 빈 저금통을 뒤집어 터는 정도(0..1) */
  get slump(): number {
    if (this.since === null) return 0;
    const ratio = (this.since - DRAINED_AT) / 0.35;
    const capped = Math.min(1, ratio);
    return Math.max(0, capped);
  }

  /** 깬 순간에 부른다. saved: 모은 수, note: 끝 화면의 한 줄 */
  start(saved: number, note: string) {
    this.since = 0;
    this.step = 0;
    this.leak = 0;
    this.saved = saved;
    this.note = note;
  }

  /** 거둔다(한 번 더, 계속 놀기) */
  reset() {
    this.since = null;
    this.step = 0;
  }

  /** x: 받는 사람의 가로 자리 */
  update(dt: number, x: number) {
    if (this.since === null) return;
    this.since += dt;
    const { parts } = this;
    const mouth = { x, y: CATCH_Y + 0.1 };
    if (this.step === 0 && this.since >= BILL_AT) {
      this.step = 1;
      const fall = (BILL_FROM - CATCH_Y) / (STRIKE_AT - BILL_AT);
      parts.items.toss(
        "bill",
        { x, y: BILL_FROM },
        { x: 0, y: -fall + 3 },
        { life: BILL_FALL, size: BILL_SIZE, spin: 0.6 },
      );
      parts.sounds.play("whoosh", 0.7);
    }
    if (this.step === 1 && this.since >= STRIKE_AT) {
      this.step = 2;
      parts.items.slap("bill", x, BILL_SIZE, DRAIN_SECONDS);
      parts.sounds.play("hit", 0.8);
      parts.sounds.play("drain");
      parts.say("카드값", "bad");
      if (!REDUCED_MOTION) parts.stage.bump(1);
    }
    if (this.step === 2) this.drain(dt, mouth);
    if (this.step === 3 && this.since >= ENDING_AT) {
      this.step = 4;
      parts.hud.frame.showEnding(this.note, "텅장", 70);
    }
    if (this.step === 4 && this.since >= ENDING_AT + ENDING_SECONDS) {
      this.step = 5;
      parts.onFinished();
    }
  }

  /* ─── 내부 ─────────────────────────── */

  // 동전이 줄줄이 위로 빠져나가고 수가 0 까지 내려간다
  private drain(dt: number, mouth: { x: number; y: number }) {
    const { parts } = this;
    const since = this.since ?? 0;
    const ratio = (since - STRIKE_AT) / (DRAINED_AT - STRIKE_AT),
      done = Math.min(1, ratio);
    const kept = this.saved * (1 - done),
      left = Math.round(kept);
    parts.hud.setCount(left);
    this.leak += dt;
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
}
