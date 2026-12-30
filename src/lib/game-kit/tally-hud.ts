import { add, style } from "./dom";
import type { FrameHandlers } from "./frame";
import { GameFrame } from "./frame";
import { INK, LIME, REDUCED_MOTION } from "./theme";

// 작은 게임들이 같이 쓰는 표시: 위 판의 수(그림 + 글자), 그때그때의 한마디, 장면이 바뀔 때의 막

/** 수·한마디·막이 있는 화면 표시 */
export class TallyHud {
  readonly frame: GameFrame;
  private readonly tally: HTMLElement;
  private readonly number: HTMLElement;
  private readonly bubble: HTMLElement;
  private readonly curtain: HTMLElement;
  private shown = "";

  /** tip: 조작 안내 한 줄, icon: 수 앞에 놓는 그림(svg) */
  constructor(parent: HTMLElement, tip: string, icon: string, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(parent, tip, isMuted, on);
    const root = this.frame.root;
    this.tally = document.createElement("div");
    style(this.tally, { display: "flex", alignItems: "center", gap: "5px" });
    this.tally.setAttribute("role", "status");
    this.tally.innerHTML = icon;
    this.number = add(this.tally, "span", {
      display: "inline-block",
      minWidth: "34px",
      fontSize: "17px",
      fontWeight: "800",
      fontVariantNumeric: "tabular-nums",
      letterSpacing: "-0.02em",
    });
    this.frame.pill.prepend(this.tally);
    this.bubble = add(root, "div", {
      position: "absolute",
      left: "50%",
      top: "calc(env(safe-area-inset-top) + 76px)",
      transform: "translateX(-50%)",
      padding: "8px 16px",
      borderRadius: "999px",
      background: INK,
      color: LIME,
      fontSize: "16px",
      fontWeight: "700",
      whiteSpace: "nowrap",
      opacity: "0",
      transition: "opacity .18s",
      pointerEvents: "none",
    });
    this.curtain = add(root, "div", {
      position: "absolute",
      inset: "0",
      background: LIME,
      opacity: "0",
      transition: REDUCED_MOTION ? "none" : "opacity .16s",
      pointerEvents: "none",
    });
  }

  /** 위 판의 수("3/12"). null 이면 감춘다(목표 없이 놀 때) */
  setTally(text: string | null) {
    this.tally.style.display = text === null ? "none" : "flex";
    if (text === null || text === this.shown) return;
    this.shown = text;
    this.number.textContent = text;
  }

  /** 한마디를 잠깐 띄운다 */
  say(text: string, ms = 1100) {
    this.bubble.textContent = text;
    this.bubble.style.opacity = "1";
    this.frame.after(ms, () => {
      if (this.bubble.textContent === text) this.bubble.style.opacity = "0";
    });
  }

  /** 장면이 바뀐다: 막이 잠깐 덮였다 걷힌다. 덮인 순간 onCovered */
  cut(onCovered: () => void) {
    this.curtain.style.opacity = "1";
    this.frame.after(170, () => {
      onCovered();
      this.curtain.style.opacity = "0";
    });
  }

  /** 끝 화면과 한마디를 거둔다 */
  clear() {
    this.frame.clear();
    this.bubble.style.opacity = "0";
    this.curtain.style.opacity = "0";
  }
}
