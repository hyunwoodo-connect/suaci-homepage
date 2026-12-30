import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say } from "@/lib/game-words";

import { FLOORS } from "../goal";

// 화면에 얹는 것: 층수, 판정 한마디, 첫 손짓을 보여 주는 손

const HAND_ICON = `<svg viewBox="0 0 64 72" width="54" height="60" aria-hidden="true"><path d="M25 38V14a5.5 5.5 0 0111 0v15l12 2.6a7 7 0 015.5 8L51 56a9 9 0 01-9 7H32a10 10 0 01-7.6-3.6L13 45a4.4 4.4 0 016.6-5.8z" fill="${LIME}" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/></svg>`;
const POPS = 3;

/** 이 게임의 화면 */
export class Hud {
  readonly frame: GameFrame;
  private readonly floor: HTMLElement;
  private readonly guide: HTMLElement;
  private readonly pops: HTMLElement[] = [];
  private popAt = 0;
  private shown = "";

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    const tip = say({
      ko: "좌우로 끌어서 밟고 올라가요",
      en: "Drag left and right to climb",
      ja: "左右にドラッグしてのぼる",
    });
    this.frame = new GameFrame(parent, tip, isMuted, on);
    const { root, pill } = this.frame;
    this.floor = document.createElement("span");
    style(this.floor, { fontSize: "17px", fontWeight: "800", fontVariantNumeric: "tabular-nums" });
    this.floor.setAttribute("role", "status");
    pill.prepend(this.floor);
    const isWide = parent.clientWidth > parent.clientHeight;
    this.guide = add(root, "div", {
      position: "absolute",
      // 눕힌 화면에서는 몸을 가리지 않게 옆에서 보여 준다
      left: isWide ? "22%" : "50%",
      bottom: "calc(min(118px, 24dvh) + env(safe-area-inset-bottom))",
      width: "54px",
      height: "60px",
      marginLeft: "-27px",
      display: "none",
    });
    this.guide.innerHTML = HAND_ICON;
    if (!REDUCED_MOTION)
      this.guide.animate(
        [
          { transform: "translateX(0)" },
          { transform: "translateX(-74px)" },
          { transform: "translateX(74px)" },
          { transform: "translateX(0)" },
        ],
        { duration: 2200, iterations: Infinity, easing: "ease-in-out" },
      );
    for (let i = 0; i < POPS; i += 1) {
      const pop = add(root, "div", {
        position: "absolute",
        left: "0",
        top: "0",
        padding: "4px 12px",
        borderRadius: "999px",
        background: INK,
        color: LIME,
        fontSize: "17px",
        fontWeight: "800",
        whiteSpace: "nowrap",
        opacity: "0",
      });
      this.pops.push(pop);
    }
  }

  /** 지금 층. null 이면 감춘다(목표 없이 놀 때) */
  setFloor(floor: number | null) {
    const text = floor === null ? "" : `${floor}/${FLOORS}F`;
    if (text === this.shown) return;
    this.shown = text;
    this.floor.textContent = text;
    this.floor.style.display = text ? "" : "none";
  }

  /** 손 시연과 하는 법 */
  showGuide(isShown: boolean) {
    this.guide.style.display = isShown ? "block" : "none";
    this.frame.showTip(isShown);
  }

  /** 그 자리(px)에서 판정이 튀어 오른다. isLoud: 크게(놓침·바람) */
  pop(text: string, at: { x: number; y: number }, isLoud = false) {
    const pop = this.pops[this.popAt];
    this.popAt = (this.popAt + 1) % POPS;
    pop.textContent = text;
    style(pop, {
      fontSize: isLoud ? "24px" : "17px",
      background: isLoud ? LIME : INK,
      color: isLoud ? INK : LIME,
    });
    const half = pop.offsetWidth / 2,
      room = this.frame.root.clientWidth - half - 10,
      capped = Math.min(room, at.x),
      edge = half + 10,
      x = Math.max(edge, capped) - half,
      y = Math.max(74, at.y),
      base = `translate(${x}px, ${y}px)`,
      // 보통 판정은 솟는 몸을 따라 오른다(낮은 화면에서는 얼굴에 겹치지 않게 덜)
      rise = isLoud ? 24 : this.frame.root.clientHeight * 0.13,
      lifted = y - rise,
      highY = Math.max(74, lifted),
      high = `translate(${x}px, ${highY}px)`;
    pop.animate(
      REDUCED_MOTION
        ? [
            { transform: base, opacity: 1 },
            { transform: base, opacity: 0 },
          ]
        : [
            { transform: `${base} scale(.5)`, opacity: 0 },
            { transform: `${base} scale(1.2)`, opacity: 1, offset: 0.12 },
            { transform: `${high} scale(1)`, opacity: 1, offset: 0.7 },
            { transform: `${high} scale(.9)`, opacity: 0 },
          ],
      { duration: isLoud ? 1000 : 700, easing: "ease-out" },
    );
  }
}
