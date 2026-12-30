import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say } from "@/lib/game-words";
import { SORT_IT_GOAL } from "../goal";

// 이 게임의 화면 표시: 공용 틀(GameFrame)에 남은 수, 이어 맞힌 수, 그리고 무엇을 할지 보여 주는 손 그림을 더한다

/** 화면의 자리(px) */
export interface Spot {
  x: number;
  y: number;
}

/** 손 그림이 보여 줄 것: 그 자리에서 to 쪽으로 밀기, 또는(to 가 없으면) 그 자리를 톡 누르기 */
export interface Hint {
  from: Spot;
  to: Spot | null;
}

// 쌓인 상자 둘 — 남은 재활용
const PILE =
  '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><rect x="3" y="12" width="11" height="9" rx="1.5"/><rect x="9" y="4" width="11" height="8" rx="1.5" fill="currentColor"/><path d="M8.5 12v3"/></svg>';
// 검지를 편 손(손끝이 위)
const HAND =
  '<svg viewBox="0 0 48 62" width="58" height="75" aria-hidden="true"><path d="M18 31V11a5 5 0 0 1 10 0v15l10 2.2a6 6 0 0 1 4.8 7L41 48a8.5 8.5 0 0 1-8.4 7.2H22.4a8.5 8.5 0 0 1-7-3.7L7.2 39.8a4.4 4.4 0 0 1 6.9-5.4L18 38z" fill="LIME" stroke="INK" stroke-width="3.4" stroke-linejoin="round"/></svg>'
    .replace("LIME", LIME)
    .replace("INK", INK);
