import { add } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { TallyHud } from "@/lib/game-kit/tally-hud";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import { TRIPS } from "./rules";

// 게임 위에 얹는 표시: 몇 번째 탑인가, 손이 미는 정도, 한마디, 첫 탑의 손 시연

const STACK_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="4.5" rx="1.5"/><rect x="4" y="9.8" width="16" height="4.5" rx="1.5"/><rect x="4" y="15.6" width="16" height="4.5" rx="1.5"/></svg>';
/** 손 시연의 손가락 그림 */
const FINGER_ICON =
  '<svg viewBox="0 0 48 60" width="44" height="55" aria-hidden="true"><path d="M17 31V9a5 5 0 0 1 10 0v15l11 3a6 6 0 0 1 4 6l-2 13a9 9 0 0 1-9 8H22a9 9 0 0 1-7-4L6 38a4 4 0 0 1 6-5z" fill="#fff" stroke="#0e0e0e" stroke-width="3" stroke-linejoin="round"/></svg>';
/** 손이 미는 정도를 보이는 줄의 반폭(px) */
const TRACK = 70;
/** 손 시연에서 손가락이 가는 거리(px) */
const DEMO_REACH = 58;

/** 화면 표시 */
export class Hud extends TallyHud {
  private readonly track: HTMLElement;
  private readonly knob: HTMLElement;
  private readonly word: HTMLElement;
  private readonly demo: HTMLElement;
  private readonly finger: HTMLElement;
  private readonly hint: HTMLElement;
  private demoSide = 0;
  private demoMove: Animation | null = null;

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
    // 한마디: 폭이 좁아도 화면 밖으로 나가지 않고, 눕힌 화면에서는 왼쪽 위에 떠 얼굴을 덮지 않는다
    this.word = add(this.frame.root, "div", {
      position: "absolute",
      top: "calc(env(safe-area-inset-top) + 76px)",
      maxWidth: "calc(100% - 48px)",
      padding: "8px 16px",
      borderRadius: "20px",
      background: INK,
      color: LIME,
      fontSize: "16px",
      fontWeight: "700",
      textAlign: "center",
      wordBreak: "keep-all",
      opacity: "0",
      transition: "opacity .18s",
      pointerEvents: "none",
    });
    this.demo = add(this.frame.root, "div", {
      position: "absolute",
      left: "50%",
      bottom: "calc(env(safe-area-inset-bottom) + 132px)",
      width: "220px",
      marginLeft: "-110px",
      display: "none",
      flexDirection: "column",
      alignItems: "center",
      gap: "6px",
      pointerEvents: "none",
    });
    this.hint = add(this.demo, "div", {
      padding: "6px 14px",
      borderRadius: "999px",
      background: INK,
      color: LIME,
      fontSize: "15px",
      fontWeight: "700",
      whiteSpace: "nowrap",
    });
    this.finger = add(this.demo, "div", { height: "55px" });
    this.finger.innerHTML = FINGER_ICON;
    this.setTrip(0);
  }

  /** 한마디를 잠깐 띄운다 */
  shout(text: string, ms = 1100) {
    const { word } = this;
    const isWide = window.innerWidth > window.innerHeight;
    word.textContent = text;
    word.style.left = isWide ? "calc(env(safe-area-inset-left) + 20px)" : "50%";
    word.style.transform = isWide ? "none" : "translateX(-50%)";
    word.style.opacity = "1";
    this.frame.after(ms, () => {
      if (word.textContent === text) word.style.opacity = "0";
    });
  }

  /** 손 시연: 탑이 기운 반대쪽(side — -1 왼쪽, 1 오른쪽)으로 손가락이 미는 그림을 되풀이한다. 0 이면 감춘다 */
  showDemo(side: number) {
    if (side === this.demoSide) return;
    this.demoSide = side;
    this.demoMove?.cancel();
    this.demoMove = null;
    this.demo.style.display = side === 0 ? "none" : "flex";
    if (side === 0) return;
    // 눕힌 화면에서는 아바타 옆(왼쪽)에 둔다
    const isWide = window.innerWidth > window.innerHeight;
    this.demo.style.left = isWide ? "24%" : "50%";
    this.demo.style.bottom = isWide ? "96px" : "calc(env(safe-area-inset-bottom) + 132px)";
    this.hint.textContent = side < 0 ? "← 기우는 반대로 밀기" : "기우는 반대로 밀기 →";
    const reach = side * DEMO_REACH,
      pushed = `translateX(${reach}px)`;
    this.finger.style.transform = REDUCED_MOTION ? pushed : "none";
    if (REDUCED_MOTION) return;
    const steps = [
      { transform: "translateX(0)", offset: 0 },
      { transform: pushed, offset: 0.45 },
      { transform: pushed, offset: 0.75 },
      { transform: "translateX(0)", offset: 1 },
    ];
    this.demoMove = this.finger.animate(steps, { duration: 1500, iterations: Infinity });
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
    // 눕힌 화면에서는 줄이 아바타의 발을 덮지 않게 맨 아래로 내린다
    const isWide = window.innerWidth > window.innerHeight;
    this.track.style.bottom = isWide ? "26px" : "calc(env(safe-area-inset-bottom) + 96px)";
    const offset = push * TRACK,
      lift = (0.6 - drive) * 70;
    this.knob.style.transform = `translate(${offset}px, ${lift}px)`;
  }
}
