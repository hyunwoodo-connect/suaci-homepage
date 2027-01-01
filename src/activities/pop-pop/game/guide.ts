import { unit } from "@/lib/game-kit/maths";
import { say } from "@/lib/game-words";

import type { Round } from "./round";
import type { Spot } from "./sheets";
import { COLS } from "./sheets";

// 글 대신 손으로 보여 주는 안내: 처음에는 한 줄을 쓱 문지르는 손, 큰 방울이 처음 나오면 꾹 누르는 손,
// 테이프가 처음 나오면 끝을 잡고 당기는 손. 한 번 해 보면 다시 나오지 않고, 손을 대고 있는 동안에는 비킨다

/** 배울 것 */
type Lesson = "rub" | "big" | "tape" | "cat";

/** 손이 한 번 보여 주는 시간·쉬는 시간(초) */
const SHOW = 1.3,
  REST = 0.5;
/** 손을 뗀 뒤 다시 보여 주기까지(초) */
const IDLE = 1.2;
/** 큰 방울은 스치고 지나간 직후에 바로 다시 보여 준다(초) */
const IDLE_BIG = 0.2;
/** 안내 한 줄 */
const TIPS: Readonly<Record<Lesson, string>> = {
  rub: say({ ko: "쓱 문질러 터뜨려요", en: "Rub to pop", ja: "こすってプチプチ" }),
  big: say({ ko: "큰 건 꾹 눌러요", en: "Press and hold the big ones", ja: "大きいのは長押し" }),
  tape: say({
    ko: "테이프 끝을 잡고 쭉",
    en: "Pull the tape by its end",
    ja: "テープの端を引っぱる",
  }),
  cat: say({ ko: "자는 고양이는 피해요", en: "Don't wake the cat", ja: "寝てる猫はよけて" }),
};

/** 지금 보여 줄 안내 */
export interface Hint {
  tip: string;
  /** 손의 자리(없으면 글만) */
  spot: Spot | null;
  isDown: boolean;
  /** 큰 방울을 누르는 시연: 누른 세기 0..1(다른 때는 0) */
  press: number;
}

/** 안내 */
export class Guide {
  private readonly learned = new Set<Lesson>();
  private time = 0;
  private idle = 9;
  /** 고양이 안내가 떠 있은 시간 */
  private catFor = 0;

  /** 해 봤다 — 그 안내는 더 나오지 않는다 */
  learn(lesson: Lesson) {
    this.learned.add(lesson);
  }

  /** 헤맨다 — 그 안내를 다시 보여 준다 */
  remind(lesson: Lesson) {
    this.learned.delete(lesson);
  }

  /** 지금 보여 줄 안내(없으면 null) */
  update(round: Round, dt: number): Hint | null {
    this.time += dt;
    this.idle = round.finger ? 0 : this.idle + dt;
    const lesson = this.lessonFor(round);
    if (!lesson || round.mode !== "play") return null;
    if (lesson === "cat") {
      this.catFor += dt;
      if (this.catFor > 5) this.learn("cat");
      return { tip: TIPS.cat, spot: null, isDown: false, press: 0 };
    }
    const tip = TIPS[lesson];
    // 손을 대고 있는 동안과 막 뗀 직후에는 손이 비킨다(처음 배울 때만 바로 나온다)
    const pause = lesson === "big" ? IDLE_BIG : IDLE,
      isBusy = round.finger !== null || (lesson !== "rub" && this.idle < pause);
    const t = (this.time % (SHOW + REST)) / SHOW;
    if (isBusy || t > 1) return { tip, spot: null, isDown: false, press: 0 };
    return { tip, ...this.demo(lesson, round, t) };
  }

  /* ─── 내부 ─────────────────────────── */

  private lessonFor(round: Round): Lesson | null {
    const { learned } = this;
    if (!learned.has("rub")) return "rub";
    const hasTape = round.tapes.some((tape) => !tape.isOff),
      hasBig = round.bubbles.some((bubble) => bubble.isBig && bubble.state === "up");
    if (hasTape && !learned.has("tape")) return "tape";
    if (hasBig && !learned.has("big")) return "big";
    if (round.prowler && !learned.has("cat")) return "cat";
    return null;
  }

  private demo(lesson: Lesson, round: Round, t: number): Omit<Hint, "tip"> {
    const glide = t * t * (3 - 2 * t);
    if (lesson === "tape") {
      const tape = round.tapes.find((one) => !one.isOff) ?? round.tapes[0];
      const u = tape.tab.u + (tape.to.u - tape.tab.u) * glide,
        v = tape.tab.v + (tape.to.v - tape.tab.v) * glide;
      return { spot: { u, v }, isDown: true, press: 0 };
    }
    if (lesson === "big") {
      const big = round.bubbles.find((bubble) => bubble.isBig && bubble.state === "up");
      const spot = big ? { u: big.u, v: big.v } : { u: 3, v: 4 };
      // 내려와서 꾹 누르다가(고리가 조여 든다) 끝에 뗀다
      const pressed = (t - 0.2) / 0.55,
        isDown = t > 0.2 && t < 0.9,
        press = isDown ? unit(pressed) : 0;
      return { spot, isDown, press };
    }
    return { spot: { u: 0.6 + glide * (COLS - 1.2), v: 4.5 }, isDown: true, press: 0 };
  }
}
