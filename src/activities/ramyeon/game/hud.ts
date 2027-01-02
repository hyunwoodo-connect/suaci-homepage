import { add, isPcScreen, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { TallyHud } from "@/lib/game-kit/tally-hud";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say } from "@/lib/game-words";

import { BOWLS } from "./rules";

// 게임 위에 얹는 표시: 몇 그릇째인가, 이 단계를 채운 정도. 불의 세기는 냄비의 거품이 보여 준다

const BOWL_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11h18a9 9 0 0 1-18 0Z"/><path d="M9 7c0-1.5 1.5-1.5 1.5-3M14 7c0-1.5 1.5-1.5 1.5-3"/></svg>';
/** 누르는 손 그림 */
const HAND_ICON = `<svg viewBox="0 0 64 72" width="54" height="60" aria-hidden="true"><path d="M25 38V14a5.5 5.5 0 0111 0v15l12 2.6a7 7 0 015.5 8L51 56a9 9 0 01-9 7H32a10 10 0 01-7.6-3.6L13 45a4.4 4.4 0 016.6-5.8z" fill="${LIME}" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/></svg>`;
/** 진행 막대 앞의 그릇 그림: 이 막대가 차면 재료 하나가 익는다 */
const GOAL_ICON = `<svg viewBox="0 0 24 24" width="18" height="18" fill="${LIME}" stroke="${LIME}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11h18a9 9 0 0 1-18 0Z"/><path d="M9 7c0-1.5 1.5-1.5 1.5-3M14 7c0-1.5 1.5-1.5 1.5-3" fill="none"/></svg>`;
/** 이보다 낮은 화면(눕힌 전화)은 아래 표시를 구석으로 옮긴다(px) */
const LOW_SCREEN = 480;
/** 세운 화면의 자리: 한마디(시계 판 바로 아래) · 진행 막대(맨 아래) · 손 그림(조작 안내 바로 위) */
const LINE_TOP = "calc(env(safe-area-inset-top) + 62px)",
  GOAL_FOOT = "calc(env(safe-area-inset-bottom) + 10px)",
  GUIDE_FOOT = "calc(env(safe-area-inset-bottom) + 93px)";
/** 이보다 낮은 세운 화면은 손 그림을 줄인다(px) */
const SHORT_SCREEN = 700;

