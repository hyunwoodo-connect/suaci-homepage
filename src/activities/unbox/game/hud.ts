import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import { TIP } from "./words";

// 이 게임의 글자(DOM): 위 판의 "뜯은 수 / 열 개"와 사람 머리 위에 잠깐 뜨는 한마디(혼잣말). 나가기·소리·시계·끝 화면은 공용 틀(frame)이 한다.

/** 한마디가 떠 있는 시간(ms) */
const WORD_MS = 1100;
const SVG = "http://www.w3.org/2000/svg";

/** 화면의 한 자리(px) */
export interface ScreenSpot {
  x: number;
  y: number;
}

/** 한마디가 뜨는 자리: 가운데(px)와 넘지 않을 폭(px) */
export interface WordSpot {
  x: number;
  y: number;
  maxWidth: number;
}

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  private readonly tally: HTMLElement;
  private readonly word: HTMLElement;
  private wordMotion: Animation | null = null;
  private readonly thread: SVGSVGElement;
  private readonly threadLine: SVGLineElement;
  private readonly threadEnd: SVGCircleElement;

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
    this.thread = document.createElementNS(SVG, "svg");
    this.threadLine = document.createElementNS(SVG, "line");
    this.threadEnd = document.createElementNS(SVG, "circle");
    Object.assign(this.thread.style, {
      position: "absolute",
      inset: "0",
      width: "100%",
      height: "100%",
      pointerEvents: "none",
      display: "none",
    });
    for (const [part, width] of [
      [this.threadLine, "3.5"],
      [this.threadEnd, "3"],
    ] as const) {
      part.setAttribute("stroke", INK);
      part.setAttribute("stroke-width", width);
      part.setAttribute("stroke-linecap", "round");
      this.thread.append(part);
    }
    this.threadLine.setAttribute("stroke-dasharray", "1 8");
    this.threadEnd.setAttribute("r", "9");
    this.threadEnd.setAttribute("fill", LIME);
    this.threadEnd.setAttribute("fill-opacity", "0.55");
    root.append(this.thread);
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
  }

  /** 손가락(from)에서 칼끝(to)까지 가는 줄을 잇는다 — 떨어진 데를 눌러도 내가 저 칼을 움직인다는 것이 보인다.
   * strength(0..1)만큼 진하다. from 이 null 이면 거둔다 */
  tie(from: ScreenSpot | null, to: ScreenSpot, strength: number) {
    const { thread, threadLine, threadEnd } = this;
    thread.style.display = from ? "block" : "none";
    if (!from) return;
    thread.style.opacity = `${strength}`;
    threadLine.setAttribute("x1", `${from.x}`);
    threadLine.setAttribute("y1", `${from.y}`);
    threadLine.setAttribute("x2", `${to.x}`);
    threadLine.setAttribute("y2", `${to.y}`);
    threadEnd.setAttribute("cx", `${to.x}`);
    threadEnd.setAttribute("cy", `${to.y}`);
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
    // 긴 말이 화면 밖으로 잘리지 않게 가운데로 당긴다
    const half = word.offsetWidth / 2 + 8,
      room = this.frame.root.clientWidth,
      gap = room - half,
      right = Math.max(half, gap),
      atLeast = Math.max(spot.x, half),
      x = Math.min(atLeast, right);
    word.style.left = `${x}px`;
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

  /** 눕힌 폰에서는 조작 안내가 상자를 가리므로 왼쪽 아래로 작게 비킨다. 위 판도 옆으로 비키고, 한마디도 작아진다. PC 에서는 한마디가 크다 */
  stepAside(isLow: boolean, isPc: boolean) {
    const { tip, pill } = this.frame;
    // 위 판(뜯은 수·시계)은 눕힌 폰에서 사람 머리를 가린다 — 나가기 단추 옆으로 비킨다
    pill.style.left = isLow ? "calc(68px + env(safe-area-inset-left))" : "50%";
    pill.style.transform = isLow ? "none" : "translateX(-50%)";
    const usual = isPc ? "22px" : "17px";
    this.word.style.fontSize = isLow ? "15px" : usual;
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
    this.thread.remove();
    this.frame.dispose();
  }
}
