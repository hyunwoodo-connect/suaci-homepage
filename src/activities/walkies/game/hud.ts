import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import { WALKIES_GOAL } from "../goal";

// 산책의 화면 표시: 공용 틀(GameFrame)에 공의 수와 차오르는 줄, 강아지의 말풍선을 더한다. 시키는 대로 보여 주기만 한다

const POP_MS = 260;

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  private readonly ball: HTMLElement;
  private readonly count: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly track: HTMLElement;
  private readonly bubble: HTMLElement;

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(parent, "밀어서 비키고, 뛰고, 숙여요", isMuted, on);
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
    pill.prepend(meter);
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
    const spoken = `${WALKIES_GOAL.name} ${balls}개`;
    this.count.setAttribute("aria-label", spoken);
    this.track.style.display = goal === null ? "none" : "block";
    if (goal !== null) this.fill.style.transform = `scaleX(${balls / goal})`;
  }

  /** 공을 주웠다(크게) 또는 떨어뜨렸다(흔든다) */
  pop(isGain: boolean) {
    if (REDUCED_MOTION) return;
    const swell = [{ transform: "scale(1.45) rotate(-25deg)" }, { transform: "none" }],
      shudder = [-5, 5, -4, 3, 0].map((x) => ({ transform: `translateX(${x}px)` }));
    const frames = isGain ? swell : shudder;
    this.ball.animate(frames, { duration: POP_MS, easing: "ease-out" });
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
