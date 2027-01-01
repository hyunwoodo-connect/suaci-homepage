import { add, style } from "@/lib/game-kit/dom";
import { INK } from "@/lib/game-kit/theme";

// 손이 끄는 자리의 손잡이: 누른 데 고리가 생기고, 끄는 쪽으로 손잡이가 늘어난다. 처음 시범도 같은 모양이다

/** 이만큼(px) 끌면 온 힘이다 */
export const PULL = 46;

/** 끄는 손잡이 */
export class Stick {
  private readonly base: HTMLElement;
  private readonly stem: HTMLElement;
  private readonly knob: HTMLElement;

  constructor(root: HTMLElement) {
    this.base = add(root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      width: "104px",
      height: "104px",
      margin: "-52px 0 0 -52px",
      borderRadius: "50%",
      border: `3px solid ${INK}`,
      boxSizing: "border-box",
      opacity: "0",
    });
    this.stem = add(this.base, "div", {
      position: "absolute",
      left: "50%",
      top: "50%",
      height: "20px",
      marginTop: "-10px",
      borderRadius: "10px",
      background: INK,
      transformOrigin: "0 50%",
    });
    this.knob = add(this.base, "div", {
      position: "absolute",
      left: "50%",
      top: "50%",
      width: "44px",
      height: "44px",
      margin: "-22px 0 0 -22px",
      borderRadius: "50%",
      background: INK,
    });
  }

  /** (at)에 고리를 띄우고 손잡이를 (dx, dy)px 늘인다. shown: 보이는 정도, size: 고리의 크기 배수 */
  show(at: { x: number; y: number }, dx: number, dy: number, shown = 0.42, size = 1) {
    const long = Math.hypot(dx, dy),
      turn = Math.atan2(dy, dx);
    style(this.base, {
      opacity: `${shown}`,
      transform: `translate(${at.x}px, ${at.y}px) scale(${size})`,
    });
    style(this.stem, { width: `${long}px`, transform: `rotate(${turn}rad)` });
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  hide() {
    this.base.style.opacity = "0";
  }
}
