import { add } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import { PULL_SIGN, TIP, WAIT_SIGN } from "./copy";

// 화면에 얹는 글자와 표시(두 색만): 넣은 켤레의 수(양말 그림 옆), 내 머리 위의 한마디, 고양이 머리 위의 '헛짚음 몇 번째', 처음에 끌어 보라는 손

/** 화면의 한 점(px) */
export interface Point {
  x: number;
  y: number;
}

/** 잡아 끌어 보라는 손 */
const FINGER =
  '<svg viewBox="0 0 48 62" width="50" height="65" aria-hidden="true"><path d="M18 31V11a5 5 0 0 1 10 0v15l10 2.2a6 6 0 0 1 4.8 7L41 48a8.5 8.5 0 0 1-8.4 7.2H22.4a8.5 8.5 0 0 1-7-3.7L7.2 39.8a4.4 4.4 0 0 1 6.9-5.4L18 38z" fill="LIME" stroke="INK" stroke-width="3.4" stroke-linejoin="round"/></svg>'
    .replace("LIME", LIME)
    .replace("INK", INK);

/** 넣은 켤레의 수 앞에 붙는 양말 그림 */
const SOCK =
  '<svg viewBox="0 0 20 22" width="15" height="17" aria-hidden="true" style="margin-right:5px;vertical-align:-3px"><path d="M6 1.5h7v10.2l4.6 3.1a3.2 3.2 0 0 1-1.8 5.8H9.2A4.2 4.2 0 0 1 5 16.4z" fill="none" stroke="INK" stroke-width="2.2" stroke-linejoin="round"/><path d="M6 5.6h7" stroke="INK" stroke-width="2.2"/></svg>'.replaceAll(
    "INK",
    INK,
  );
/** 고양이가 세는 것의 이름 — 다 차면 한 켤레를 꺼내 간다 */
const MARK_WORD = "MISS";

