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
/** 손 모양과 고리의 지름(px) */
const HAND_SIZE = 26,
  RING_SIZE = 58;

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  private readonly count: HTMLElement;
  private readonly word: HTMLElement;
  private readonly hand: HTMLElement;
  private readonly ring: HTMLElement;
  private hush: ReturnType<typeof setTimeout> | null = null;

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(parent, TIP, isMuted, on);
    const { pill, root, tip } = this.frame;
    // 밤하늘 위라 안내는 라임 판에 짙은 글씨로 뒤집는다
    style(tip, { background: LIME, color: INK, maxWidth: "88vw", textAlign: "center" });
    this.count = document.createElement("span");
    style(this.count, { fontSize: "15px", fontWeight: "700", fontVariantNumeric: "tabular-nums" });
    this.count.setAttribute("role", "status");
    pill.prepend(this.count);
    this.word = add(root, "p", {
      position: "absolute",
      left: "50%",
      bottom: "calc(44px + env(safe-area-inset-bottom))",
      transform: "translateX(-50%)",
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
      left: `${-HAND_SIZE / 2}px`,
      top: `${-HAND_SIZE / 2}px`,
      width: `${HAND_SIZE}px`,
      height: `${HAND_SIZE}px`,
      borderRadius: "50%",
      background: LIME,
      border: `3px solid ${INK}`,
      boxSizing: "border-box",
      display: "none",
      willChange: "transform",
    });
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
    this.count.textContent = goal === null ? `별자리 ${done}` : `별자리 ${done}/${goal}`;
  }

  /** 한마디를 잠깐 띄운다 */
  say(text: string) {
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
    const scale = isDown ? 0.8 : 1.1,
      opacity = isDown ? "0.95" : "0.6";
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
