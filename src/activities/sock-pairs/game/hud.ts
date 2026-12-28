import { add } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import { TIP } from "./copy";

// 화면에 얹는 글자와 표시(두 색만): 넣은 켤레의 수, 내 머리 위의 한마디, 고양이 머리 위의 놓친 수, 처음에 눌러 보라는 손

/** 화면의 한 점(px) */
export interface Point {
  x: number;
  y: number;
}

/** 눌러 보라는 손 */
const FINGER =
  '<svg viewBox="0 0 48 62" width="50" height="65" aria-hidden="true"><path d="M18 31V11a5 5 0 0 1 10 0v15l10 2.2a6 6 0 0 1 4.8 7L41 48a8.5 8.5 0 0 1-8.4 7.2H22.4a8.5 8.5 0 0 1-7-3.7L7.2 39.8a4.4 4.4 0 0 1 6.9-5.4L18 38z" fill="LIME" stroke="INK" stroke-width="3.4" stroke-linejoin="round"/></svg>'
    .replace("LIME", LIME)
    .replace("INK", INK);

/** 게임 위에 얹는 것 */
export class Hud {
  readonly frame: GameFrame;
  private readonly count: HTMLElement;
  private readonly word: HTMLElement;
  private readonly marks: HTMLElement;
  private readonly markEls: HTMLElement[] = [];
  private readonly finger: HTMLElement;
  private wordLeft = 0;

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(parent, TIP, isMuted, on);
    const { root, pill } = this.frame;
    this.count = document.createElement("span");
    this.count.style.fontSize = "15px";
    this.count.style.fontWeight = "600";
    this.count.style.fontVariantNumeric = "tabular-nums";
    pill.prepend(this.count);
    this.word = add(root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      padding: "9px 15px",
      borderRadius: "18px",
      background: LIME,
      color: INK,
      fontSize: "16px",
      fontWeight: "700",
      whiteSpace: "nowrap",
      opacity: "0",
      transition: "opacity .18s",
      willChange: "transform",
    });
    this.marks = add(root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      display: "none",
      gap: "3px",
      padding: "5px 8px",
      borderRadius: "999px",
      background: INK,
      willChange: "transform",
    });
    for (let k = 0; k < 3; k += 1) {
      const mark = add(this.marks, "span", {
        color: LIME,
        fontSize: "13px",
        fontWeight: "800",
        lineHeight: "1",
        transition: "opacity .15s",
      });
      mark.textContent = "✕";
      this.markEls.push(mark);
    }
    this.finger = add(root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      display: "none",
      willChange: "transform",
    });
    this.finger.innerHTML = FINGER;
  }

  /** 넣은 켤레의 수(goal 이 null 이면 감춘다 — 목표 없이 계속 놀 때) */
  setCount(count: number, goal: number | null) {
    this.count.style.display = goal === null ? "none" : "block";
    this.count.textContent = `${count}/${goal ?? 0}`;
  }

  /** 한마디를 띄운다(seconds 동안) */
  say(text: string, seconds = 1.3) {
    this.word.textContent = text;
    this.word.style.opacity = "1";
    this.wordLeft = seconds;
  }

  /** 한 프레임: 한마디를 내 머리 위(at)에 붙인다 */
  update(dt: number, at: Point) {
    if (this.wordLeft <= 0) return;
    this.wordLeft -= dt;
    if (this.wordLeft <= 0) this.word.style.opacity = "0";
    const width = this.word.offsetWidth,
      room = this.frame.root.clientWidth - width - 8,
      wanted = at.x - width / 2,
      fitted = Math.min(room, wanted),
      x = Math.max(8, fitted),
      above = at.y - 40,
      y = Math.max(64, above);
    this.word.style.transform = `translate(${x}px, ${y}px)`;
  }

  /** 고양이 머리 위(at)에 놓친 수를 보인다. at 이 null 이면 감춘다 */
  showMarks(at: Point | null, strikes: number, isAlarmed: boolean) {
    this.marks.style.display = at ? "flex" : "none";
    if (!at) return;
    this.markEls.forEach((mark, k) => {
      mark.style.opacity = k < strikes ? "1" : "0.25";
    });
    const phase = performance.now() / 28,
      wobble = isAlarmed && !REDUCED_MOTION ? Math.sin(phase) * 3 : 0,
      x = at.x - 27 + wobble,
      y = at.y - 26;
    this.marks.style.transform = `translate(${x}px, ${y}px)`;
  }

  /** 눌러 보라는 손을 그 자리에 둔다(null 이면 감춘다). press: 누르는 정도(0..1) */
  showFinger(at: Point | null, press = 0) {
    this.finger.style.display = at ? "block" : "none";
    if (!at) return;
    const x = at.x - 22,
      y = at.y - 2 - press * 9,
      size = 1 - press * 0.08;
    this.finger.style.transform = `translate(${x}px, ${y}px) scale(${size})`;
  }

  /** 글자와 표시를 거둔다(새 판) */
  clear() {
    this.frame.clear();
    this.wordLeft = 0;
    this.word.style.opacity = "0";
    this.showMarks(null, 0, false);
    this.showFinger(null);
  }

  dispose() {
    this.frame.dispose();
  }
}
