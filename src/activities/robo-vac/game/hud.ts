import { add } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import { COUNTDOWN_FROM, GOAL } from "./rules";

// 게임 위에 얹는 글자(두 색): 틀의 위 가운데 판에 먹은 먼지의 수, 묶음이 바뀔 때 뜨는 한 줄, 막바지에 크게 세는 남은 수.
// 한 줄과 남은 수는 방 아래(엄지 자리)에 뜬다 — 방 위에 얹으면 맨 윗줄의 먼지와 양말을 가린다

/** 조작 안내 한 줄 */
const TIP = "쓱 밀면 그쪽으로 가요";
/** 방 아래에 뜨는 것들의 자리(세운 폰): 조작 안내가 있던 곳 */
const FOOT = "calc(44px + env(safe-area-inset-bottom))";
/** 눕힌 화면에서 한 줄이 뜨는 자리: 방 왼쪽 빈자리의 위 */
const SIDE_TOP = "calc(72px + env(safe-area-inset-top))";
/** 세운 폰에서 조작 안내의 자리: 가운데에서 조금 왼쪽 — 오른쪽 아래는 시연하는 손가락의 자리다 */
const TIP_LEFT = "calc(50% - 28px)";
/** 한 줄이 떠 있는 시간(ms) */
const LINE_MS = 1500;

/** 게임 위의 글자 */
export class Hud {
  readonly frame: GameFrame;
  private readonly count: HTMLElement;
  private readonly line: HTMLElement;
  private readonly left: HTMLElement;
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
      bottom: FOOT,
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
    this.left = add(this.frame.root, "p", {
      position: "absolute",
      left: "50%",
      bottom: "calc(20px + env(safe-area-inset-bottom))",
      transform: "translateX(-50%)",
      margin: "0",
      color: INK,
      fontSize: "76px",
      lineHeight: "1",
      fontWeight: "800",
      fontVariantNumeric: "tabular-nums",
      opacity: "0",
      pointerEvents: "none",
    });
    // 위 가운데 판이 같은 수를 읽어 준다 — 큰 숫자는 눈으로만 본다
    this.left.setAttribute("aria-hidden", "true");
    this.setCount(0, true);
  }

  /** 먹은 먼지의 수. hasGoal 이 아니면(계속 놀 때) 수만 센다 */
  setCount(eaten: number, hasGoal: boolean) {
    const text = hasGoal ? `먼지 ${eaten}/${GOAL}` : `먼지 ${eaten}`;
    if (this.count.textContent === text) return;
    this.count.textContent = text;
    const remaining = GOAL - eaten,
      isClosing = hasGoal && remaining > 0 && remaining <= COUNTDOWN_FROM;
    const closing = isClosing ? remaining : null;
    this.countDown(closing);
    if (REDUCED_MOTION || eaten === 0) return;
    this.count.animate([{ transform: "scale(1.18)" }, { transform: "scale(1)" }], {
      duration: 160,
      easing: "ease-out",
    });
  }

  // 막바지: 남은 수를 크게 센다(줄어들 때마다 통 튄다). null 이면 내린다
  private countDown(remaining: number | null) {
    this.left.style.opacity = remaining === null ? "0" : "1";
    if (remaining === null) return;
    this.hush();
    this.left.textContent = String(remaining);
    if (REDUCED_MOTION) return;
    this.left.animate(
      [{ transform: "translateX(-50%) scale(1.5)" }, { transform: "translateX(-50%) scale(1)" }],
      { duration: 220, easing: "ease-out" },
    );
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
      left: isTurned ? "auto" : TIP_LEFT,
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
    Object.assign(this.left.style, {
      left: isTurned ? "56px" : "50%",
      bottom: isTurned ? "64px" : "calc(20px + env(safe-area-inset-bottom))",
      fontSize: isTurned ? "56px" : "76px",
    });
    Object.assign(this.line.style, {
      top: isTurned ? SIDE_TOP : "auto",
      bottom: isTurned ? "auto" : FOOT,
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