/** 게임 위에 얹는 것 */
export class Hud {
  readonly frame: GameFrame;
  private readonly count: HTMLElement;
  private readonly word: HTMLElement;
  private readonly marks: HTMLElement;
  private readonly finger: HTMLElement;
  /** 지금 찾는 무늬(작게) — 두 손이 양말을 당기느라 든 한 짝이 안 보일 때도 여기 있다 */
  private readonly wanted: HTMLCanvasElement;
  /** 당기는 동안 늘 떠 있는 신호: HOLD(안에 무리가 차오른다) · PULL! */
  private readonly sign: HTMLElement;
  private readonly signWord: HTMLElement;
  private readonly strain: HTMLElement;
  private wordLeft = 0;

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(parent, TIP, isMuted, on);
    const { root, pill } = this.frame;
    const tally = document.createElement("span");
    // 양말 그림과 수가 한 줄에 — 좁은 알약에서도 꺾이지 않는다
    Object.assign(tally.style, {
      display: "inline-flex",
      alignItems: "center",
      whiteSpace: "nowrap",
    });
    pill.style.whiteSpace = "nowrap";
    pill.style.flexWrap = "nowrap";
    tally.innerHTML = SOCK;
    this.count = add(tally, "span", {
      fontSize: "15px",
      fontWeight: "600",
      fontVariantNumeric: "tabular-nums",
    });
    pill.prepend(tally);
    this.wanted = document.createElement("canvas");
    this.wanted.width = this.wanted.height = 48;
    Object.assign(this.wanted.style, {
      width: "22px",
      height: "22px",
      marginRight: "7px",
      borderRadius: "7px",
      border: `1.5px solid ${INK}`,
      flex: "none",
    });
    pill.prepend(this.wanted);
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
    this.sign = add(root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      display: "none",
      minWidth: "104px",
      padding: "8px 16px",
      boxSizing: "border-box",
      borderRadius: "999px",
      border: `3px solid ${INK}`,
      overflow: "hidden",
      textAlign: "center",
      fontSize: "20px",
      fontWeight: "900",
      whiteSpace: "nowrap",
      willChange: "transform",
    });
    this.strain = add(this.sign, "div", {
      position: "absolute",
      inset: "0",
      background: LIME,
      opacity: "0.45",
      transformOrigin: "left",
    });
    this.signWord = add(this.sign, "span", { position: "relative" });
    this.marks = add(root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      display: "none",
      padding: "4px 9px",
      borderRadius: "999px",
      background: INK,
      color: LIME,
      fontSize: "13px",
      fontWeight: "700",
      whiteSpace: "nowrap",
      fontVariantNumeric: "tabular-nums",
      willChange: "transform",
    });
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
    const tally = this.count.parentElement;
    if (tally) tally.style.display = goal === null ? "none" : "inline-flex";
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
      above = at.y - 54,
      y = Math.max(64, above);
    this.word.style.transform = `translate(${x}px, ${y}px)`;
  }

  /** 고양이 머리 위(at)에 지금까지 센 것을 글로 보인다("틀림 2/3"). 센 것이 없거나 at 이 null 이면 감춘다 */
  showMarks(at: Point | null, strikes: number, limit: number, isAlarmed: boolean) {
    const isShown = at !== null && strikes > 0;
    this.marks.style.display = isShown ? "block" : "none";
    if (!at || !isShown) return;
    this.marks.textContent = `${MARK_WORD} ${strikes}/${limit}`;
    const phase = performance.now() / 28,
      wobble = isAlarmed && !REDUCED_MOTION ? Math.sin(phase) * 3 : 0,
      x = at.x - this.marks.offsetWidth / 2 + wobble,
      y = at.y - 26;
    this.marks.style.transform = `translate(${x}px, ${y}px)`;
  }

  /** 당기는 신호를 at 위에 띄운다(null 이면 감춘다). strain: 버티는데 끌어서 쌓인 무리(0..1, 1 이면 놓친다) */
  showSign(at: Point | null, isPull: boolean, strain = 0) {
    this.sign.style.display = at ? "block" : "none";
    if (!at) return;
    this.signWord.textContent = isPull ? PULL_SIGN : WAIT_SIGN;
    this.sign.style.background = isPull ? LIME : INK;
    this.sign.style.color = isPull ? INK : LIME;
    const filled = isPull ? 0 : strain;
    this.strain.style.transform = `scaleX(${filled})`;
    const beat = performance.now() / 70,
      pulse = REDUCED_MOTION ? 0 : Math.sin(beat) * 0.07,
      size = isPull ? 1.2 + pulse : 1,
      width = this.sign.offsetWidth,
      room = this.frame.root.clientWidth - width - 16,
      wanted = at.x - width / 2,
      fitted = Math.min(room, wanted),
      x = Math.max(16, fitted),
      above = at.y - 74,
      y = Math.max(112, above);
    this.sign.style.transform = `translate(${x}px, ${y}px) scale(${size})`;
  }

  /** 눌러 보라는 손을 그 자리에 둔다(null 이면 감춘다). press: 누르는 정도(0..1) */
  showFinger(at: Point | null, press = 0) {
    this.finger.style.display = at ? "block" : "none";
    if (!at) return;
    // 손끝이 발끝의 아래 가장자리에 닿게 — 발끝을 덮지 않는다
    const x = at.x - 22,
      y = at.y + 10 - press * 9,
      size = 1 - press * 0.08;
    this.finger.style.transform = `translate(${x}px, ${y}px) scale(${size})`;
  }

  /** 지금 찾는 무늬를 알약에 그린다 */
  setWanted(pattern: CanvasImageSource) {
    const pen = this.wanted.getContext("2d");
    pen?.drawImage(pattern, 0, 0, 48, 48);
  }

  /** 글자와 표시를 거둔다(새 판) */
  clear() {
    this.frame.clear();
    this.wordLeft = 0;
    this.word.style.opacity = "0";
    this.showMarks(null, 0, 0, false);
    this.showFinger(null);
    this.showSign(null, false);
  }

  dispose() {
    this.frame.dispose();
  }
}
