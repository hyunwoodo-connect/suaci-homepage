import { add } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import { DAYS } from "./rules";

/** 손 그림이 보여 줄 손짓: 아래에서 위로 쓸기 · 톡 누르기 */
export type Demo = "swipe" | "tap" | null;

/** 게임 위에 얹는 표시: 같이 쓰는 틀 + 위 판의 요일 다섯 칸 + 무대 위의 말풍선 + 손 그림 시연 + 끝 장면의 한 줄 */
export class Hud {
  readonly frame: GameFrame;
  private readonly chips: HTMLElement[] = [];
  private readonly bubble: HTMLElement;
  private readonly hand: HTMLElement;
  private readonly banner: HTMLElement;
  private handMove: Animation | null = null;
  private said = "";
  private demo: Demo = null;

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(parent, DAYS[0].says, isMuted, on);
    const week = document.createElement("span");
    Object.assign(week.style, { display: "flex", alignItems: "center", gap: "4px" });
    for (const day of DAYS) {
      const chip = add(week, "span", {
        width: "24px",
        height: "24px",
        borderRadius: "50%",
        border: `2px solid ${INK}`,
        boxSizing: "border-box",
        display: "grid",
        placeItems: "center",
        fontSize: "13px",
        fontWeight: "800",
        lineHeight: "1",
        transition: "background .2s, transform .2s",
      });
      chip.textContent = day.mark;
      this.chips.push(chip);
    }
    this.frame.pill.prepend(week);
    this.bubble = add(this.frame.root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      padding: "7px 12px",
      borderRadius: "14px",
      background: INK,
      color: LIME,
      fontSize: "15px",
      fontWeight: "800",
      whiteSpace: "nowrap",
      pointerEvents: "none",
      opacity: "0",
      transition: "opacity .12s",
      willChange: "transform",
    });
    // 손 그림: 손가락 끝의 동그라미(두 색)
    this.hand = add(this.frame.root, "div", {
      position: "absolute",
      left: "50%",
      bottom: "24%",
      width: "54px",
      height: "54px",
      marginLeft: "-27px",
      borderRadius: "50%",
      background: LIME,
      border: `5px solid ${INK}`,
      boxSizing: "border-box",
      pointerEvents: "none",
      opacity: "0",
    });
    this.banner = add(this.frame.root, "div", {
      position: "absolute",
      left: "0",
      right: "0",
      top: "88px",
      display: "none",
      flexDirection: "column",
      alignItems: "center",
      gap: "6px",
      textAlign: "center",
      color: INK,
      pointerEvents: "none",
    });
  }

  /** 지금 요일(지난 날은 채우고 오늘은 키운다). null 이면 감춘다(목표 없이 계속 놀 때) */
  setDay(dayAt: number | null, isCleared = false) {
    for (const [at, chip] of this.chips.entries()) {
      const isPast = dayAt !== null && (at < dayAt || isCleared),
        isToday = at === dayAt && !isCleared;
      chip.style.display = dayAt === null ? "none" : "grid";
      chip.style.background = isPast ? INK : "transparent";
      chip.style.color = isPast ? LIME : INK;
      chip.style.transform = isToday ? "scale(1.22)" : "scale(1)";
      chip.style.opacity = isPast || isToday ? "1" : "0.45";
    }
  }

  /** 아래 안내 한 줄. 비우면 감춘다 */
  tell(text: string) {
    if (text) this.frame.tip.textContent = text;
    this.frame.showTip(text !== "");
  }

  /** 손 그림 시연을 켜고 끈다 */
  show(demo: Demo) {
    if (demo === this.demo) return;
    this.demo = demo;
    this.handMove?.cancel();
    this.handMove = null;
    this.hand.style.opacity = demo && REDUCED_MOTION ? "0.9" : "0";
    if (!demo || REDUCED_MOTION) return;
    const frames =
      demo === "swipe"
        ? [
            { transform: "translateY(0) scale(1.15)", opacity: 0 },
            { transform: "translateY(0) scale(0.92)", opacity: 0.95, offset: 0.15 },
            { transform: "translateY(-150px) scale(0.92)", opacity: 0.95, offset: 0.55 },
            { transform: "translateY(-165px) scale(1.15)", opacity: 0, offset: 0.7 },
            { transform: "translateY(0) scale(1.15)", opacity: 0 },
          ]
        : [
            { transform: "scale(1.25)", opacity: 0 },
            { transform: "scale(0.85)", opacity: 0.95, offset: 0.25 },
            { transform: "scale(1.25)", opacity: 0, offset: 0.5 },
            { transform: "scale(1.25)", opacity: 0 },
          ];
    this.handMove = this.hand.animate(frames, { duration: 1300, iterations: Infinity });
  }

  /** 무대 위의 그 자리(px) 위에 말풍선을 띄운다. text 가 비면 거둔다 */
  say(text: string, x: number, y: number) {
    const { bubble } = this;
    if (text !== this.said) {
      this.said = text;
      bubble.style.opacity = text ? "1" : "0";
      if (text) bubble.textContent = text;
    }
    if (!text) return;
    // 화면 밖으로 나가지 않게 옆을 붙든다
    const half = bubble.offsetWidth / 2,
      most = this.frame.root.clientWidth - half - 8,
      capped = Math.min(most, x),
      least = half + 8,
      centre = Math.max(least, capped),
      left = centre - half,
      lifted = y - bubble.offsetHeight - 6,
      top = Math.max(76, lifted);
    bubble.style.transform = `translate(${left.toFixed(0)}px, ${top.toFixed(0)}px)`;
  }

  /** 끝 장면 위의 글: 그 판의 한 줄, 큰 기록, 견준 줄. 비우면 거둔다 */
  showEnding(note: string, title = "", extra = "") {
    this.banner.replaceChildren();
    this.banner.style.display = note ? "flex" : "none";
    if (!note) return;
    // 눕힌 폰에서는 글을 오른쪽에 둔다(아바타는 왼쪽에 선다)
    const { clientWidth, clientHeight } = this.frame.root,
      isWide = clientWidth > clientHeight * 1.2;
    this.banner.style.left = isWide ? "48%" : "0";
    this.banner.style.top = isWide ? "96px" : "88px";
    const lines: [string, string, string][] = [
      [note, "19px", "700"],
      [title, "min(17vw, 30vh, 84px)", "800"],
      [extra, "17px", "600"],
    ];
    for (const [text, fontSize, fontWeight] of lines) {
      if (!text) continue;
      const line = add(this.banner, "div", {
        fontSize,
        fontWeight,
        lineHeight: "1.05",
        letterSpacing: "-0.04em",
        padding: "4px 14px",
        borderRadius: "16px",
        background: LIME,
        fontVariantNumeric: "tabular-nums",
      });
      line.textContent = text;
    }
    if (REDUCED_MOTION) return;
    this.banner.animate(
      [
        { transform: "translateY(-16px) scale(0.9)", opacity: 0 },
        { transform: "translateY(0) scale(1)", opacity: 1 },
      ],
      { duration: 320, easing: "cubic-bezier(.2,1.4,.4,1)" },
    );
  }
}
