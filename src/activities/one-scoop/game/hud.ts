import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

// 한 스쿱 더의 화면 표시: 공용 틀(GameFrame)에 쌓은 수와, 얹힌 순간 튀어나오는 짧은 말을 더한다

/** 튀어나온 말이 떠 있는 시간(ms) */
const SHOUT_MS = 620;
/** 스쿱 그림(선) */
const SCOOP_ICON =
  '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M5 11.2a7 7 0 0114 0c1.6.2 2 1.9.8 2.7-1 .7-1.9-.1-2.7.4-.9.6-1.6 1-2.6.4-.9-.6-1.5-.5-2.5 0-1 .6-1.8.5-2.6-.1-.8-.5-1.6.1-2.6 0-2.2-.2-3.3-2.9-1.8-3.4z"/><path d="M8 16.4h8L12 23z" opacity=".85"/></svg>';

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  private readonly count: HTMLElement;
  private readonly goalText: HTMLElement;
  private readonly shoutBox: HTMLElement;
  private shoutUntil = 0;

  constructor(parent: HTMLElement, goal: number, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(parent, "가운데 왔을 때 톡", isMuted, on);
    const row = document.createElement("div");
    style(row, { display: "flex", alignItems: "center", gap: "5px", fontWeight: "700" });
    row.setAttribute("role", "status");
    const icon = add(row, "span", { display: "grid" });
    icon.innerHTML = SCOOP_ICON;
    this.count = add(row, "span", {
      minWidth: "21px",
      textAlign: "right",
      fontSize: "20px",
      fontVariantNumeric: "tabular-nums",
      letterSpacing: "-0.03em",
    });
    this.goalText = add(row, "span", { fontSize: "13px", fontWeight: "600" });
    this.goalText.textContent = `/ ${goal}`;
    this.frame.pill.prepend(row);
    this.shoutBox = add(this.frame.root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      display: "none",
      padding: "8px 15px",
      borderRadius: "18px 18px 18px 4px",
      background: INK,
      color: LIME,
      fontSize: "20px",
      fontWeight: "800",
      letterSpacing: "-0.03em",
      whiteSpace: "nowrap",
      transformOrigin: "0 100%",
    });
  }

  /** 쌓은 수. isBump: 늘었다 — 톡 튄다 */
  setCount(count: number, isBump: boolean) {
    this.count.textContent = String(count);
    if (!isBump || REDUCED_MOTION) return;
    this.count.animate([{ transform: "scale(1.55)" }, { transform: "scale(1)" }], {
      duration: 260,
      easing: "cubic-bezier(.2,1.6,.4,1)",
    });
  }

  /** 목표의 수를 보이고 감춘다(계속 놀 때는 없다) */
  setGoalShown(isShown: boolean) {
    this.goalText.style.display = isShown ? "inline" : "none";
  }

  /** 짧은 말을 띄운다. 자리는 update 가 프레임마다 정한다 */
  shout(text: string, ms = SHOUT_MS) {
    const { shoutBox } = this;
    shoutBox.textContent = text;
    shoutBox.style.display = "block";
    this.shoutUntil = performance.now() + ms;
    if (REDUCED_MOTION) return;
    shoutBox.animate(
      [
        { transform: "scale(.4) rotate(-10deg)" },
        { transform: "scale(1.12) rotate(3deg)", offset: 0.6 },
        { transform: "scale(1) rotate(0)" },
      ],
      { duration: 220, easing: "ease-out" },
    );
  }

  /** 떠 있는 말을 그 자리(px)에 붙이고, 시간이 지났으면 거둔다 */
  update(at: { x: number; y: number }) {
    if (this.shoutUntil === 0) return;
    if (performance.now() > this.shoutUntil) this.hush();
    const { shoutBox } = this;
    const { clientWidth, clientHeight } = this.frame.root;
    const right = clientWidth - shoutBox.offsetWidth - 12,
      low = clientHeight - 60;
    const inX = Math.min(right, at.x),
      inY = Math.min(low, at.y);
    const x = Math.max(12, inX),
      y = Math.max(72, inY);
    style(shoutBox, { left: `${x}px`, top: `${y}px` });
  }

  /** 끝 화면과 말을 거둔다(한 번 더, 계속 놀기) */
  clear() {
    this.frame.clear();
    this.hush();
  }

  dispose() {
    this.frame.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private hush() {
    this.shoutUntil = 0;
    this.shoutBox.style.display = "none";
  }
}
