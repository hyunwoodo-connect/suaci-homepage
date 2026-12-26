import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

// 꼬인 하루의 화면 표시: 공용 틀(GameFrame)에 정리한 줄의 칸, 처음에 보여 주는 손짓(끌기·돌리기), 떠오르는 한마디를 더한다

// 검지를 편 손
const HAND_ICON =
  '<svg viewBox="0 0 24 24" width="44" height="44" fill="LIME" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" aria-hidden="true"><path d="M9 11V4.6a1.6 1.6 0 013.2 0V10l5.1 1c1.1.2 1.9 1.2 1.9 2.3V16c0 3-2.4 5.4-5.4 5.4h-1.9c-1.6 0-3.1-.8-4.1-2.1L4.9 15a1.5 1.5 0 012.3-1.9L9 14.8z"/></svg>'.replace(
    "LIME",
    LIME,
  );
/** 손 그림에서 손가락 끝이 있는 자리(px) — 이 점이 가리키는 곳에 온다 */
const TIP_X = 19,
  TIP_Y = 6;

/** 화면의 한 점(px) */
export interface Spot {
  x: number;
  y: number;
}

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  private readonly slotRow: HTMLElement;
  private readonly slots: HTMLElement[] = [];
  private readonly tally: HTMLElement;
  private readonly hand: HTMLElement;
  private showing: Animation | null = null;
  private done = 0;

  /** count: 정리할 줄의 수 */
  constructor(parent: HTMLElement, count: number, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(parent, "구슬을 끌어서 줄을 풀어요", isMuted, on);
    const { pill, root } = this.frame;
    this.slotRow = document.createElement("div");
    style(this.slotRow, { display: "flex", gap: "5px", alignItems: "center" });
    this.slotRow.setAttribute("role", "status");
    for (let i = 0; i < count; i += 1) {
      const slot = add(this.slotRow, "span", {
        width: "13px",
        height: "13px",
        boxSizing: "border-box",
        borderRadius: "50%",
        border: `2px solid ${INK}`,
      });
      this.slots.push(slot);
    }
    this.tally = document.createElement("span");
    style(this.tally, { display: "none", fontSize: "17px", fontWeight: "800" });
    pill.prepend(this.slotRow, this.tally);

    this.hand = add(root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      width: "44px",
      height: "44px",
      display: "none",
      color: INK,
      filter: "drop-shadow(0 3px 0 rgba(0,0,0,.35))",
    });
    this.hand.setAttribute("aria-hidden", "true");
    this.hand.innerHTML = HAND_ICON;
    this.setDone(0);
  }

  /** 정리한 줄의 수 — 새로 채워진 칸이 톡 튄다 */
  setDone(count: number) {
    const isMore = count > this.done;
    this.done = count;
    this.slotRow.style.display = "flex";
    this.tally.style.display = "none";
    this.slots.forEach((slot, i) => {
      slot.style.background = i < count ? INK : "transparent";
    });
    const spoken = `정리한 줄 ${this.slots.length}개 가운데 ${count}개`;
    this.slotRow.setAttribute("aria-label", spoken);
    const newest = this.slots[count - 1];
    if (!isMore || !newest || REDUCED_MOTION) return;
    newest.animate(
      [{ transform: "scale(2.4)" }, { transform: "scale(.8)" }, { transform: "none" }],
      { duration: 320, easing: "ease-out" },
    );
  }

  /** 계속 놀 때: 칸 대신 푼 줄의 수 */
  setTally(count: number) {
    this.slotRow.style.display = "none";
    this.tally.style.display = "block";
    this.tally.textContent = `${count}줄`;
  }

  /** 손짓: from 의 구슬을 눌러 to 로 끌어다 놓는다(되풀이) */
  pointDrag(from: Spot, to: Spot) {
    const start = `translate(${from.x - TIP_X}px, ${from.y - TIP_Y}px)`,
      end = `translate(${to.x - TIP_X}px, ${to.y - TIP_Y}px)`;
    this.play(
      [
        { transform: `${start} scale(1.15)`, opacity: 0, offset: 0 },
        { transform: `${start} scale(1.15)`, opacity: 1, offset: 0.12 },
        { transform: `${start} scale(.92)`, opacity: 1, offset: 0.26 },
        { transform: `${end} scale(.92)`, opacity: 1, offset: 0.7 },
        { transform: `${end} scale(1.15)`, opacity: 1, offset: 0.84 },
        { transform: `${end} scale(1.15)`, opacity: 0, offset: 1 },
      ],
      1700,
      end,
    );
  }

  /** 손짓: center 둘레를 빙빙 돈다(이어폰 감기) */
  pointSpin(center: Spot, radius: number) {
    const frames: Keyframe[] = [];
    for (let i = 0; i <= 16; i += 1) {
      const angle = (i / 16) * Math.PI * 2 - Math.PI / 2,
        x = center.x + Math.cos(angle) * radius - TIP_X,
        y = center.y + Math.sin(angle) * radius - TIP_Y;
      frames.push({ transform: `translate(${x}px, ${y}px) scale(.95)`, opacity: 1 });
    }
    const still = `translate(${center.x + radius - TIP_X}px, ${center.y - TIP_Y}px)`;
    this.play(frames, 1100, still);
  }

  /** 손짓을 거둔다 */
  hideDemo() {
    this.showing?.cancel();
    this.showing = null;
    this.hand.style.display = "none";
  }

  /** 낮고 넓은 화면에서는 위의 판과 안내 글을 왼쪽으로 비켜 준다 — 가운데 두면 사람의 머리와 판을 가린다 */
  stepAside(isLow: boolean) {
    const { pill, tip } = this.frame;
    pill.style.left = isLow ? "calc(68px + env(safe-area-inset-left))" : "50%";
    pill.style.transform = isLow ? "none" : "translateX(-50%)";
    tip.style.left = isLow ? "calc(16px + env(safe-area-inset-left))" : "50%";
    tip.style.transform = isLow ? "none" : "translateX(-50%)";
    tip.style.bottom = isLow
      ? "calc(16px + env(safe-area-inset-bottom))"
      : "calc(44px + env(safe-area-inset-bottom))";
    tip.style.fontSize = isLow ? "14px" : "17px";
    tip.style.padding = isLow ? "10px 14px" : "13px 20px";
  }

  /** 한마디를 그 자리(px)에 띄운다: "깔끔!" 같은 것 */
  pop(text: string, at: Spot) {
    const chip = add(this.frame.root, "span", {
      position: "absolute",
      left: `${at.x}px`,
      top: `${at.y}px`,
      padding: "6px 15px 7px",
      borderRadius: "999px",
      background: LIME,
      color: INK,
      fontSize: "24px",
      fontWeight: "800",
      letterSpacing: "-0.04em",
      lineHeight: "1",
      whiteSpace: "nowrap",
    });
    chip.textContent = text;
    const rise = REDUCED_MOTION ? 0 : -44;
    const show = chip.animate(
      [
        { transform: "translate(-50%, 0) scale(.4)", opacity: 0 },
        { transform: `translate(-50%, ${rise * 0.4}px) scale(1.15)`, opacity: 1, offset: 0.2 },
        { transform: `translate(-50%, ${rise * 0.7}px) scale(1)`, opacity: 1, offset: 0.75 },
        { transform: `translate(-50%, ${rise}px) scale(.9)`, opacity: 0 },
      ],
      { duration: 900, easing: "ease-out" },
    );
    show.onfinish = () => chip.remove();
    show.oncancel = () => chip.remove();
  }

  /** 끝 화면과 손짓을 거둔다(한 번 더, 계속 놀기) */
  clear() {
    this.frame.clear();
    this.hideDemo();
  }

  dispose() {
    this.hideDemo();
    this.frame.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 손 그림을 움직인다. 움직임 줄이기에서는 가리키는 자리(still)에 가만히 둔다
  private play(frames: Keyframe[], duration: number, still: string) {
    this.showing?.cancel();
    this.hand.style.display = "block";
    this.hand.style.transform = still;
    if (REDUCED_MOTION) return;
    this.showing = this.hand.animate(frames, { duration, iterations: Infinity, easing: "linear" });
  }
}
