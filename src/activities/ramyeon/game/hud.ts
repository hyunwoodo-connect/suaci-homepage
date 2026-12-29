import { add } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { TallyHud } from "@/lib/game-kit/tally-hud";
import { INK, LIME } from "@/lib/game-kit/theme";

import { BOWLS } from "./rules";

// 게임 위에 얹는 표시: 몇 그릇째인가, 이 단계를 채운 정도. 불의 세기는 냄비의 거품이 보여 준다

const BOWL_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11h18a9 9 0 0 1-18 0Z"/><path d="M9 7c0-1.5 1.5-1.5 1.5-3M14 7c0-1.5 1.5-1.5 1.5-3"/></svg>';
/** 화면 표시 */
export class Hud extends TallyHud {
  private readonly fill: HTMLElement;

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    super(parent, "누르면 보글보글, 넘치기 전에 떼요", BOWL_ICON, isMuted, on);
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

  /** 이 단계를 채운 정도(0..1) */
  setDone(done: number) {
    this.fill.style.transform = `scaleX(${done})`;
  }
}
