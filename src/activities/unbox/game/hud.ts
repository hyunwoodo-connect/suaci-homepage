import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { WordSpot } from "./layout";
import { TIP } from "./words";

// 이 게임의 글자(DOM): 위 판의 "뜯은 수 / 열 개"와 상자 곁에 잠깐 뜨는 한마디. 나가기·소리·시계·끝 화면은 공용 틀(frame)이 한다.
// 끝 화면 위에 얹는 캔버스(top)도 여기서 만든다 — 꺼낸 물건이 끝 화면의 글과 함께 남는다

/** 한마디가 떠 있는 시간(ms) */
const WORD_MS = 1100;

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  /** 끝 화면(공용 틀의 라임 판) 위에 얹힌 캔버스. 손길은 받지 않는다 */
  readonly top: HTMLCanvasElement;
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
      textAlign: "center",
      lineHeight: "1.25",
      wordBreak: "keep-all",
      boxSizing: "border-box",
      width: "max-content",
      transform: "translate(-50%, -50%)",
      opacity: "0",
    });
    // 끝 화면과 같은 층에 그 뒤로 붙인다 — 끝 화면보다는 위, 나가기·소리 단추보다는 아래
    this.top = add(root, "canvas", {
      position: "absolute",
      inset: "0",
      zIndex: "2",
      width: "100%",
      height: "100%",
      pointerEvents: "none",
    });
  }

  /** 뜯은 수. null 이면 목표 없이 노는 중 — 수만 보인다 */
  setOpened(opened: number, isGoalOn: boolean) {
    const text = isGoalOn ? `${opened}/${this.goal}` : `${opened}`;
    if (this.tally.textContent !== text) this.tally.textContent = text;
  }

  /** 한마디를 spot 에 잠깐 띄운다. isStaying 이면 거둘 때(hush)까지 떠 있다 */
  say(text: string, spot: WordSpot, isStaying = false) {
    const { word } = this;
    word.textContent = text;
    word.style.left = `${spot.x}px`;
    word.style.top = `${spot.y}px`;
    word.style.maxWidth = `${spot.maxWidth}px`;
    this.wordMotion?.cancel();
    const rise = REDUCED_MOTION || isStaying ? "-50%" : "-90%",
      shown = { opacity: 1, transform: `translate(-50%, ${rise}) scale(1)` },
      frames: Keyframe[] = [
        { opacity: 0, transform: "translate(-50%, -50%) scale(.9)" },
        { opacity: 1, transform: "translate(-50%, -50%) scale(1)", offset: 0.12 },
        { ...shown, offset: 0.8 },
        { ...shown, opacity: isStaying ? 1 : 0 },
      ];
    this.wordMotion = word.animate(frames, {
      duration: WORD_MS,
      easing: "ease-out",
      fill: isStaying ? "forwards" : "none",
    });
  }

  /** 떠 있던 한마디를 거둔다 */
  hush() {
    this.wordMotion?.cancel();
  }

  /** 눕힌 폰에서는 조작 안내가 상자를 가리므로 왼쪽 아래로 작게 비킨다. 한마디도 상자 옆 좁은 데에 들어가게 작아진다 */
  stepAside(isLow: boolean) {
    const { tip } = this.frame;
    this.word.style.fontSize = isLow ? "15px" : "17px";
    this.word.style.borderRadius = isLow ? "18px" : "999px";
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
