import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say } from "@/lib/game-words";
import { UNTANGLE_GOAL } from "../goal";

// 꼬인 하루의 화면 표시: 공용 틀(GameFrame)에 푼 줄의 칸, 처음에 보여 주는 손짓(끌기·돌리기), 떠오르는 한마디를 더한다

// 검지를 편 손
const HAND_ICON =
  '<svg viewBox="0 0 24 24" width="44" height="44" fill="LIME" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" aria-hidden="true"><path d="M9 11V4.6a1.6 1.6 0 013.2 0V10l5.1 1c1.1.2 1.9 1.2 1.9 2.3V16c0 3-2.4 5.4-5.4 5.4h-1.9c-1.6 0-3.1-.8-4.1-2.1L4.9 15a1.5 1.5 0 012.3-1.9L9 14.8z"/></svg>'.replace(
    "LIME",
    LIME,
  );
/** 손 그림에서 손가락 끝이 있는 자리(px) — 이 점이 가리키는 곳에 온다 */
const TIP_X = 19,
  TIP_Y = 6;

/** 손짓 한 번의 길이(ms)와 그 안의 때(0..1): 누른다 · 끌기 시작 · 다 끌었다 · 뗐다 */
const DRAG_MS = 1700,
  DRAG_PRESS = 0.12,
  DRAG_FROM = 0.26,
  DRAG_TO = 0.7,
  DRAG_LIFT = 0.84;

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
  private line: HTMLElement | null = null;
  private isLow = false;
  private done = 0;

  /** count: 정리할 줄의 수 */
  constructor(parent: HTMLElement, count: number, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(
      parent,
      say({
        ko: "구슬을 끌어서 줄을 풀어요",
        en: "Drag the beads to untangle",
        ja: "玉をドラッグしてほどく",
      }),
      isMuted,
      on,
    );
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

  /** 푼 줄의 수 — 새로 채워진 칸이 톡 튄다 */
  setDone(count: number) {
    const isMore = count > this.done;
    this.done = count;
    this.slotRow.style.display = "flex";
    this.tally.style.display = "none";
    this.slots.forEach((slot, i) => {
      slot.style.background = i < count ? INK : "transparent";
    });
    const spoken = `${say(UNTANGLE_GOAL.name)} ${count}/${this.slots.length}`;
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
    this.tally.textContent = `×${count}`;
  }

  /** 손짓: from 의 구슬을 눌러 to 로 끌어다 놓는다(되풀이) */
  pointDrag(from: Spot, to: Spot) {
    const start = `translate(${from.x - TIP_X}px, ${from.y - TIP_Y}px)`,
      end = `translate(${to.x - TIP_X}px, ${to.y - TIP_Y}px)`;
    this.play(
      [
        { transform: `${start} scale(1.15)`, opacity: 0, offset: 0 },
        { transform: `${start} scale(1.15)`, opacity: 1, offset: DRAG_PRESS },
        { transform: `${start} scale(.92)`, opacity: 1, offset: DRAG_FROM },
        { transform: `${end} scale(.92)`, opacity: 1, offset: DRAG_TO },
        { transform: `${end} scale(1.15)`, opacity: 1, offset: DRAG_LIFT },
        { transform: `${end} scale(1.15)`, opacity: 0, offset: 1 },
      ],
      DRAG_MS,
      end,
    );
  }

  /** 끄는 손짓이 구슬을 얼마나 끌고 갔나(0..1) — 구슬이 손을 따라가게 한다. 손짓이 없거나 가만히 있으면 0 */
  get dragged(): number {
    const time = this.showing?.currentTime;
    if (typeof time !== "number") return 0;
    const turn = (time % DRAG_MS) / DRAG_MS,
      span = DRAG_TO - DRAG_FROM,
      along = (turn - DRAG_FROM) / span;
    if (along < 0) return 0;
    return along > 1 ? 1 : along;
  }

  /** 끝의 한 줄을 크게 띄운다(끝 화면이 뜰 때까지 남는다). 세로 화면은 아래 가운데, 낮은 화면은 판을 가리지 않게 왼쪽 */
  say(text: string) {
    this.hush();
    const { isLow } = this,
      shift = isLow ? "translateX(0)" : "translateX(-50%)";
    const line = add(this.frame.root, "p", {
      position: "absolute",
      left: isLow ? "calc(16px + env(safe-area-inset-left))" : "50%",
      bottom: isLow
        ? "calc(16px + env(safe-area-inset-bottom))"
        : "calc(5% + env(safe-area-inset-bottom))",
      margin: "0",
      padding: "12px 20px 14px",
      // 가운데에 둔 글은 그냥 두면 남은 반쪽 너비에서 줄이 바뀐다
      width: "max-content",
      maxWidth: isLow ? "32%" : "min(90%, 460px)",
      boxSizing: "border-box",
      borderRadius: "22px",
      background: LIME,
      color: INK,
      fontSize: isLow ? "26px" : "clamp(24px, 7.6vw, 34px)",
      fontWeight: "800",
      letterSpacing: "-0.04em",
      lineHeight: "1.18",
      textAlign: "center",
      wordBreak: "keep-all",
      // 쉼표에서 줄을 바꾼다: 앞줄이 깔아 두고 뒷줄("또 꼬였다")이 친다
      whiteSpace: "pre-line",
      transform: shift,
    });
    line.textContent = text.replace(", ", ",\n");
    this.line = line;
    if (REDUCED_MOTION) return;
    line.animate(
      [
        { transform: `${shift} scale(.5)`, opacity: 0 },
        { transform: `${shift} scale(1.08)`, opacity: 1, offset: 0.6 },
        { transform: `${shift} scale(1)`, opacity: 1 },
      ],
      { duration: 320, easing: "ease-out" },
    );
  }

  /** 끝의 한 줄을 거둔다 */
  hush() {
    this.line?.remove();
    this.line = null;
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
    this.isLow = isLow;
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

  /** 한마디를 그 자리(px)에 띄운다: "깔끔!" 같은 것. ms 는 떠 있는 시간 */
  pop(text: string, at: Spot, ms = 900) {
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
      { duration: ms, easing: "ease-out" },
    );
    show.onfinish = () => chip.remove();
    show.oncancel = () => chip.remove();
  }

  /** 끝 화면과 손짓을 거둔다(한 번 더, 계속 놀기) */
  clear() {
    this.frame.clear();
    this.hideDemo();
    this.hush();
  }

  dispose() {
    this.hideDemo();
    this.hush();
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
