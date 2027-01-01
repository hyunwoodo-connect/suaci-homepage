import { add, style } from "@/lib/game-kit/dom";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Tempo } from "./rules";

// 아래의 둥근 자리: 어느 쪽으로 돌릴지와 별의 자리를 보여 준다. 손가락은 어디서 돌려도 된다

const ARROWS = `<svg viewBox="0 0 160 160" width="100%" height="100%" aria-hidden="true"><circle cx="80" cy="80" r="62" fill="none" stroke="${INK}" stroke-opacity=".2" stroke-width="26"/><g fill="none" stroke="${LIME}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path d="M72 10l12 8-12 9"/><path d="M150 72l-8 12-9-12"/><path d="M88 150l-12-8 12-9"/><path d="M10 88l8-12 9 12"/></g></svg>`;
const HEAT_LONG = 2 * Math.PI * 78;
const HEAT = `<svg viewBox="0 0 160 160" width="100%" height="100%" style="overflow:visible" aria-hidden="true"><circle cx="80" cy="80" r="78" fill="none" stroke="${LIME}" stroke-width="8" stroke-linecap="round" stroke-dasharray="0 999"/></svg>`;
const STAR = `<svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true"><path d="M20 3l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" fill="${LIME}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/></svg>`;

/** 박자마다 별의 크기와 빛: 느리면 크고 푸르게, 빠르면 작고 붉게 — 박자가 이어지는 동안 내내 보인다 */
const TEMPO_LOOK: Record<Tempo, { size: number; paint: string }> = {
  free: { size: 1, paint: LIME },
  slow: { size: 1.5, paint: "#7fe0ff" },
  fast: { size: 0.85, paint: "#e8481c" },
};

/** 둥근 자리 */
export class Dial {
  readonly root: HTMLElement;
  private readonly arrows: HTMLElement;
  private readonly arm: HTMLElement;
  /** 흥이 오른 만큼 차는 고리 */
  private readonly heat: SVGCircleElement | null;
  private readonly star: HTMLElement;
  private tempo: Tempo = "free";
  private readonly mine: HTMLElement;
  private readonly dot: HTMLElement;
  private angle = 0;
  private ahead = 0;
  private shown: 1 | -1 = 1;
  /** 손가락이 닿은 자리의 고리 */
  private readonly ripple: HTMLElement;

  constructor(parent: HTMLElement, hand: HTMLElement) {
    this.ripple = add(parent, "div", {
      position: "absolute",
      width: "64px",
      height: "64px",
      margin: "-32px 0 0 -32px",
      borderRadius: "50%",
      border: `5px solid ${LIME}`,
      boxShadow: `0 0 0 3px ${INK}, inset 0 0 0 3px ${INK}`,
      boxSizing: "border-box",
      pointerEvents: "none",
      opacity: "0",
    });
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
      transition: "transform .2s",
    });
    star.innerHTML = STAR;
    this.star = star;
    // 시연하는 손은 별을 잡고 같이 돈다
    style(hand, {
      left: "calc(88.75% - 20px)",
      top: "calc(50% - 4px)",
      bottom: "auto",
      marginLeft: "0",
    });
    this.arm.append(hand);
    // 내 손: 별보다 조금 앞서면 라임, 너무 앞서면 붉다
    this.mine = add(this.root, "div", { position: "absolute", inset: "0", display: "none" });
    this.dot = add(this.mine, "div", {
      position: "absolute",
      left: "calc(88.75% - 9px)",
      top: "calc(50% - 9px)",
      width: "18px",
      height: "18px",
      borderRadius: "50%",
      border: `3px solid ${INK}`,
      boxSizing: "border-box",
    });
  }

  /** 눕힌 화면에서는 오른쪽 아래에 둔다 */
  fit(isWide: boolean) {
    style(this.root, {
      left: isWide ? "auto" : "50%",
      right: isWide ? "3%" : "auto",
      marginLeft: isWide ? "0" : "calc(min(168px, 40dvh) / -2)",
      bottom: "calc(min(104px, 13dvh) + env(safe-area-inset-bottom))",
    });
  }

  /** 별의 각(rad, 시계 방향) */
  turn(angle: number) {
    this.angle = angle;
    this.arm.style.transform = `rotate(${angle}rad)`;
    const child = this.arm.lastElementChild;
    if (child instanceof HTMLElement) child.style.transform = `rotate(${-angle}rad)`;
  }

  /** 시작 전에 닿은 손에 답한다: 닿은 자리에 고리가 뜨고, 따라 돌 자리가 불쑥 커진다 */
  touch(x: number, y: number) {
    style(this.ripple, { left: `${x}px`, top: `${y}px` });
    const from = REDUCED_MOTION ? 1 : 0.5;
    this.ripple.animate(
      [
        { opacity: 1, transform: `scale(${from})` },
        { opacity: 0, transform: "scale(1)" },
      ],
      { duration: 520, easing: "ease-out" },
    );
    const grown = [{ scale: "1" }, { scale: "1.16" }, { scale: "1" }];
    this.root.animate(grown, { duration: 420, easing: "ease-out" });
  }

  /** 돌릴 쪽. isWarned: 곧 바뀐다 — 바뀔 쪽의 화살표가 깜빡인다 */
  point(way: 1 | -1, isWarned: boolean, time: number) {
    const next = isWarned ? (way === 1 ? -1 : 1) : way;
    if (next !== this.shown) {
      this.shown = next;
      this.arrows.style.transform = next === 1 ? "none" : "scaleX(-1)";
    }
    const phase = time * 9,
      isOff = isWarned && !REDUCED_MOTION && Math.sin(phase) < 0;
    this.arrows.style.opacity = isOff ? "0.25" : "1";
  }

  /** 지금 박자 */
  beat(tempo: Tempo) {
    if (tempo === this.tempo) return;
    this.tempo = tempo;
    const { size, paint } = TEMPO_LOOK[tempo];
    this.star.style.transform = `scale(${size})`;
    this.star.querySelector("path")?.setAttribute("fill", paint);
    const ring = this.arrows.querySelector("circle");
    const [ink, clear] = tempo === "free" ? [INK, ".2"] : [paint, ".75"];
    ring?.setAttribute("stroke", ink);
    // 밝은 하늘색 고리 위에서는 라임 화살표가 묻힌다
    const tip = tempo === "slow" ? INK : LIME;
    this.arrows.querySelector("g")?.setAttribute("stroke", tip);
    ring?.setAttribute("stroke-opacity", clear);
    // 색을 못 가려도 빠른 박자를 안다
    const dash = tempo === "fast" ? "9 7" : "none";
    ring?.setAttribute("stroke-dasharray", dash);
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

  /** 손이 후프보다 앞선 빠르기(바퀴/초)를 별에서 떨어진 자리로 보여 준다 */
  lead(ahead: number, way: 1 | -1, isShown: boolean) {
    this.mine.style.display = isShown ? "block" : "none";
    const near = Math.min(2, ahead),
      wanted = Math.max(-1.1, near) * 0.62;
    this.ahead += (wanted - this.ahead) * 0.2;
    const at = this.angle + this.ahead * way,
      isFar = ahead > 1.35;
    this.mine.style.transform = `rotate(${at}rad)`;
    this.dot.style.background = isFar ? "#ff5d5d" : ahead > 0 ? LIME : "#ffffff";
  }

  show(isShown: boolean) {
    this.root.style.display = isShown ? "block" : "none";
  }
}
