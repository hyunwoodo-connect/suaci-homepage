import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say } from "@/lib/game-words";

import { WALKIES_GOAL } from "../goal";
import { Coach } from "./coach";

// 산책의 화면 표시: 공용 틀(GameFrame)에 공의 수와 차오르는 줄, 빠르기 눈금, 손 그림 시연, 강아지의 말풍선을 더한다. 시키는 대로 보여 주기만 한다

const POP_MS = 260;
/** 빠르기 눈금의 칸 수 — 이어 주울수록 한 칸씩 찬다 */
const PACE_MARKS = 3;
const CHEVRON = `<svg viewBox="0 0 8 14" width="8" height="14" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 1.5L6.5 7l-5 5.5"/></svg>`;

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  readonly coach: Coach;
  private readonly marks: HTMLElement[] = [];
  private pace = 0;
  private readonly ball: HTMLElement;
  private readonly count: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly track: HTMLElement;
  private readonly bubble: HTMLElement;

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(
      parent,
      say({
        ko: "밀어서 비키고, 뛰고, 숙여요",
        en: "Swipe to dodge, jump and duck",
        ja: "スワイプでよける・跳ぶ・かがむ",
      }),
      isMuted,
      on,
    );
    const { pill, root } = this.frame;
    const meter = document.createElement("div");
    style(meter, { display: "flex", alignItems: "center", gap: "8px" });
    this.ball = add(meter, "span", {
      width: "24px",
      height: "24px",
      background: INK,
      borderRadius: "50%",
      display: "grid",
      overflow: "hidden",
    });
    // 테니스공: 솔기 둘
    this.ball.innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="${LIME}" stroke-width="2" aria-hidden="true"><path d="M3 4c6 3 6 13 0 16M21 4c-6 3-6 13 0 16"/></svg>`;
    this.count = add(meter, "span", {
      fontSize: "17px",
      fontWeight: "700",
      fontVariantNumeric: "tabular-nums",
      minWidth: "46px",
    });
    this.count.setAttribute("role", "status");
    const gauge = add(meter, "span", { display: "flex", marginLeft: "-4px" });
    for (let i = 0; i < PACE_MARKS; i += 1) {
      const mark = add(gauge, "span", {
        display: "grid",
        opacity: "0.16",
        transition: "opacity .2s",
      });
      mark.innerHTML = CHEVRON;
      this.marks.push(mark);
    }
    pill.prepend(meter);
    this.coach = new Coach(root);
    this.track = add(pill, "div", {
      position: "absolute",
      left: "18px",
      right: "18px",
      bottom: "5px",
      height: "3px",
      borderRadius: "3px",
      overflow: "hidden",
    });
    this.fill = add(this.track, "div", {
      height: "100%",
      width: "100%",
      background: INK,
      transformOrigin: "left",
      transform: "scaleX(0)",
      transition: "transform .2s",
    });

    this.bubble = add(root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      display: "none",
      padding: "9px 15px",
      borderRadius: "18px 18px 18px 4px",
      background: INK,
      color: LIME,
      fontSize: "18px",
      fontWeight: "700",
      whiteSpace: "nowrap",
    });
  }

  /** 주운 공. goal 이 null 이면 목표 없이 센다 */
  setBalls(balls: number, goal: number | null) {
    this.count.textContent = goal === null ? String(balls) : `${balls}/${goal}`;
    const spoken = `${say(WALKIES_GOAL.name)} ${balls}`;
    this.count.setAttribute("aria-label", spoken);
    this.track.style.display = goal === null ? "none" : "block";
    if (goal !== null) this.fill.style.transform = `scaleX(${balls / goal})`;
  }

  // 이어 주워 붙은 빠르기(0..1): 눈금이 그만큼 차고, 한 칸 오를 때 튄다
  private setPace(ratio: number) {
    const filled = ratio * PACE_MARKS,
      pace = Math.round(filled);
    if (pace === this.pace) return;
    this.marks.forEach((mark, i) => {
      mark.style.opacity = i < pace ? "1" : "0.16";
    });
    const risen = pace > this.pace ? this.marks[pace - 1] : null;
    this.pace = pace;
    if (!risen || REDUCED_MOTION) return;
    const leap = [{ transform: "translateX(-5px) scale(1.9)" }, { transform: "none" }];
    risen.animate(leap, { duration: POP_MS, easing: "ease-out" });
  }

  /** 공을 주웠다(공과 숫자가 튄다) 또는 떨어뜨렸다(흔든다). pace: 이어 주워 붙은 빠르기(0..1) */
  pop(isGain: boolean, pace: number) {
    this.setPace(pace);
    if (REDUCED_MOTION) return;
    const swell = [{ transform: "scale(1.45) rotate(-25deg)" }, { transform: "none" }],
      shudder = [-5, 5, -4, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      hop = [{ transform: "translateY(-5px) scale(1.25)" }, { transform: "none" }];
    const frames = isGain ? swell : shudder,
      digits = isGain ? hop : shudder;
    this.ball.animate(frames, { duration: POP_MS, easing: "ease-out" });
    this.count.animate(digits, { duration: POP_MS, easing: "ease-out" });
  }

  /** 강아지의 말. at 은 말풍선 꼬리의 자리(px), null 이면 거둔다 */
  say(line: string, at: { x: number; y: number } | null) {
    if (!at) {
      this.bubble.style.display = "none";
      return;
    }
    if (this.bubble.textContent !== line) this.bubble.textContent = line;
    this.bubble.style.display = "block";
    const width = this.bubble.offsetWidth + 12,
      right = this.frame.root.clientWidth - width,
      above = at.y - 48;
    const inside = Math.max(12, at.x),
      x = Math.min(right, inside),
      y = Math.max(72, above);
    this.bubble.style.transform = `translate(${x}px, ${y}px)`;
  }

  /** 끝 화면·말풍선을 거둔다(한 번 더, 계속 놀기) */
  clear() {
    this.frame.clear();
    this.say("", null);
  }

  /** 치운다 */
  dispose() {
    this.frame.dispose();
  }
}