/** 손끝이 손 그림의 왼쪽 위에서 떨어진 만큼(px) */
const TIP_X = 28,
  TIP_Y = 9;

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  private readonly left: HTMLElement;
  private readonly hand: HTMLElement;
  private readonly ripple: HTMLElement;
  private handMove: Animation | null = null;
  private hintKey = "";
  /** 떠 있는 이어 맞힌 수(늘 하나) */
  private chip: HTMLElement | null = null;
  private shownCount = -1;

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(
      parent,
      say({
        ko: "같은 색 통으로 밀어요",
        en: "Swipe to the matching bin",
        ja: "同じ色のゴミ箱へスワイプ",
      }),
      isMuted,
      on,
    );
    const { pill, root } = this.frame;
    const icon = document.createElement("span");
    style(icon, { display: "grid" });
    icon.innerHTML = PILE;
    this.left = document.createElement("span");
    style(this.left, {
      minWidth: "22px",
      fontSize: "17px",
      fontWeight: "800",
      fontVariantNumeric: "tabular-nums",
      textAlign: "center",
    });
    this.left.setAttribute("role", "status");
    pill.prepend(icon, this.left);

    this.ripple = add(root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      width: "64px",
      height: "64px",
      margin: "-32px 0 0 -32px",
      boxSizing: "border-box",
      border: `4px solid ${LIME}`,
      borderRadius: "50%",
      opacity: "0",
    });
    this.hand = add(root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      opacity: "0",
      filter: "drop-shadow(0 3px 0 rgba(8,52,30,.25))",
    });
    this.hand.innerHTML = HAND;
  }

  /** 남은 수(끝없이 놀 때는 넣은 수) */
  setCount(count: number) {
    if (count === this.shownCount) return;
    const isFirst = this.shownCount < 0;
    this.shownCount = count;
    this.left.textContent = String(count);
    this.left.setAttribute("aria-label", `${say(SORT_IT_GOAL.name)} ${count}`);
    if (isFirst || REDUCED_MOTION) return;
    this.left.animate(
      [
        { transform: "scale(1.5) translateY(-2px)" },
        { transform: "scale(.9)" },
        { transform: "none" },
      ],
      { duration: 260, easing: "cubic-bezier(.3,1.4,.5,1)" },
    );
  }

  /** 낮고 넓은 화면에서는 판과 안내를 왼쪽으로 비켜 준다 — 가운데 두면 위의 바구니와 아래의 봉투를 가린다 */
  stepAside(isLow: boolean) {
    const { pill, tip } = this.frame;
    pill.style.left = isLow ? "calc(68px + env(safe-area-inset-left))" : "50%";
    pill.style.transform = isLow ? "none" : "translateX(-50%)";
    tip.style.left = isLow ? "calc(16px + env(safe-area-inset-left))" : "50%";
    tip.style.transform = isLow ? "none" : "translateX(-50%)";
    tip.style.bottom = isLow
      ? "calc(16px + env(safe-area-inset-bottom))"
      : "calc(28px + env(safe-area-inset-bottom))";
  }

  /** 손 그림으로 할 일을 보여 준다(null 이면 거둔다). 같은 것을 다시 보여 달라 하면 하던 대로 둔다 */
  showHint(hint: Hint | null) {
    const key = hint ? keyOf(hint) : "";
    if (key === this.hintKey) return;
    this.hintKey = key;
    this.handMove?.cancel();
    this.handMove = null;
    this.ripple.getAnimations().forEach((animation) => animation.cancel());
    if (!hint) return;
    const { from, to } = hint;
    const x = from.x - TIP_X,
      y = from.y - TIP_Y + 26;
    if (!to) {
      this.tap(x, y, from);
      return;
    }
    const dx = to.x - from.x,
      dy = to.y - from.y;
    this.swipe(x, y, dx, dy);
  }

  /** 이어 맞힌 수를 그 자리(px)에 띄운다 */
  showCombo(combo: number, at: Spot) {
    const room = this.frame.root.clientWidth - 74,
      left = at.x - 30,
      inside = Math.max(10, left),
      x = Math.min(room, inside);
    const grown = 20 + combo * 0.8,
      size = Math.min(36, grown);
    this.chip?.remove();
    const chip = add(this.frame.root, "span", {
      position: "absolute",
      left: `${x}px`,
      top: `${at.y - 58}px`,
      padding: "4px 12px 5px",
      borderRadius: "999px",
      background: INK,
      color: LIME,
      fontSize: `${size}px`,
      fontWeight: "800",
      letterSpacing: "-0.04em",
      lineHeight: "1",
    });
    this.chip = chip;
    chip.textContent = `×${combo}`;
    const rise = REDUCED_MOTION ? 0 : -34;
    const show = chip.animate(
      [
        { transform: "translateY(0) scale(.4)", opacity: 0 },
        { transform: `translateY(${rise * 0.5}px) scale(1.14)`, opacity: 1, offset: 0.22 },
        { transform: `translateY(${rise * 0.7}px) scale(1)`, opacity: 1, offset: 0.7 },
        { transform: `translateY(${rise}px) scale(.9)`, opacity: 0 },
      ],
      { duration: 620, easing: "ease-out" },
    );
    show.onfinish = () => chip.remove();
    show.oncancel = () => chip.remove();
  }

  /** 떠 있는 것을 거둔다(판을 새로 차릴 때) */
  calm() {
    this.showHint(null);
    this.chip?.remove();
    this.chip = null;
  }

  dispose() {
    this.frame.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 손이 물건에 닿아 통 쪽으로 휙 밀고 사라진다 — 되풀이
  private swipe(x: number, y: number, dx: number, dy: number) {
    const far = Math.hypot(dx, dy) || 1,
      most = far * 0.62,
      reach = Math.min(most, 150),
      mx = (dx / far) * reach,
      my = (dy / far) * reach;
    const at = `translate(${x}px, ${y}px)`,
      there = `translate(${x + mx}px, ${y + my}px)`;
    this.handMove = this.hand.animate(
      [
        { transform: `${at} scale(1.15)`, opacity: 0, offset: 0 },
        { transform: `${at} scale(1)`, opacity: 1, offset: 0.08 },
        { transform: `${at} scale(.9)`, opacity: 1, offset: 0.3 },
        { transform: `${there} scale(.9)`, opacity: 1, offset: 0.66 },
        { transform: `${there} scale(.9)`, opacity: 1, offset: 0.9 },
        { transform: `${there} scale(1)`, opacity: 0, offset: 1 },
      ],
      { duration: 1250, iterations: Infinity, easing: "cubic-bezier(.4,0,.2,1)" },
    );
  }

  // 손이 그 자리를 톡톡 누른다
  private tap(x: number, y: number, from: Spot) {
    const at = `translate(${x}px, ${y}px)`;
    this.handMove = this.hand.animate(
      [
        { transform: `${at} scale(1.12)`, opacity: 1 },
        { transform: `${at} scale(.86)`, opacity: 1, offset: 0.35 },
        { transform: `${at} scale(1.12)`, opacity: 1 },
      ],
      { duration: 620, iterations: Infinity, easing: "ease-in-out" },
    );
    const spot = `translate(${from.x}px, ${from.y}px)`;
    this.ripple.animate(
      [
        { transform: `${spot} scale(.3)`, opacity: 0, offset: 0 },
        { transform: `${spot} scale(.4)`, opacity: 1, offset: 0.35 },
        { transform: `${spot} scale(1.3)`, opacity: 0, offset: 0.9 },
        { transform: `${spot} scale(1.3)`, opacity: 0, offset: 1 },
      ],
      { duration: 620, iterations: Infinity, easing: "ease-out" },
    );
  }
}

/* ─── 내부 ─────────────────────────── */

// 손 그림이 같은 것을 보여 주는 중인지 가리는 이름(몇 px 흔들려도 같은 것이다)
function keyOf({ from, to }: Hint): string {
  const coarse = (n: number) => Math.round(n / 12);
  const start = `${coarse(from.x)},${coarse(from.y)}`;
  return to ? `${start}>${coarse(to.x)},${coarse(to.y)}` : `${start}!`;
}
