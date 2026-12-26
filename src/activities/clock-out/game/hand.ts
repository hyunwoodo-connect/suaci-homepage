import { add, style } from "@/lib/game-kit/dom";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Advice } from "./hint";

// 손 그림: 글을 읽지 않아도 조작을 알게, 손가락이 판을 누르고 있거나(걷는다) 판에서 떨어진다(숨는다).
// 누를 때는 판이 짙게 차고 물결이 퍼진다. 뗄 때는 두 박자로 보여 준다: 눌려 있던 손가락이 위로 떨어지고 판이 비며 위쪽 화살표가 뜬다
// (가만히 뜬 손가락은 "여기를 톡 눌러라"로도 읽힌다 — 떼는 움직임을 되풀이해 보여 준다)

const FINGER_ICON =
  '<svg viewBox="0 0 24 24" width="40" height="40" fill="currentColor" aria-hidden="true"><path d="M9.2 12.6V4.7a1.7 1.7 0 013.4 0v5.2l5 1.1a2.2 2.2 0 011.7 2.5l-.7 4.7a3.2 3.2 0 01-3.2 2.7h-3.7a3.2 3.2 0 01-2.6-1.4l-3.4-4.9a1.5 1.5 0 012.3-1.9z"/></svg>';
const ARROW_ICON =
  '<svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V5M5.5 11.5L12 5l6.5 6.5"/></svg>';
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
  private readonly arrow: HTMLElement;
  /** 떼기 시연(판·손가락·화살표가 같은 박자로 돈다) */
  private readonly demo: Animation[] = [];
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
    this.arrow = add(this.root, "div", {
      position: "absolute",
      left: "50%",
      top: "-40px",
      width: "36px",
      height: "36px",
      marginLeft: "-18px",
      color: INK,
    });
    this.arrow.innerHTML = ARROW_ICON;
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
    // 떼기 시연: 눌려 있다 → 손가락이 위로 떨어지고 판이 빈다 → 떨어진 채 머문다
    const beat: KeyframeAnimationOptions = { duration: 1100, iterations: Infinity };
    this.demo.push(
      this.pad.animate(
        [
          { background: INK, transform: "scale(.92)", offset: 0 },
          { background: INK, transform: "scale(.92)", offset: 0.3 },
          { background: LIME, transform: "scale(1)", offset: 0.42 },
          { background: LIME, transform: "scale(1)", offset: 1 },
        ],
        beat,
      ),
      this.finger.animate(
        [
          { color: LIME, transform: "translateY(3px) scale(.94)", offset: 0 },
          { color: LIME, transform: "translateY(3px) scale(.94)", offset: 0.3 },
          { color: INK, transform: "translateY(-16px) scale(1)", offset: 0.5 },
          { color: INK, transform: "translateY(-12px) scale(1)", offset: 1 },
        ],
        beat,
      ),
      this.arrow.animate(
        [
          { opacity: 0, transform: "translateY(14px)", offset: 0 },
          { opacity: 0, transform: "translateY(14px)", offset: 0.3 },
          { opacity: 1, transform: "translateY(-4px)", offset: 0.55 },
          { opacity: 1, transform: "translateY(0)", offset: 0.85 },
          { opacity: 0, transform: "translateY(0)", offset: 1 },
        ],
        beat,
      ),
    );
    for (const part of this.demo) part.cancel();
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
    this.arrow.style.display = isPress ? "none" : "block";
    for (const part of this.demo) {
      if (isPress) part.cancel();
      else part.play();
    }
    style(this.finger, {
      color: isPress ? LIME : INK,
      transform: isPress ? "translateY(3px) scale(.94)" : "translateY(-12px)",
    });
  }
}
