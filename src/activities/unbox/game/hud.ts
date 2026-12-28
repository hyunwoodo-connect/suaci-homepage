import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import { TIP } from "./words";

// 이 게임의 글자(DOM): 위 판의 "뜯은 수 / 열 개"와 상자 위로 잠깐 뜨는 한마디. 나가기·소리·시계·끝 화면은 공용 틀(frame)이 한다

/** 한마디가 떠 있는 시간(ms) */
const WORD_MS = 1100;

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  private readonly tally: HTMLElement;
  private readonly word: HTMLElement;
  private wordMotion: Animation | null = null;

  constructor(
    parent: HTMLElement,
    private readonly goal: number,
    isMuted: boolean,
    on: FrameHandlers,
  ) {
    this.frame = new GameFrame(parent, TIP, isMuted, on);
    const { pill, root } = this.frame;
    this.tally = document.createElement("span");
    style(this.tally, {
      paddingLeft: "6px",
      fontSize: "15px",
      fontWeight: "700",
      fontVariantNumeric: "tabular-nums",
    });
    this.tally.setAttribute("role", "status");
    pill.prepend(this.tally);
    this.word = add(root, "p", {
      position: "absolute",
      left: "50%",
      top: "0",
      margin: "0",
      padding: "9px 16px",
      borderRadius: "999px",
      background: LIME,
      color: INK,
      border: `2px solid ${INK}`,
      fontSize: "17px",
      fontWeight: "700",
      whiteSpace: "nowrap",
      transform: "translate(-50%, -50%)",
      opacity: "0",
    });
  }

  /** 뜯은 수. null 이면 목표 없이 노는 중 — 수만 보인다 */
  setOpened(opened: number, isGoalOn: boolean) {
    const text = isGoalOn ? `${opened}/${this.goal}` : `${opened}`;
    if (this.tally.textContent !== text) this.tally.textContent = text;
  }

  /** 한마디를 (x, y)px 에 잠깐 띄운다 */
  say(text: string, x: number, y: number) {
    const { word } = this;
    word.textContent = text;
    word.style.left = `${x}px`;
    word.style.top = `${y}px`;
    this.wordMotion?.cancel();
    const rise = REDUCED_MOTION ? "-50%" : "-90%";
    this.wordMotion = word.animate(
      [
        { opacity: 0, transform: "translate(-50%, -50%) scale(.9)" },
        { opacity: 1, transform: "translate(-50%, -50%) scale(1)", offset: 0.12 },
        { opacity: 1, transform: `translate(-50%, ${rise}) scale(1)`, offset: 0.8 },
        { opacity: 0, transform: `translate(-50%, ${rise}) scale(1)` },
      ],
      { duration: WORD_MS, easing: "ease-out" },
    );
  }

  /** 떠 있던 한마디를 거둔다 */
  hush() {
    this.wordMotion?.cancel();
  }

  /** 눕힌 폰에서는 조작 안내가 상자를 가리므로 왼쪽 아래로 작게 비킨다 */
  stepAside(isLow: boolean) {
    const { tip } = this.frame;
    tip.style.left = isLow ? "calc(16px + env(safe-area-inset-left))" : "50%";
    tip.style.transform = isLow ? "none" : "translateX(-50%)";
    tip.style.bottom = isLow
      ? "calc(16px + env(safe-area-inset-bottom))"
      : "calc(44px + env(safe-area-inset-bottom))";
    tip.style.fontSize = isLow ? "13px" : "17px";
    tip.style.padding = isLow ? "9px 13px" : "13px 20px";
  }

  /** 치운다 */
  dispose() {
    this.hush();
    this.frame.dispose();
  }
}
