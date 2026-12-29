import { add } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { TallyHud } from "@/lib/game-kit/tally-hud";
import { INK, LIME } from "@/lib/game-kit/theme";

import { BOWLS } from "./rules";

// 게임 위에 얹는 표시: 몇 그릇째인가, 불의 세기와 지금 알맞은 띠, 이 단계를 채운 정도

const BOWL_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11h18a9 9 0 0 1-18 0Z"/><path d="M9 7c0-1.5 1.5-1.5 1.5-3M14 7c0-1.5 1.5-1.5 1.5-3"/></svg>';
/** 불 세기 막대의 높이(px) */
const TALL = 210;

/** 화면 표시 */
export class Hud extends TallyHud {
  private readonly band: HTMLElement;
  private readonly mark: HTMLElement;
  private readonly fill: HTMLElement;

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    super(parent, "누르면 센 불, 떼면 약한 불", BOWL_ICON, isMuted, on);
    const bar = add(this.frame.root, "div", {
      position: "absolute",
      right: "calc(env(safe-area-inset-right) + 18px)",
      top: "50%",
      width: "22px",
      height: `${TALL}px`,
      marginTop: `-${TALL / 2}px`,
      borderRadius: "11px",
      background: INK,
      boxSizing: "border-box",
      border: `3px solid ${INK}`,
      overflow: "visible",
    });
    this.band = add(bar, "div", {
      position: "absolute",
      left: "0",
      right: "0",
      borderRadius: "8px",
      background: LIME,
      transition: "top .25s, height .25s",
    });
    this.mark = add(bar, "div", {
      position: "absolute",
      left: "-9px",
      width: "34px",
      height: "10px",
      marginTop: "-5px",
      borderRadius: "5px",
      background: "#fff",
      border: `3px solid ${INK}`,
      boxSizing: "border-box",
    });
    const track = add(this.frame.root, "div", {
      position: "absolute",
      left: "50%",
      bottom: "calc(env(safe-area-inset-bottom) + 150px)",
      width: "168px",
      height: "12px",
      marginLeft: "-84px",
      borderRadius: "6px",
      background: INK,
      overflow: "hidden",
    });
    this.fill = add(track, "div", {
      width: "100%",
      height: "100%",
      background: LIME,
      transformOrigin: "left center",
      transform: "scaleX(0)",
    });
    this.setBowl(0);
  }

  /** 몇 그릇째를 끓이는 중인가(0부터). null 이면 수를 감춘다 */
  setBowl(bowl: number | null) {
    if (bowl === null) return this.setTally(null);
    const next = bowl + 1,
      nth = Math.min(BOWLS, next);
    this.setTally(`${nth}/${BOWLS}`);
  }

  /** 불의 세기(heat)와 알맞은 띠(low..high), 이 단계를 채운 정도(done) — 모두 0..1 */
  setHeat(heat: number, low: number, high: number, done: number) {
    const top = Math.min(1, high),
      capped = Math.min(1, heat),
      level = Math.max(0, capped),
      bandTop = (1 - top) * TALL,
      bandTall = (top - low) * TALL,
      markTop = (1 - level) * TALL;
    this.band.style.top = `${bandTop}px`;
    this.band.style.height = `${bandTall}px`;
    this.mark.style.top = `${markTop}px`;
    this.fill.style.transform = `scaleX(${done})`;
  }
}
