import { add } from "@/lib/game-kit/dom";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import { ART } from "./assets";
import type { Step } from "./orders";
import type { ProductId } from "./products";

// 주문표: 손님의 한마디와 바를 것 일곱 칸. 칸마다 제품 그림 둘레에 고리가 있어 왼쪽·오른쪽이 얼마나 찼는지 보인다.
// 칸을 누르면 그 제품을 집는다

/** 칸 하나에 보일 것 */
export interface ChipState {
  step: Step;
  /** 왼쪽·오른쪽이 찬 정도(0~1) */
  sides: readonly [number, number];
  isDone: boolean;
  isPicked: boolean;
  /** 고리는 찼는데 삐져나가서 아직인가 */
  isOff: boolean;
  /** 제자리 모양을 덮은 정도(0~1). 다 바른 뒤에는 고리가 이것으로 한 바퀴 더 찬다 */
  depth: number;
}

/** 칸의 한 변(px) */
const CHIP = 44;
/** 고리의 반지름과 반 바퀴 길이 */
const RING = 20,
  HALF_TURN = Math.PI * RING;
const CENTER = CHIP / 2,
  TOP = CENTER - RING,
  BOTTOM = CENTER + RING;
const CREAM = "#FFF7EA",
  ALERT = "#A51D12";

/** 주문표 */
export class Ticket {
  private readonly root: HTMLDivElement;
  private readonly bubble: HTMLParagraphElement;
  private readonly row: HTMLDivElement;
  private readonly rush: HTMLDivElement;
  private readonly rushFill: HTMLDivElement;
  private chips: { id: ProductId; el: HTMLButtonElement; arcs: SVGPathElement[] }[] = [];

  constructor(
    parent: HTMLElement,
    private readonly onPick: (id: ProductId) => void,
  ) {
    this.root = add(parent, "div", {
      position: "absolute",
      top: "calc(10px + env(safe-area-inset-top))",
      left: "0",
      right: "0",
      zIndex: "1",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "8px",
      pointerEvents: "none",
    });
    this.bubble = add(this.root, "p", {
      margin: "0 64px",
      minHeight: "44px",
      padding: "8px 14px",
      borderRadius: "16px",
      background: "rgba(255,255,255,.94)",
      color: INK,
      fontSize: "14px",
      fontWeight: "700",
      lineHeight: "1.35",
      textAlign: "center",
      wordBreak: "keep-all",
      textWrap: "balance",
      boxShadow: "0 4px 14px rgba(0,0,0,.14)",
      display: "flex",
      alignItems: "center",
    });
    this.row = add(this.root, "div", {
      display: "flex",
      justifyContent: "center",
      gap: "4px",
      padding: "0 6px",
      pointerEvents: "auto",
    });
    this.rush = add(this.root, "div", {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      width: "min(78vw, 300px)",
      color: INK,
      fontSize: "12px",
      fontWeight: "700",
      whiteSpace: "nowrap",
      opacity: "0",
      transition: "opacity .3s",
    });
    const track = add(this.rush, "div", {
      flex: "1",
      height: "6px",
      borderRadius: "3px",
      background: "rgba(255,255,255,.7)",
      overflow: "hidden",
    });
    const bonus = add(this.rush, "span", {
      padding: "2px 8px",
      borderRadius: "999px",
      background: "rgba(255,255,255,.92)",
    });
    bonus.textContent = "남기면 +10점";
    this.rushFill = add(track, "div", {
      width: "100%",
      height: "100%",
      background: INK,
      transformOrigin: "left center",
    });
  }

  /** 주문표의 아래 끝(px, 화면 위에서부터) */
  get bottom(): number {
    return this.root.offsetTop + this.root.offsetHeight;
  }

  /** 손님의 말을 바꾼다. isNews 면 흔들어 알린다(사정이 바뀌었다) */
  say(text: string, isNews: boolean) {
    this.bubble.textContent = text;
    if (!isNews || REDUCED_MOTION) return;
    const frames = [
      { transform: "scale(1) rotate(0)" },
      { transform: "scale(1.3) rotate(-3deg)" },
      { transform: "scale(1.26) rotate(3deg)" },
      { transform: "scale(1.26) rotate(-2deg)" },
      { transform: "scale(1) rotate(0)" },
    ];
    this.bubble.style.transformOrigin = "50% 0";
    this.bubble.animate(frames, { duration: 1000, easing: "ease-out" });
  }

