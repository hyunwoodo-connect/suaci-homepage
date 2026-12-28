import { add } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import { GOAL } from "./rules";

// 게임 위에 얹는 글자(두 색): 틀의 위 가운데 판에 먹은 먼지의 수, 묶음이 바뀔 때 뜨는 한 줄

/** 조작 안내 한 줄 */
const TIP = "쓱 밀면 그쪽으로 가요";
/** 한 줄이 떠 있는 시간(ms) */
const LINE_MS = 1500;

/** 게임 위의 글자 */
export class Hud {
  readonly frame: GameFrame;
  private readonly count: HTMLElement;
  private readonly line: HTMLElement;
  private lineTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(parent, TIP, isMuted, on);
    this.count = document.createElement("span");
    Object.assign(this.count.style, {
      fontSize: "15px",
      fontWeight: "700",
      fontVariantNumeric: "tabular-nums",
      paddingLeft: "6px",
      display: "inline-block",
    });
    this.frame.pill.prepend(this.count);
    this.line = add(this.frame.root, "p", {
      position: "absolute",
      left: "50%",
      top: "calc(72px + env(safe-area-inset-top))",
      transform: "translateX(-50%)",
      margin: "0",
      padding: "9px 16px",
      borderRadius: "999px",
      background: INK,
      color: LIME,
      fontSize: "16px",
      fontWeight: "700",
      whiteSpace: "nowrap",
      opacity: "0",
      transition: "opacity .2s",
    });
    this.setCount(0, true);
  }

  /** 먹은 먼지의 수. hasGoal 이 아니면(계속 놀 때) 수만 센다 */
  setCount(eaten: number, hasGoal: boolean) {
    const text = hasGoal ? `먼지 ${eaten}/${GOAL}` : `먼지 ${eaten}`;
    if (this.count.textContent === text) return;
    this.count.textContent = text;
    if (REDUCED_MOTION || eaten === 0) return;
    this.count.animate([{ transform: "scale(1.18)" }, { transform: "scale(1)" }], {
      duration: 160,
      easing: "ease-out",
    });
  }

  /** 한 줄을 잠깐 띄운다 */
  say(text: string) {
    if (this.lineTimer) clearTimeout(this.lineTimer);
    this.line.textContent = text;
    this.line.style.opacity = "1";
    this.lineTimer = setTimeout(() => this.hush(), LINE_MS);
  }

  /** 떠 있던 한 줄을 내린다 */
  hush() {
    if (this.lineTimer) clearTimeout(this.lineTimer);
    this.lineTimer = null;
    this.line.style.opacity = "0";
  }

  /** 눕힌 화면에서는 방이 화면 아래까지 온다 — 안내와 한 줄을 방 옆의 빈자리로 비킨다 */
  stepAside(isTurned: boolean) {
    Object.assign(this.frame.tip.style, {
      left: isTurned ? "auto" : "50%",
      right: isTurned ? "12px" : "auto",
      bottom: isTurned ? "12px" : "calc(44px + env(safe-area-inset-bottom))",
      transform: isTurned ? "none" : "translateX(-50%)",
      maxWidth: isTurned ? "104px" : "none",
      padding: isTurned ? "8px 12px" : "13px 20px",
      fontSize: isTurned ? "14px" : "17px",
      whiteSpace: isTurned ? "normal" : "nowrap",
      borderRadius: isTurned ? "20px" : "999px",
      textAlign: "center",
      wordBreak: "keep-all",
    });
    Object.assign(this.line.style, {
      left: isTurned ? "12px" : "50%",
      transform: isTurned ? "none" : "translateX(-50%)",
      maxWidth: isTurned ? "140px" : "none",
      whiteSpace: isTurned ? "normal" : "nowrap",
      borderRadius: isTurned ? "16px" : "999px",
      wordBreak: "keep-all",
    });
  }

  /** 치운다 */
  dispose() {
    this.hush();
    this.frame.dispose();
  }
}
