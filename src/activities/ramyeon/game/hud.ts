import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { TallyHud } from "@/lib/game-kit/tally-hud";
import { INK, LIME } from "@/lib/game-kit/theme";

import { BOWLS } from "./rules";

// 게임 위에 얹는 표시: 몇 그릇째인가, 이 단계를 채운 정도. 불의 세기는 냄비의 거품이 보여 준다

const BOWL_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11h18a9 9 0 0 1-18 0Z"/><path d="M9 7c0-1.5 1.5-1.5 1.5-3M14 7c0-1.5 1.5-1.5 1.5-3"/></svg>';
/** 누르는 손 그림 */
const HAND_ICON = `<svg viewBox="0 0 64 72" width="54" height="60" aria-hidden="true"><path d="M25 38V14a5.5 5.5 0 0111 0v15l12 2.6a7 7 0 015.5 8L51 56a9 9 0 01-9 7H32a10 10 0 01-7.6-3.6L13 45a4.4 4.4 0 016.6-5.8z" fill="${LIME}" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/></svg>`;
/** 이보다 낮은 화면(눕힌 전화)은 아래 표시를 구석으로 옮긴다(px) */
const LOW_SCREEN = 480;

/** 화면 표시 */
export class Hud extends TallyHud {
  private readonly fill: HTMLElement;
  private readonly guide: HTMLElement;
  private readonly hand: HTMLElement;
  private readonly ring: HTMLElement;
  private readonly word: HTMLElement;
  private isPressed: boolean | null = null;

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    super(parent, "누르면 보글보글, 넘치기 전에 떼요", BOWL_ICON, isMuted, on);
    const isLow = window.innerHeight < LOW_SCREEN;
    const track = add(this.frame.root, "div", {
      position: "absolute",
      left: isLow ? "auto" : "50%",
      right: isLow ? "calc(env(safe-area-inset-right) + 24px)" : "auto",
      bottom: isLow ? "16px" : "calc(env(safe-area-inset-bottom) + 150px)",
      width: "168px",
      height: "12px",
      marginLeft: isLow ? "0" : "-84px",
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
    // 손 그림은 냄비 옆(화면 오른쪽)에 둔다 — 냄비와 불을 가리지 않는다
    this.guide = add(this.frame.root, "div", {
      position: "absolute",
      right: isLow ? "calc(env(safe-area-inset-right) + 150px)" : "10px",
      top: isLow ? "38%" : "53%",
      display: "none",
      flexDirection: "column",
      alignItems: "center",
      gap: "6px",
      pointerEvents: "none",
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
    this.word = add(this.guide, "div", {
      padding: "5px 12px",
      borderRadius: "999px",
      background: INK,
      color: LIME,
      fontSize: "15px",
      fontWeight: "800",
      whiteSpace: "nowrap",
    });
    this.setBowl(0);
  }

  /** 시작 전의 손 그림을 보이고 감춘다 */
  showGuide(isShown: boolean) {
    this.guide.style.display = isShown ? "flex" : "none";
  }

  /** 손 그림이 누르고 있나 — 아바타가 불을 올리는 시연과 같은 박자로 부른다 */
  pressGuide(isPressed: boolean) {
    if (isPressed === this.isPressed) return;
    this.isPressed = isPressed;
    this.hand.style.transform = isPressed ? "translateY(-5px) scale(.94)" : "translateY(3px)";
    style(this.ring, {
      transform: isPressed ? "scale(1)" : "scale(1.5)",
      opacity: isPressed ? "1" : "0",
    });
    this.word.textContent = isPressed ? "꾹 = 센 불" : "떼면 약한 불";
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
