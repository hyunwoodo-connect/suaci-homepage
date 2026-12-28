import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import { TIP } from "./words";

// 별 보러 갈래의 화면 표시: 공용 틀(GameFrame)에 그린 별자리의 수와, 옆에서 건네는 한마디를 더한다

/** 한마디가 떠 있는 시간(ms) */
const SAY_MS = 1300;

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  private readonly count: HTMLElement;
  private readonly word: HTMLElement;
  private hush: ReturnType<typeof setTimeout> | null = null;

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(parent, TIP, isMuted, on);
    const { pill, root, tip } = this.frame;
    // 밤하늘(짙은 초록) 위라 안내는 라임 판에 짙은 글씨로 뒤집는다
    style(tip, { background: LIME, color: INK });
    this.count = document.createElement("span");
    style(this.count, { fontSize: "15px", fontWeight: "700", fontVariantNumeric: "tabular-nums" });
    this.count.setAttribute("role", "status");
    pill.prepend(this.count);
    this.word = add(root, "p", {
      position: "absolute",
      left: "50%",
      bottom: "calc(44px + env(safe-area-inset-bottom))",
      transform: "translateX(-50%)",
      margin: "0",
      padding: "11px 18px",
      borderRadius: "999px",
      background: LIME,
      color: INK,
      fontSize: "17px",
      fontWeight: "700",
      whiteSpace: "nowrap",
      opacity: "0",
      transition: "opacity .18s",
    });
    this.word.setAttribute("aria-live", "polite");
  }

  /** 그린 별자리의 수. goal 이 null 이면(계속 놀 때) 수만 보인다 */
  setDone(done: number, goal: number | null) {
    this.count.textContent = goal === null ? `별자리 ${done}` : `별자리 ${done}/${goal}`;
  }

  /** 낮은 화면(눕힌 폰)에서는 안내와 한마디를 왼쪽 아래 구석으로 비킨다 — 별자리를 안 가리게 */
  stepAside(isLow: boolean) {
    const side = isLow ? "12px" : "50%",
      shift = isLow ? "none" : "translateX(-50%)",
      bottom = isLow ? "12px" : "calc(44px + env(safe-area-inset-bottom))",
      size = isLow ? "14px" : "17px";
    for (const el of [this.frame.tip, this.word])
      style(el, { left: side, transform: shift, bottom, fontSize: size });
  }

  /** 한마디를 잠깐 띄운다 */
  say(text: string) {
    if (this.hush) clearTimeout(this.hush);
    this.word.textContent = text;
    this.word.style.opacity = "1";
    if (!REDUCED_MOTION)
      this.word.animate([{ scale: "0.8" }, { scale: "1.06", offset: 0.6 }, { scale: "1" }], {
        duration: 220,
        easing: "ease-out",
      });
    this.hush = setTimeout(() => this.quiet(), SAY_MS);
  }

  /** 한마디를 거둔다 */
  quiet() {
    if (this.hush) clearTimeout(this.hush);
    this.hush = null;
    this.word.style.opacity = "0";
  }

  /** 치운다 */
  dispose() {
    this.quiet();
    this.frame.dispose();
  }
}
