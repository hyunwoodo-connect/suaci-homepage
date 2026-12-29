import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import { TRIPS } from "./rules";

// 게임 위에 얹는 표시: 몇 번째 탑인가, 손이 미는 정도, 그때그때의 한마디, 장면이 바뀔 때의 막

const STACK_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="4.5" rx="1.5"/><rect x="4" y="9.8" width="16" height="4.5" rx="1.5"/><rect x="4" y="15.6" width="16" height="4.5" rx="1.5"/></svg>';
/** 손이 미는 정도를 보이는 줄의 반폭(px) */
const TRACK = 70;

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  private readonly tally: HTMLElement;
  private readonly number: HTMLElement;
  private readonly track: HTMLElement;
  private readonly knob: HTMLElement;
  private readonly bubble: HTMLElement;
  private readonly curtain: HTMLElement;
  private shown = "";

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(parent, "기우는 반대로 밀어요", isMuted, on);
    const root = this.frame.root;
    this.tally = document.createElement("div");
    style(this.tally, { display: "flex", alignItems: "center", gap: "5px" });
    this.tally.setAttribute("role", "status");
    this.tally.innerHTML = STACK_ICON;
    this.number = add(this.tally, "span", {
      display: "inline-block",
      minWidth: "34px",
      fontSize: "17px",
      fontWeight: "800",
      fontVariantNumeric: "tabular-nums",
      letterSpacing: "-0.02em",
    });
    this.frame.pill.prepend(this.tally);

    this.track = add(root, "div", {
      position: "absolute",
      left: "50%",
      bottom: "calc(env(safe-area-inset-bottom) + 96px)",
      width: `${TRACK * 2}px`,
      height: "6px",
      marginLeft: `-${TRACK}px`,
      borderRadius: "3px",
      background: INK,
      opacity: "0",
      transition: "opacity .15s",
    });
    this.knob = add(this.track, "div", {
      position: "absolute",
      left: "50%",
      top: "50%",
      width: "34px",
      height: "34px",
      margin: "-17px 0 0 -17px",
      borderRadius: "50%",
      background: LIME,
      border: `3px solid ${INK}`,
      boxSizing: "border-box",
    });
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
    });
    this.curtain = add(root, "div", {
      position: "absolute",
      inset: "0",
      background: LIME,
      opacity: "0",
      transition: REDUCED_MOTION ? "none" : "opacity .16s",
    });
    this.setTrip(0);
  }

  /** 몇 번째 탑을 나르는 중인가(0부터). null 이면 수를 감춘다(목표 없이 놀 때) */
  setTrip(trip: number | null) {
    this.tally.style.display = trip === null ? "none" : "flex";
    if (trip === null) return;
    const text = `${Math.min(TRIPS, trip + 1)}/${TRIPS}`;
    if (text === this.shown) return;
    this.shown = text;
    this.number.textContent = text;
  }

  /** 손이 미는 정도(-1..1). null 이면 손을 뗐다 */
  setPush(push: number | null) {
    this.track.style.opacity = push === null ? "0" : "0.9";
    if (push === null) return;
    const offset = push * TRACK;
    this.knob.style.transform = `translateX(${offset}px)`;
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