/** 화면 표시 */
export class Hud extends TallyHud {
  private readonly fill: HTMLElement;
  private readonly goal: HTMLElement;
  private isFull = false;
  private readonly guide: HTMLElement;
  private readonly track: HTMLElement;
  /** 그때그때의 한마디(말풍선) */
  private readonly line: HTMLElement | null;
  private readonly isLow: boolean;
  private readonly hand: HTMLElement;
  private readonly ring: HTMLElement;
  private readonly word: HTMLElement;
  private isPressed: boolean | null = null;

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    super(
      parent,
      say({
        ko: "꾹 누르면 센 불, 떼면 약한 불",
        en: "Hold for high heat, let go for low",
        ja: "長押しで強火、離すと弱火",
      }),
      BOWL_ICON,
      isMuted,
      on,
    );
    const isLow = window.innerHeight < LOW_SCREEN;
    this.isLow = isLow;
    // 한마디(말풍선)는 지금 틀의 맨 끝(막) 바로 앞에 놓인 요소다 — 다른 것을 덧붙이기 전에 찾아 둔다
    const bubble = this.frame.root.lastElementChild?.previousElementSibling;
    this.line = bubble instanceof HTMLElement ? bubble : null;
    if (isLow) this.layLow(bubble);
    // 세운 화면: 한마디를 시계 판 바로 아래로 올려 붙인다 — 큰 머리 장식을 덮지 않는다
    else if (bubble instanceof HTMLElement) bubble.style.top = LINE_TOP;
    // 진행 막대: 그릇 그림 + 막대. 세운 화면에서는 맨 아래 띠에 둔다 — 밥상에 놓인 완성 그릇을 덮지 않는다.
    // 눕힌 화면에서는 오른쪽 아래 구석에 둔다
    this.goal = add(this.frame.root, "div", {
      position: "absolute",
      left: isLow ? "auto" : "50%",
      right: isLow ? "calc(env(safe-area-inset-right) + 24px)" : "auto",
      bottom: isLow ? "14px" : GOAL_FOOT,
      marginLeft: isLow ? "0" : "-106px",
      display: "flex",
      alignItems: "center",
      gap: "6px",
      transition: REDUCED_MOTION ? "none" : "transform .18s",
    });
    const badge = add(this.goal, "div", {
      width: "30px",
      height: "30px",
      borderRadius: "50%",
      background: INK,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      flex: "none",
    });
    badge.innerHTML = GOAL_ICON;
    this.track = add(this.goal, "div", {
      width: "176px",
      height: "14px",
      borderRadius: "7px",
      background: INK,
      overflow: "hidden",
      boxSizing: "border-box",
      border: `2px solid ${INK}`,
    });
    this.fill = add(this.track, "div", {
      width: "100%",
      height: "100%",
      background: LIME,
      transformOrigin: "left center",
      transform: "scaleX(0)",
    });
    // 손 그림은 화면 아래 빈 곳 가운데(조작 안내 바로 위)에 둔다 — 진행 막대와 떨어져 있고 냄비·불·다이얼·아바타를 가리지 않는다.
    // 낮은 세운 화면에서는 조금 줄여 다이얼에 닿지 않게 한다
    const isShort = window.innerHeight < SHORT_SCREEN;
    this.guide = add(this.frame.root, "div", {
      position: "absolute",
      left: isLow ? "auto" : "50%",
      marginLeft: isLow ? "0" : "-27px",
      right: isLow ? "calc(env(safe-area-inset-right) + 306px)" : "auto",
      bottom: isLow ? "22px" : GUIDE_FOOT,
      display: "none",
      pointerEvents: "none",
      transform: isShort && !isLow ? "scale(.8)" : "none",
      transformOrigin: "center bottom",
    });
    const press = add(this.guide, "div", { position: "relative", width: "54px", height: "60px" });
    this.ring = add(press, "div", {
      position: "absolute",
      left: "4px",
      top: "-14px",
      width: "46px",
      height: "46px",
      borderRadius: "50%",
      border: `4px solid ${INK}`,
      boxSizing: "border-box",
      transition: "transform .2s, opacity .2s",
    });
    this.hand = add(press, "div", {
      position: "absolute",
      inset: "0",
      transition: "transform .16s",
    });
    this.hand.innerHTML = HAND_ICON;
    // 손 옆의 한 글자: 누르면 "꾹", 떼면 "뗌" — 불과 냄비의 띠가 같은 박자로 커졌다 작아진다
    this.word = add(press, "div", {
      position: "absolute",
      left: "60px",
      top: "12px",
      padding: "5px 11px",
      borderRadius: "999px",
      background: INK,
      color: LIME,
      fontSize: "16px",
      fontWeight: "700",
      whiteSpace: "nowrap",
      display: isLow ? "none" : "block",
    });
    this.setBowl(0);
  }

  /**
   * 화면 크기에 맞춘다. PC 에서는 진행 막대를 크게 해 커진 시계 판 아래로 올리고 한마디를 그 밑에 둔다 —
   * 아래 가운데는 커진 조작 안내의 자리이고, 밥상에 놓인 그릇도 가리지 않는다
   */
  fit() {
    if (this.isLow) return;
    const isPc = isPcScreen(this.frame.root);
    style(this.goal, {
      top: isPc ? "84px" : "auto",
      bottom: isPc ? "auto" : GOAL_FOOT,
      marginLeft: isPc ? "-158px" : "-106px",
    });
    this.track.style.width = isPc ? "280px" : "176px";
    this.track.style.height = isPc ? "20px" : "14px";
    this.track.style.borderRadius = isPc ? "10px" : "7px";
    // 손 그림은 커진 안내의 오른쪽에 나란히 — 위로 올리면 불 다이얼을 덮는다
    style(this.guide, {
      marginLeft: isPc ? "244px" : "-27px",
      bottom: isPc ? "34px" : GUIDE_FOOT,
    });
    if (!this.line) return;
    style(this.line, {
      top: isPc ? "124px" : LINE_TOP,
      padding: isPc ? "10px 22px" : "8px 16px",
      fontSize: isPc ? "24px" : "16px",
    });
  }

  /** 시작 전의 손 그림을 보이고 감춘다 */
  showGuide(isShown: boolean) {
    this.guide.style.display = isShown ? "flex" : "none";
  }

  /** 익은 정도 막대를 보이고 감춘다(저녁상에서는 감춘다 — 빈 막대가 상 아래에 남지 않게) */
  showGoal(isShown: boolean) {
    this.goal.style.visibility = isShown ? "visible" : "hidden";
  }

  /** 손 그림이 누르고 있나 — 아바타가 불을 올리는 시연과 같은 박자로 부른다 */
  pressGuide(isPressed: boolean) {
    if (isPressed === this.isPressed) return;
    this.isPressed = isPressed;
    this.hand.style.transform = isPressed ? "translateY(-5px) scale(.94)" : "translateY(3px)";
    this.word.textContent = isPressed
      ? say({ ko: "꾹", en: "Hold", ja: "長押し" })
      : say({ ko: "떼요", en: "Let go", ja: "離す" });
    style(this.ring, {
      transform: isPressed ? "scale(1)" : "scale(1.5)",
      opacity: isPressed ? "1" : "0",
    });
  }

  /** 몇 그릇째를 끓이는 중인가(0부터). null 이면 수를 감춘다 */
  setBowl(bowl: number | null) {
    if (bowl === null) return this.setTally(null);
    const next = bowl + 1,
      nth = Math.min(BOWLS, next);
    this.setTally(`${nth}/${BOWLS}`);
  }

  /** 이 단계를 채운 정도(0..1). 다 차면 막대가 통 튄다 */
  setDone(done: number) {
    this.fill.style.transform = `scaleX(${done})`;
    const isFull = done >= 0.995;
    if (isFull === this.isFull) return;
    this.isFull = isFull;
    this.goal.style.transform = isFull ? "scale(1.12)" : "none";
  }

  /* ─── 내부 ─────────────────────────── */

  // 눕힌 화면: 한마디는 얼굴을 덮지 않는 오른쪽 빈 곳에, 조작 안내는 화구·다이얼을 덮지 않는 오른쪽 아래(막대 위)에 둔다
  private layLow(bubble: Element | null | undefined) {
    style(this.frame.tip, {
      left: "auto",
      right: "calc(env(safe-area-inset-right) + 24px)",
      bottom: "56px",
      transform: "none",
      padding: "10px 16px",
      fontSize: "15px",
    });
    if (!(bubble instanceof HTMLElement)) return;
    style(bubble, { left: "72%", top: "calc(env(safe-area-inset-top) + 74px)" });
  }
}
