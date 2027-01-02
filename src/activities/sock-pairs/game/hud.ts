import { add, isPcScreen } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { Pops } from "@/lib/game-kit/pops";
import { INK, LIME } from "@/lib/game-kit/theme";

import { TIP } from "./copy";

// 화면에 얹는 글자와 표시(두 색만): 맞춘 켤레의 수(양말 그림 옆), 판정 글자, 내 머리 위의 한마디, 처음에 눌러 보라는 손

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

/** 맞춘 켤레의 수 앞에 붙는 양말 그림 */
const SOCK =
  '<svg viewBox="0 0 20 22" width="15" height="17" aria-hidden="true" style="margin-right:5px;vertical-align:-3px"><path d="M6 1.5h7v10.2l4.6 3.1a3.2 3.2 0 0 1-1.8 5.8H9.2A4.2 4.2 0 0 1 5 16.4z" fill="none" stroke="INK" stroke-width="2.2" stroke-linejoin="round"/><path d="M6 5.6h7" stroke="INK" stroke-width="2.2"/></svg>'.replaceAll(
    "INK",
    INK,
  );

/** PC 에서 한마디가 정수리에서 왼쪽으로 떨어지는 만큼(px) */
const PC_BESIDE = 76;

/** 게임 위에 얹는 것 */
export class Hud {
  readonly frame: GameFrame;
  private readonly pops: Pops;
  private readonly count: HTMLElement;
  private readonly word: HTMLElement;
  private readonly finger: HTMLElement;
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
    tally.setAttribute("role", "status");
    this.count = add(tally, "span", {
      fontSize: "17px",
      fontWeight: "800",
      fontVariantNumeric: "tabular-nums",
    });
    pill.prepend(tally);
    this.pops = new Pops(root);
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
    this.finger = add(root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      display: "none",
      willChange: "transform",
    });
    this.finger.innerHTML = FINGER;
  }

  /** 맞춘 켤레의 수(goal 이 null 이면 감춘다 — 목표 없이 계속 놀 때) */
  setCount(count: number, goal: number | null) {
    const tally = this.count.parentElement;
    if (tally) tally.style.display = goal === null ? "none" : "inline-flex";
    this.count.textContent = `${count}/${goal ?? 0}`;
  }

  /** 그 자리에 판정 글자를 띄운다. isLoud: 크게(맞췄다) */
  pop(text: string, at: Point, isLoud: boolean) {
    this.pops.show(text, at.x, at.y, isLoud);
  }

  /** 한마디를 띄운다(seconds 동안) */
  say(text: string, seconds = 1.3) {
    this.word.textContent = text;
    this.word.style.opacity = "1";
    this.wordLeft = seconds;
  }

  /** 하던 말을 거둔다 */
  hush() {
    this.wordLeft = 0;
    this.word.style.opacity = "0";
  }

  /** 한 프레임: 한마디를 내 머리 위(at)에 붙인다 */
  update(dt: number, at: Point) {
    if (this.wordLeft <= 0) return;
    this.wordLeft -= dt;
    if (this.wordLeft <= 0) this.word.style.opacity = "0";
    const isPc = isPcScreen(this.frame.root);
    this.word.style.fontSize = isPc ? "24px" : "16px";
    const width = this.word.offsetWidth,
      room = this.frame.root.clientWidth - width - 8,
      // PC 에서는 커진 위의 판이 머리 바로 위까지 온다 — 말은 머리의 왼쪽에 붙인다
      wanted = isPc ? at.x - width - PC_BESIDE : at.x - width / 2,
      fitted = Math.min(room, wanted),
      x = Math.max(8, fitted),
      above = isPc ? at.y + 10 : at.y - 54,
      y = Math.max(64, above);
    this.word.style.transform = `translate(${x}px, ${y}px)`;
  }

  /** 눌러 보라는 손을 그 자리에 둔다(null 이면 감춘다). press: 누르는 정도(0..1) */
  showFinger(at: Point | null, press = 0) {
    this.finger.style.display = at ? "block" : "none";
    if (!at) return;
    // 손끝이 누를 자리에 닿는다 — 손바닥은 그 아래로 내려가 양말의 무늬를 덜 가린다
    const x = at.x - 22,
      y = at.y + 4 - press * 9,
      size = 1 - press * 0.1;
    this.finger.style.transform = `translate(${x}px, ${y}px) scale(${size})`;
  }

  /** 글자와 표시를 거둔다(새 판) */
  clear() {
    this.frame.clear();
    this.pops.clear();
    this.wordLeft = 0;
    this.word.style.opacity = "0";
    this.showFinger(null);
  }

  dispose() {
    this.frame.dispose();
  }
}
