import { add, style } from "@/lib/game-kit/dom";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Advice } from "./hint";

// 손 그림: 글을 읽지 않아도 조작을 알게, 손가락이 판을 누르고 있거나(걷는다) 판에서 떨어진다(숨는다).
// 누를 때는 판이 짙게 차고 물결이 퍼지고, 뗄 때는 판이 비고 손가락이 위로 떠서 까딱거린다

const FINGER_ICON =
  '<svg viewBox="0 0 24 24" width="40" height="40" fill="currentColor" aria-hidden="true"><path d="M9.2 12.6V4.7a1.7 1.7 0 013.4 0v5.2l5 1.1a2.2 2.2 0 011.7 2.5l-.7 4.7a3.2 3.2 0 01-3.2 2.7h-3.7a3.2 3.2 0 01-2.6-1.4l-3.4-4.9a1.5 1.5 0 012.3-1.9z"/></svg>';
/** 판의 지름(px) */
const PAD = 76;
/** 발밑에서 판까지(px)·아래 안내 글이 차지하는 높이(px)·옆에 둘 때 몸에서 떨어지는 거리(px) */
const BELOW = 44,
  TIP_ROOM = 104,
  ASIDE = 64;

/** 손 그림 */
export class HandCue {
  private readonly root: HTMLElement;
  private readonly pad: HTMLElement;
  private readonly ripple: HTMLElement;
  private readonly finger: HTMLElement;
  private readonly ticks: HTMLElement;
  private shown: Advice | null = null;
  private isLoud = false;

  constructor(parent: HTMLElement) {
    this.root = add(parent, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      width: `${PAD}px`,
      height: `${PAD}px`,
      opacity: "0",
      transition: "opacity .18s",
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
      transition: "background .1s, transform .1s",
    });
    this.ticks = add(this.root, "div", {
      position: "absolute",
      left: "50%",
      top: "-30px",
      width: "44px",
      height: "22px",
      marginLeft: "-22px",
      display: "flex",
      justifyContent: "space-between",
      alignItems: "flex-end",
    });
    for (const [height, lean] of [
      [12, -24],
      [20, 0],
      [12, 24],
    ] as const)
      add(this.ticks, "span", {
        width: "5px",
        height: `${height}px`,
        borderRadius: "3px",
        background: INK,
        transform: `rotate(${lean}deg)`,
      });
    this.finger = add(this.root, "div", {
      position: "absolute",
      inset: "0",
      display: "grid",
      placeItems: "center",
      transition: "transform .12s cubic-bezier(.3,1.6,.5,1), color .1s",
    });
    this.finger.innerHTML = FINGER_ICON;
    if (REDUCED_MOTION) return;
    const loop: KeyframeAnimationOptions = { duration: 900, iterations: Infinity };
    this.ripple.animate(
      [
        { transform: "scale(1)", opacity: 0.9 },
        { transform: "scale(1.7)", opacity: 0 },
      ],
      loop,
    );
    this.ticks.animate([{ transform: "translateY(4px)" }, { transform: "translateY(-5px)" }], {
      duration: 320,
      iterations: Infinity,
      direction: "alternate",
      easing: "ease-in-out",
    });
  }

  /** 걷는 사람의 발(px) 곁에 둔다: 발밑에 자리가 있으면 그 아래, 없으면(가로 화면·작은 화면) 몸 옆 — 사람을 가리지 않게 */
  place(feet: { x: number; y: number }) {
    const parent = this.root.parentElement;
    if (!parent) return;
    const top = feet.y + BELOW,
      floor = parent.clientHeight - TIP_ROOM;
    const hasRoom = top + PAD <= floor;
    const side = feet.x + ASIDE,
      isCramped = side + PAD > parent.clientWidth,
      aside = isCramped ? feet.x - ASIDE - PAD : side;
    const x = hasRoom ? feet.x - PAD / 2 : aside,
      y = hasRoom ? top : feet.y - PAD - 20;
    this.root.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
  }

  /** 손이 할 일을 보인다. null 이면 감춘다. isLoud: 지금 손이 그와 다르게 하고 있다(또렷하게) */
  show(advice: Advice | null, isLoud: boolean) {
    if (advice === this.shown && isLoud === this.isLoud) return;
    this.shown = advice;
    this.isLoud = isLoud;
    if (advice === null) {
      this.root.style.opacity = "0";
      return;
    }
    const isPress = advice === "press";
    this.root.style.opacity = isLoud ? "1" : "0.5";
    style(this.pad, {
      background: isPress ? INK : LIME,
      border: isPress ? `3px solid ${INK}` : `3px dashed ${INK}`,
      transform: isPress ? "scale(.92)" : "none",
    });
    this.ripple.style.display = isPress ? "block" : "none";
    this.ticks.style.display = isPress ? "none" : "flex";
    style(this.finger, {
      color: isPress ? LIME : INK,
      transform: isPress ? "translateY(3px) scale(.94)" : "translateY(-9px)",
    });
  }
}
