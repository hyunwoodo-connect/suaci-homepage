import { add } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { TallyHud } from "@/lib/game-kit/tally-hud";
import { INK, LIME } from "@/lib/game-kit/theme";

import { TRIPS } from "./rules";

// 게임 위에 얹는 표시: 몇 번째 탑인가, 손이 미는 정도

const STACK_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="4.5" rx="1.5"/><rect x="4" y="9.8" width="16" height="4.5" rx="1.5"/><rect x="4" y="15.6" width="16" height="4.5" rx="1.5"/></svg>';
/** 손이 미는 정도를 보이는 줄의 반폭(px) */
const TRACK = 70;

/** 화면 표시 */
export class Hud extends TallyHud {
  private readonly track: HTMLElement;
  private readonly knob: HTMLElement;

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    super(parent, "기우는 반대로, 위로 밀면 빨리", STACK_ICON, isMuted, on);
    this.track = add(this.frame.root, "div", {
      position: "absolute",
      left: "50%",
      bottom: "calc(env(safe-area-inset-bottom) + 96px)",
      width: `${TRACK * 2}px`,
      height: "6px",
      marginLeft: `-${TRACK}px`,
      borderRadius: "3px",
      background: INK,
      opacity: "0",
      transition: "opacity .15s",
    });
    this.knob = add(this.track, "div", {
      position: "absolute",
      left: "50%",
      top: "50%",
      width: "34px",
      height: "34px",
      margin: "-17px 0 0 -17px",
      borderRadius: "50%",
      background: LIME,
      border: `3px solid ${INK}`,
      boxSizing: "border-box",
    });
    this.setTrip(0);
  }

  /** 몇 번째 탑을 나르는 중인가(0부터). null 이면 수를 감춘다(목표 없이 놀 때) */
  setTrip(trip: number | null) {
    if (trip === null) return this.setTally(null);
    const next = trip + 1,
      nth = Math.min(TRIPS, next);
    this.setTally(`${nth}/${TRIPS}`);
  }

  /** 손이 미는 정도(-1..1)와 걷는 빠르기(0..1 — 손잡이가 위로 갈수록 빠르다). null 이면 손을 뗐다 */
  setPush(push: number | null, drive = 0.6) {
    this.track.style.opacity = push === null ? "0" : "0.9";
    if (push === null) return;
    const offset = push * TRACK,
      lift = (0.6 - drive) * 70;
    this.knob.style.transform = `translate(${offset}px, ${lift}px)`;
  }
}
