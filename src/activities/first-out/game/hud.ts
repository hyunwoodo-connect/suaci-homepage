import { add } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME } from "@/lib/game-kit/theme";

import { DAYS } from "./rules";

/** 조작 안내 한 줄 — 어떤 날의 어떤 순간인지부터 */
const TIP = "퇴근길 이중주차 — 막은 차를 쓱 밀어요";

/** 게임 위에 얹는 표시: 같이 쓰는 틀 + 위 판의 요일과 연 차단기 수(점) + 무대 위의 말풍선 */
export class Hud {
  readonly frame: GameFrame;
  private readonly day: HTMLElement;
  private readonly dots: HTMLElement[] = [];
  private readonly bubble: HTMLElement;
  private said = "";

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(parent, TIP, isMuted, on);
    const goal = document.createElement("span");
    Object.assign(goal.style, { display: "flex", alignItems: "center", gap: "6px" });
    this.day = add(goal, "span", { fontSize: "15px", fontWeight: "700", marginRight: "2px" });
    for (let k = 0; k < DAYS.length; k += 1) {
      const dot = add(goal, "span", {
        width: "10px",
        height: "10px",
        borderRadius: "50%",
        border: `2px solid ${INK}`,
        boxSizing: "border-box",
        transition: "background .2s",
      });
      this.dots.push(dot);
    }
    this.frame.pill.prepend(goal);
    this.bubble = add(this.frame.root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      padding: "7px 12px",
      borderRadius: "14px",
      background: INK,
      color: LIME,
      fontSize: "14px",
      fontWeight: "700",
      whiteSpace: "nowrap",
      pointerEvents: "none",
      opacity: "0",
      transition: "opacity .12s",
      willChange: "transform",
    });
  }

  /** 지금 요일과 지금까지 연 차단기의 수. dayAt 이 null 이면 요일 표시를 감춘다(목표 없이 계속 놀 때) */
  setDay(dayAt: number | null, opened: number) {
    this.day.textContent = dayAt === null ? "" : DAYS[dayAt].name;
    for (const [at, dot] of this.dots.entries()) {
      dot.style.display = dayAt === null ? "none" : "block";
      dot.style.background = at < opened ? INK : "transparent";
    }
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
      top = y - bubble.offsetHeight - 6;
    bubble.style.transform = `translate(${left.toFixed(0)}px, ${top.toFixed(0)}px)`;
  }
}
