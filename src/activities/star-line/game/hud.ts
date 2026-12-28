import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Point } from "./view";
import { TIP } from "./words";

// 별 보러 갈래의 화면 표시: 공용 틀(GameFrame)에 그린 별자리의 수, 옆에서 건네는 한마디,
// 긋는 법을 보여 주는 손 모양, 손을 놓쳐 못 잡는 동안의 남은 시간 고리를 더한다

/** 한마디가 떠 있는 시간(ms) */
const SAY_MS = 1400;
/** 고리의 지름(px) */
const RING_SIZE = 58;
/** 긋는 법을 보여 주는 손 그림(던져 버려와 같은 손): 크기와 검지 끝의 자리(px) */
const HAND = { w: 60, h: 75, tipX: 22, tipY: 5 };
const HAND_ICON = `<svg viewBox="0 0 48 60" width="${HAND.w}" height="${HAND.h}" aria-hidden="true"><path d="M18 4c3 0 5 2 5 5v17l2-.5c2-2 6-1.5 7 1 2.5-1.500 6-.5 7 2 3-.5 5.5 1.5 5.5 5v10c0 9-6 15-15 15h-3c-6 0-9-3-12-8L7 37c-2-3.5 2.5-7 5.5-4l.5.5V9c0-3 2-5 5-5z" fill="${LIME}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/></svg>`;
/** 한마디의 자리: 세로 화면은 앉은 사람의 머리 왼쪽(화면 높이의 이 비율만큼 아래에서 띄운다), 눕힌 화면은 왼쪽 위 */
const WORD_UP = 0.352,
  WORD_WIDE_TOP = 64,
  WORD_EDGE = 12;

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  private readonly count: HTMLElement;
  private readonly word: HTMLElement;
  private readonly hand: HTMLElement;
  private readonly ring: HTMLElement;
  private hush: ReturnType<typeof setTimeout> | null = null;
  private isTipOn = true;
  private done = "";
  private gauge = "";

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(parent, TIP, isMuted, on);
    const { pill, root, tip } = this.frame;
    // 밤하늘 위라 안내는 라임 판에 짙은 글씨로 뒤집는다
    style(tip, { background: LIME, color: INK, maxWidth: "70vw", textAlign: "center" });
    this.count = document.createElement("span");
    style(this.count, { fontSize: "15px", fontWeight: "700", fontVariantNumeric: "tabular-nums" });
    this.count.setAttribute("role", "status");
    pill.prepend(this.count);
    this.word = add(root, "p", {
      position: "absolute",
      margin: "0",
      padding: "10px 16px",
      borderRadius: "999px",
      background: LIME,
      color: INK,
      fontSize: "16px",
      fontWeight: "700",
      whiteSpace: "nowrap",
      opacity: "0",
      transition: "opacity .18s",
    });
    this.word.setAttribute("aria-live", "polite");
    this.hand = add(root, "div", {
      position: "absolute",
      left: `${-HAND.tipX}px`,
      top: `${-HAND.tipY}px`,
      width: `${HAND.w}px`,
      height: `${HAND.h}px`,
      transformOrigin: `${HAND.tipX}px ${HAND.tipY}px`,
      pointerEvents: "none",
      display: "none",
      willChange: "transform",
    });
    this.hand.innerHTML = HAND_ICON;
    this.ring = add(root, "div", {
      position: "absolute",
      left: `${-RING_SIZE / 2}px`,
      top: `${-RING_SIZE / 2}px`,
      width: `${RING_SIZE}px`,
      height: `${RING_SIZE}px`,
      borderRadius: "50%",
      display: "none",
      // 가운데를 뚫어 고리로 만든다
      mask: "radial-gradient(circle, transparent 56%, #000 58%)",
    });
  }

  /** 그린 별자리의 수. goal 이 null 이면(계속 놀 때) 수만 보인다 */
  setDone(done: number, goal: number | null) {
    this.done = goal === null ? `별자리 ${done}` : `별자리 ${done}/${goal}`;
    this.write();
  }

  /** 유성 게이지: full 칸 가운데 filled 칸이 찼다 */
  setGauge(filled: number, full: number) {
    const empty = full - filled;
    this.gauge = "★".repeat(filled) + "☆".repeat(empty);
    this.write();
  }

  private write() {
    this.count.textContent = `${this.done} ${this.gauge}`;
  }

  /** 화면 크기에 맞춰 한마디와 시작 안내의 자리를 잡는다 — 사람을 덮지 않는 한 자리를 같이 쓴다 */
  layout(width: number, height: number) {
    const isWide = width > height,
      lifted = height * WORD_UP,
      up = Math.round(lifted),
      spot = isWide
        ? { left: `${WORD_EDGE}px`, right: "auto", top: `${WORD_WIDE_TOP}px`, bottom: "auto" }
        : { left: `${WORD_EDGE}px`, right: "auto", top: "auto", bottom: `${up}px` };
    style(this.word, spot);
    style(this.frame.tip, { ...spot, transform: "none" });
  }

  /** 시작 안내를 보이거나 거둔다 */
  showTip(isShown: boolean) {
    this.isTipOn = isShown;
    this.frame.showTip(isShown);
    if (isShown) this.quiet();
  }

  /** 한마디를 잠깐 띄운다(시작 안내가 떠 있는 동안에는 안 띄운다 — 말은 늘 하나만) */
  say(text: string) {
    if (this.isTipOn) return;
    if (this.hush) clearTimeout(this.hush);
    this.word.textContent = text;
    this.word.style.opacity = "1";
    if (!REDUCED_MOTION)
      this.word.animate([{ scale: "0.8" }, { scale: "1.06", offset: 0.6 }, { scale: "1" }], {
        duration: 220,
        easing: "ease-out",
      });
    this.hush = setTimeout(() => this.quiet(), SAY_MS);
  }

  /** 한마디를 거둔다 */
  quiet() {
    if (this.hush) clearTimeout(this.hush);
    this.hush = null;
    this.word.style.opacity = "0";
  }

  /** 긋는 법을 보여 주는 손 모양: at 자리(px)에. isDown 이면 누른 모양. null 이면 거둔다 */
  showHand(at: Point | null, isDown = false) {
    this.hand.style.display = at ? "block" : "none";
    if (!at) return;
    const scale = isDown ? 0.9 : 1.08,
      opacity = isDown ? "1" : "0.8";
    style(this.hand, { transform: `translate(${at.x}px, ${at.y}px) scale(${scale})`, opacity });
  }

  /** 손을 놓쳐 못 잡는 동안: at 자리(px)에 남은 시간(left: 1 → 0)의 고리. null 이면 거둔다 */
  showStun(at: Point | null, left = 0) {
    this.ring.style.display = at ? "block" : "none";
    if (!at) return;
    const degrees = left * 360,
      turn = Math.round(degrees);
    style(this.ring, {
      transform: `translate(${at.x}px, ${at.y}px)`,
      background: `conic-gradient(${LIME} ${turn}deg, ${INK} ${turn}deg)`,
    });
  }

  /** 끝 화면·한마디·손 모양을 모두 거둔다(한 번 더, 계속 놀기) */
  clear() {
    this.frame.clear();
    this.quiet();
    this.showHand(null);
    this.showStun(null);
  }

  /** 치운다 */
  dispose() {
    this.quiet();
    this.frame.dispose();
  }
}