  /** 칸들을 지금 상태에 맞춘다 */
  show(states: readonly ChipState[]) {
    const ids = states.map((state) => state.step.product).join(),
      known = this.chips.map((chip) => chip.id).join();
    if (ids !== known) this.build(states);
    states.forEach((state, index) => {
      const chip = this.chips[index],
        [left, right] = chip.arcs;
      const dash = (share: number) => {
        const capped = Math.min(1, share),
          length = capped * HALF_TURN;
        return `${length} ${HALF_TURN + 1}`;
      };
      // 다 바른 칸은 고리가 '얼마나 꼼꼼히 덮었나'로 한 바퀴 더 찬다 — 조금 더 바를 이유가 보인다
      const leftShare = state.isDone ? state.depth : state.sides[0],
        rightShare = state.isDone ? state.depth : state.sides[1];
      const leftDash = dash(leftShare),
        rightDash = dash(rightShare);
      left.setAttribute("stroke-dasharray", leftDash);
      right.setAttribute("stroke-dasharray", rightDash);
      const calm = state.isDone ? LIME : INK,
        stroke = state.isOff ? ALERT : calm;
      left.setAttribute("stroke", stroke);
      right.setAttribute("stroke", stroke);
      chip.el.style.background = state.isDone ? INK : CREAM;
      chip.el.style.transform = state.isPicked ? "translateY(-3px) scale(1.1)" : "none";
      chip.el.style.outline = state.isPicked ? `2px solid ${INK}` : "none";
      const value = state.isDone ? "true" : "false";
      chip.el.setAttribute("aria-checked", value);
    });
  }

  /** 막판에 남은 시간의 몫(1 → 0). null 이면 감춘다 */
  setRush(left: number | null) {
    const isRunning = left !== null && left > 0;
    this.rush.style.opacity = isRunning ? "1" : "0";
    if (left !== null) this.rushFill.style.transform = `scaleX(${left})`;
  }

  /** 방금 다 바른 칸을 통 튀긴다 */
  pop(id: ProductId) {
    const chip = this.chips.find((each) => each.id === id);
    if (!chip || REDUCED_MOTION) return;
    const frames = [{ scale: "1" }, { scale: "1.35" }, { scale: "1" }];
    chip.el.animate(frames, { duration: 320, easing: "ease-out" });
  }

  /** 끝 화면 동안 감춘다 */
  setShown(isShown: boolean) {
    this.root.style.display = isShown ? "flex" : "none";
  }

  /** 눕힌 폰이면 얼굴 칸 오른쪽(left px 부터)에 놓는다. 세운 폰이면 null */
  setWide(left: number | null) {
    this.root.style.left = left === null ? "0" : `${left}px`;
    this.bubble.style.margin = left === null ? "0 64px" : "0 64px 0 12px";
  }

  /** 치운다 */
  dispose() {
    this.root.remove();
  }

  /* ─── 내부 ─────────────────────────── */

  private build(states: readonly ChipState[]) {
    this.row.replaceChildren();
    this.chips = states.map((state) => {
      const { product, tone } = state.step;
      const el = add(this.row, "button", {
        position: "relative",
        flex: "none",
        width: `${CHIP}px`,
        height: `${CHIP}px`,
        padding: "0",
        border: "0",
        borderRadius: "50%",
        background: CREAM,
        boxShadow: "0 3px 8px rgba(0,0,0,.18)",
        cursor: "pointer",
        transition: "transform .18s, background .2s",
        touchAction: "manipulation",
      });
      el.type = "button";
      el.setAttribute("role", "checkbox");
      el.setAttribute("aria-label", `바를 것 ${product}`);
      const arc = (sweep: 0 | 1) =>
        `<path d="M${CENTER} ${TOP} A${RING} ${RING} 0 0 ${sweep} ${CENTER} ${BOTTOM}" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-dasharray="0 99"/>`;
      const dot = tone
        ? `<span style="position:absolute;right:-2px;bottom:-2px;width:14px;height:14px;border-radius:50%;border:2px solid #fff;background:${tone}"></span>`
        : "";
      el.innerHTML =
        `<img src="${ART}/item/${product}.webp" width="30" height="30" alt="" draggable="false" style="position:absolute;left:7px;top:7px;pointer-events:none">` +
        `<svg viewBox="0 0 ${CHIP} ${CHIP}" width="${CHIP}" height="${CHIP}" style="position:absolute;inset:0;pointer-events:none">${arc(0)}${arc(1)}</svg>${dot}`;
      el.addEventListener("click", () => this.onPick(product));
      const arcs = [...el.querySelectorAll("path")];
      return { id: product, el, arcs };
    });
  }
}
