import { add, style } from "@/lib/game-kit/dom";
import { swing } from "@/lib/game-kit/maths";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Slot, Way } from "./rules";
import { isUpright } from "./stroke";

// 화면 위의 표시 셋: 머리 위의 "×3"(지금 세는 수), 처진 후프를 쓸 쪽의 화살표, 고양이의 "+1"

/** 화면의 자리(px) */
interface Px {
  x: number;
  y: number;
}

/** 처진 후프 하나에 띄울 것 */
export interface Arrow extends Px {
  slot: Slot;
  way: Way;
  isUrgent: boolean;
}

/** 화살표의 길이·두께(px) */
const LONG = 74,
  THIN = 30;
const CHEVRONS = `<svg viewBox="0 0 74 30" width="74" height="30" aria-hidden="true" style="display:block"><g fill="none" stroke="currentColor" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 8l8 7-8 7"/><path d="M33 8l8 7-8 7"/><path d="M51 8l8 7-8 7"/></g></svg>`;

/** 게임만의 표시 */
export class Marks {
  private readonly times: HTMLElement;
  private readonly more: HTMLElement;
  private readonly arrows = new Map<Slot, HTMLElement>();
  private shown = -1;

  constructor(private readonly root: HTMLElement) {
    this.times = this.pill({ padding: "2px 14px", fontSize: "26px", background: LIME, color: INK });
    this.more = this.pill({
      padding: "5px 14px",
      fontSize: "24px",
      background: LIME,
      color: INK,
      border: `3px solid ${INK}`,
    });
    this.more.textContent = "+1";
  }

  /** 지금 세는 수를 머리 위에. null 이면 감춘다 */
  count(many: number | null, at: Px) {
    this.times.style.display = many === null ? "none" : "block";
    if (many === null) {
      this.shown = -1;
      return;
    }
    place(this.times, at);
    if (many === this.shown) return;
    const size = many > this.shown ? 1.6 : 0.7;
    this.shown = many;
    this.times.textContent = `×${many}`;
    style(this.times, {
      background: many === 0 ? INK : LIME,
      color: many === 0 ? LIME : INK,
    });
    if (!REDUCED_MOTION) pulse(this.times, size);
  }

  /** 고양이가 후프를 줄 때. null 이면 감춘다 */
  offer(at: Px | null, time: number) {
    this.more.style.display = at ? "block" : "none";
    if (!at) return;
    const wave = swing(time, 5.2),
      bounce = REDUCED_MOTION ? 0 : Math.abs(wave) * 9,
      y = at.y - bounce;
    place(this.more, { x: at.x, y });
  }

  /** 처진 후프마다 쓸 쪽을 가리킨다 */
  point(arrows: readonly Arrow[], time: number) {
    for (const [slot, el] of this.arrows)
      if (!arrows.some((each) => each.slot === slot)) el.style.display = "none";
    for (const { slot, way, x, y, isUrgent } of arrows) {
      const el = this.arrowOf(slot),
        turn = isUpright(slot) ? way * 90 : way === 1 ? 0 : 180,
        slide = REDUCED_MOTION ? 0 : ((time * 2.4) % 1) * 14 - 7,
        isLit = isUrgent && swing(time, 22) > 0;
      el.style.display = "block";
      const background = isLit ? LIME : INK,
        color = isLit ? INK : LIME;
      style(el, { background, color });
      el.style.transform = `translate(${x - LONG / 2}px, ${y - THIN / 2}px) rotate(${turn}deg) translateX(${slide}px)`;
    }
  }

  /** 모두 거둔다 */
  clear() {
    this.count(null, { x: 0, y: 0 });
    this.offer(null, 0);
    this.point([], 0);
  }

  /* ─── 내부 ─────────────────────────── */

  private arrowOf(slot: Slot): HTMLElement {
    const made = this.arrows.get(slot);
    if (made) return made;
    const el = this.pill({});
    el.innerHTML = CHEVRONS;
    this.arrows.set(slot, el);
    return el;
  }

  private pill(css: Partial<CSSStyleDeclaration>): HTMLElement {
    return add(this.root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      borderRadius: "999px",
      fontWeight: "800",
      fontVariantNumeric: "tabular-nums",
      whiteSpace: "nowrap",
      pointerEvents: "none",
      display: "none",
      ...css,
    });
  }
}

/* ─── 내부 ─────────────────────────── */

// 가운데를 그 자리에 놓는다. 크기는 scale 로만 바꿔 자리와 겹치지 않게 한다
function place(el: HTMLElement, { x, y }: Px) {
  el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
}

function pulse(el: HTMLElement, size: number) {
  el.animate([{ scale: `${size}` }, { scale: "1" }], { duration: 260, easing: "ease-out" });
}
