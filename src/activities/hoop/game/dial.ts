import { add, style } from "@/lib/game-kit/dom";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

// 아래의 둥근 자리: 어느 쪽으로 돌릴지와 별의 자리를 보여 준다. 손가락은 어디서 돌려도 된다

const ARROWS = `<svg viewBox="0 0 160 160" width="100%" height="100%" aria-hidden="true"><circle cx="80" cy="80" r="62" fill="none" stroke="${INK}" stroke-opacity=".2" stroke-width="26"/><g fill="none" stroke="${LIME}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path d="M72 10l12 8-12 9"/><path d="M150 72l-8 12-9-12"/><path d="M88 150l-12-8 12-9"/><path d="M10 88l8-12 9 12"/></g></svg>`;
const HEAT_LONG = 2 * Math.PI * 78;
const HEAT = `<svg viewBox="0 0 160 160" width="100%" height="100%" style="overflow:visible" aria-hidden="true"><circle cx="80" cy="80" r="78" fill="none" stroke="${LIME}" stroke-width="8" stroke-linecap="round" stroke-dasharray="0 999"/></svg>`;
const STAR = `<svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true"><path d="M20 3l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" fill="${LIME}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/></svg>`;

/** 둥근 자리 */
export class Dial {
  readonly root: HTMLElement;
  private readonly arrows: HTMLElement;
  private readonly arm: HTMLElement;
  /** 흥이 오른 만큼 차는 고리 */
  private readonly heat: SVGCircleElement | null;
  private shown: 1 | -1 = 1;

  constructor(parent: HTMLElement, hand: HTMLElement) {
    this.root = add(parent, "div", {
      position: "absolute",
      width: "min(168px, 40dvh)",
      height: "min(168px, 40dvh)",
    });
    this.arrows = add(this.root, "div", { position: "absolute", inset: "0" });
    this.arrows.innerHTML = ARROWS;
    const heat = add(this.root, "div", {
      position: "absolute",
      inset: "0",
      transform: "rotate(-90deg)",
    });
    heat.innerHTML = HEAT;
    this.heat = heat.querySelector("circle");
    this.arm = add(this.root, "div", { position: "absolute", inset: "0" });
    const star = add(this.arm, "div", {
      position: "absolute",
      left: "calc(88.75% - 20px)",
      top: "calc(50% - 20px)",
      width: "40px",
      height: "40px",
    });
    star.innerHTML = STAR;
    // 시연하는 손은 별을 잡고 같이 돈다
    style(hand, {
      left: "calc(88.75% - 20px)",
      top: "calc(50% - 4px)",
      bottom: "auto",
      marginLeft: "0",
    });
    this.arm.append(hand);
  }

  /** 눕힌 화면에서는 오른쪽 아래에 둔다 */
  fit(isWide: boolean) {
    style(this.root, {
      left: isWide ? "auto" : "50%",
      right: isWide ? "8%" : "auto",
      marginLeft: isWide ? "0" : "calc(min(168px, 40dvh) / -2)",
      bottom: "calc(min(104px, 13dvh) + env(safe-area-inset-bottom))",
    });
  }

  /** 별의 각(rad, 시계 방향) */
  turn(angle: number) {
    this.arm.style.transform = `rotate(${angle}rad)`;
    const child = this.arm.lastElementChild;
    if (child instanceof HTMLElement) child.style.transform = `rotate(${-angle}rad)`;
  }

  /** 돌릴 쪽. isWarned: 곧 바뀐다 — 화살표가 깜빡인다 */
  point(way: 1 | -1, isWarned: boolean, time: number) {
    if (way !== this.shown) {
      this.shown = way;
      this.arrows.style.transform = way === 1 ? "none" : "scaleX(-1)";
    }
    const phase = time * 9,
      isOff = isWarned && !REDUCED_MOTION && Math.sin(phase) < 0;
    this.arrows.style.opacity = isOff ? "0.25" : "1";
  }

  /** 흥(0~1)만큼 테두리가 찬다. isSlipping: 헛돌면 떨린다 */
  warm(groove: number, isSlipping: boolean, time: number) {
    const long = groove * HEAT_LONG;
    this.heat?.setAttribute("stroke-dasharray", `${long} 999`);
    if (this.heat) this.heat.style.opacity = groove > 0.02 ? "1" : "0";
    const phase = time * 60,
      shake = isSlipping && !REDUCED_MOTION ? Math.sin(phase) * 5 : 0;
    this.root.style.transform = `translateX(${shake}px)`;
  }

  show(isShown: boolean) {
    this.root.style.display = isShown ? "block" : "none";
  }
}
