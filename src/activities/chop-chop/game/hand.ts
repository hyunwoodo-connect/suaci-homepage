import { add, style } from "@/lib/game-kit/dom";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Cue } from "./hint";

// 손 그림: 글을 읽지 않아도 조작을 알게, 눌러야 할 쪽의 엄지 자리에서 손가락이 판을 톡톡 친다.
// 다람쥐가 앉아 있을 때는 판이 점선으로 비고 손가락이 떠서 기다린다(지금은 누르지 말라는 뜻)

const FINGER_ICON =
  '<svg viewBox="0 0 24 24" width="40" height="40" fill="currentColor" aria-hidden="true"><path d="M9.2 12.6V4.7a1.7 1.7 0 013.4 0v5.2l5 1.1a2.2 2.2 0 011.7 2.5l-.7 4.7a3.2 3.2 0 01-3.2 2.7h-3.7a3.2 3.2 0 01-2.6-1.4l-3.4-4.9a1.5 1.5 0 012.3-1.9z"/></svg>';
const WAIT_ICON =
  '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" aria-hidden="true"><path d="M8.5 6v12M15.5 6v12"/></svg>';
/** 판의 지름(px) */
const PAD = 76;

/** 손 그림 */
export class HandCue {
  private readonly root: HTMLElement;
  private readonly pad: HTMLElement;
  private readonly ripple: HTMLElement;
  private readonly finger: HTMLElement;
  private readonly taps: Animation[] = [];
  private side = 0;
  private isWaiting = false;

  constructor(parent: HTMLElement) {
    this.root = add(parent, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      width: `${PAD}px`,
      height: `${PAD}px`,
      opacity: "0",
      transition: "opacity .15s",
    });
    this.root.setAttribute("aria-hidden", "true");
    this.ripple = add(this.root, "div", {
      position: "absolute",
      inset: "0",
      borderRadius: "50%",
      border: `3px solid ${INK}`,
      boxSizing: "border-box",
    });
    this.pad = add(this.root, "div", {
      position: "absolute",
      inset: "0",
      borderRadius: "50%",
      boxSizing: "border-box",
      display: "grid",
      placeItems: "center",
    });
    this.finger = add(this.root, "div", {
      position: "absolute",
      inset: "0",
      display: "grid",
      placeItems: "center",
    });
    this.finger.innerHTML = FINGER_ICON;
    if (REDUCED_MOTION) return;
    // 톡: 손가락이 내려와 판을 누르고 물결이 퍼진다
    const beat: KeyframeAnimationOptions = { duration: 640, iterations: Infinity };
    this.taps.push(
      this.ripple.animate(
        [
          { transform: "scale(1)", opacity: 0, offset: 0 },
          { transform: "scale(1)", opacity: 0.9, offset: 0.3 },
          { transform: "scale(1.7)", opacity: 0, offset: 1 },
        ],
        beat,
      ),
      this.finger.animate(
        [
          { transform: "translateY(-12px)", offset: 0 },
          { transform: "translateY(4px) scale(.92)", offset: 0.3 },
          { transform: "translateY(-12px)", offset: 0.7 },
          { transform: "translateY(-12px)", offset: 1 },
        ],
        beat,
      ),
      this.pad.animate(
        [
          { transform: "scale(1)", offset: 0 },
          { transform: "scale(.88)", offset: 0.3 },
          { transform: "scale(1)", offset: 0.6 },
          { transform: "scale(1)", offset: 1 },
        ],
        beat,
      ),
    );
  }

  /** 손 그림을 보인다(null 이면 감춘다). isLow: 가로로 낮은 화면 — 엄지 자리가 화면 가운데 높이다 */
  show(cue: Cue | null, isLow: boolean) {
    const parent = this.root.parentElement;
    if (!cue || !parent) {
      if (this.side !== 0) this.root.style.opacity = "0";
      this.side = 0;
      return;
    }
    if (cue.side === this.side && cue.isWaiting === this.isWaiting) return;
    this.side = cue.side;
    this.isWaiting = cue.isWaiting;
    const { clientWidth: wide, clientHeight: tall } = parent;
    const share = cue.side < 0 ? 0.2 : 0.8,
      level = isLow ? 0.6 : 0.8;
    const x = wide * share - PAD / 2,
      y = tall * level - PAD / 2;
    this.root.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
    this.root.style.opacity = "1";
    const { isWaiting } = cue;
    style(this.pad, {
      background: isWaiting ? LIME : INK,
      border: isWaiting ? `3px dashed ${INK}` : `3px solid ${INK}`,
      color: INK,
    });
    this.pad.innerHTML = isWaiting ? WAIT_ICON : "";
    style(this.finger, {
      color: LIME,
      display: isWaiting ? "none" : "grid",
    });
    this.ripple.style.display = isWaiting ? "none" : "block";
    for (const tap of this.taps) {
      if (isWaiting) tap.cancel();
      else tap.play();
    }
  }
}
