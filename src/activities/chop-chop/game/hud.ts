import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import { HandCue } from "./hand";
import type { Cue } from "./hint";

// 화면 위의 글자와 표시(사이트의 두 색만): 모은 장작의 수, 손 그림, 박자 숫자, 말풍선, 누른 자리의 물결

/** 화면의 한 점(px) */
export interface Spot {
  x: number;
  y: number;
}

const WOOD_ICON =
  '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 5.5h10.5a3 6.5 0 010 13H7"/><ellipse cx="7" cy="12" rx="3" ry="6.5"/><path d="M7 10.2v3.6"/></svg>';
/** 조작 안내 한 줄 */
const TIP = "옹이 없는 쪽을 톡";
/** 떠오르는 글자를 돌려 쓰는 수 */
const POPS = 4;
/** 말풍선이 떠 있는 시간(ms) */
const SAY_MS = 1100;

/** 화면 위 표시 */
export class Hud {
  readonly frame: GameFrame;
  private readonly count: HTMLElement;
  private readonly hand: HandCue;
  private readonly pops: HTMLElement[] = [];
  private nextPop = 0;
  private readonly bubble: HTMLElement;
  private readonly marks: HTMLElement[] = [];
  private nextMark = 0;
  private bubbleUntil = 0;
  private shownCount = "";

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(parent, TIP, isMuted, on);
    const { root, pill } = this.frame;
    const tally = document.createElement("span");
    style(tally, { display: "flex", alignItems: "center", gap: "6px" });
    tally.innerHTML = WOOD_ICON;
    this.count = add(tally, "span", {
      fontSize: "17px",
      fontWeight: "700",
      fontVariantNumeric: "tabular-nums",
    });
    pill.prepend(tally);
    for (let i = 0; i < 2; i += 1) {
      const mark = add(root, "div", {
        position: "absolute",
        left: "0",
        top: "0",
        width: "64px",
        height: "64px",
        margin: "-32px 0 0 -32px",
        borderRadius: "50%",
        border: `3px solid ${LIME}`,
        boxSizing: "border-box",
        opacity: "0",
      });
      this.marks.push(mark);
    }
    this.hand = new HandCue(root);
    for (let i = 0; i < POPS; i += 1) {
      const pop = add(root, "div", {
        position: "absolute",
        left: "0",
        top: "0",
        padding: "4px 12px",
        borderRadius: "999px",
        background: LIME,
        color: INK,
        fontSize: "22px",
        fontWeight: "800",
        whiteSpace: "nowrap",
        opacity: "0",
      });
      this.pops.push(pop);
    }
    this.bubble = add(root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      padding: "9px 14px",
      borderRadius: "16px",
      background: INK,
      color: LIME,
      fontSize: "16px",
      fontWeight: "700",
      whiteSpace: "nowrap",
      opacity: "0",
      transition: "opacity .12s",
    });
  }

  /** 모은 장작. goal 이 null 이면(계속 놀기) 수만 */
  setWood(wood: number, goal: number | null) {
    // 굵은 통나무·금빛 장작으로 넘겨 모아도 목표까지만 센다
    const text = goal === null ? String(wood) : `${Math.min(wood, goal)}/${goal}`;
    if (text === this.shownCount) return;
    this.shownCount = text;
    this.count.textContent = text;
    if (REDUCED_MOTION) return;
    this.count.animate([{ transform: "scale(1.35)" }, { transform: "scale(1)" }], {
      duration: 160,
      easing: "ease-out",
    });
  }

  /** 손 그림 */
  showHand(cue: Cue | null, isLow: boolean) {
    this.hand.show(cue, isLow);
  }

  /** 가로로 낮은 화면에서는 안내 글을 아래 가장자리로 내린다(불과 사람을 가리지 않게) */
  layout(isLow: boolean) {
    const { tip } = this.frame;
    tip.style.bottom = isLow
      ? "calc(10px + env(safe-area-inset-bottom))"
      : "calc(44px + env(safe-area-inset-bottom))";
    tip.style.fontSize = isLow ? "15px" : "17px";
    tip.style.padding = isLow ? "8px 16px" : "13px 20px";
  }

  /** at 에서 글자가 떠오른다. isBig: 크게(박자) */
  pop(at: Spot, text: string, isBig = false) {
    const pop = this.pops[this.nextPop];
    this.nextPop = (this.nextPop + 1) % POPS;
    pop.textContent = text;
    pop.style.fontSize = isBig ? "30px" : "20px";
    const x = Math.round(at.x),
      y = Math.round(at.y);
    const from = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    pop.getAnimations().forEach((animation) => animation.cancel());
    if (REDUCED_MOTION) {
      pop.animate(
        [
          { transform: from, opacity: 1, offset: 0 },
          { transform: from, opacity: 1, offset: 0.8 },
          { transform: from, opacity: 0, offset: 1 },
        ],
        { duration: 600 },
      );
      return;
    }
    pop.animate(
      [
        { transform: `${from} scale(.5)`, opacity: 0, offset: 0 },
        { transform: `${from} translateY(-10px) scale(1.25)`, opacity: 1, offset: 0.22 },
        { transform: `${from} translateY(-22px) scale(1)`, opacity: 1, offset: 0.7 },
        { transform: `${from} translateY(-40px) scale(1)`, opacity: 0, offset: 1 },
      ],
      { duration: 620, easing: "ease-out" },
    );
  }

  /** 머리 위(at)의 말풍선 한마디 */
  say(text: string) {
    this.bubble.textContent = text;
    this.bubble.style.opacity = "1";
    this.bubbleUntil = performance.now() + SAY_MS;
  }

  /** 말풍선이 머리(at)를 따라가고, 때가 되면 사라진다 */
  follow(at: Spot) {
    if (this.bubbleUntil === 0) return;
    if (performance.now() > this.bubbleUntil) {
      this.bubbleUntil = 0;
      this.bubble.style.opacity = "0";
      return;
    }
    const x = Math.round(at.x),
      y = Math.round(at.y);
    this.bubble.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
  }

  /** 누른 자리에 물결(누름에 바로 답한다) */
  mark(at: Spot) {
    const mark = this.marks[this.nextMark];
    this.nextMark = (this.nextMark + 1) % this.marks.length;
    const x = Math.round(at.x),
      y = Math.round(at.y);
    const from = `translate(${x}px, ${y}px)`;
    // 움직임 줄이기: 퍼지지 않고 잠깐 보였다 사라진다(누름에 답은 한다)
    if (REDUCED_MOTION) {
      mark.animate(
        [
          { transform: from, opacity: 0.9 },
          { transform: from, opacity: 0 },
        ],
        { duration: 150 },
      );
      return;
    }
    mark.animate(
      [
        { transform: `${from} scale(.5)`, opacity: 0.9 },
        { transform: `${from} scale(1.3)`, opacity: 0 },
      ],
      { duration: 260, easing: "ease-out" },
    );
  }

  /** 끝 화면과 떠 있던 것을 거둔다 */
  clear() {
    this.frame.clear();
    this.bubbleUntil = 0;
    this.bubble.style.opacity = "0";
    this.hand.show(null, false);
  }

  dispose() {
    this.frame.dispose();
  }
}
