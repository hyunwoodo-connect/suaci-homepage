import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

// 한 스쿱 더의 화면 표시: 공용 틀(GameFrame)에 쌓은 수와, 얹힌 순간 튀어나오는 짧은 말, 처음 몇 스쿱의 그림 안내
// (떨어질 자리의 점선·고리와 톡 누르는 손가락), 끝 화면의 기록을 더한다

/** 튀어나온 말이 떠 있는 시간(ms) */
const SHOUT_MS = 620;
/** 스쿱 그림(선) */
const SCOOP_ICON =
  '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M5 11.2a7 7 0 0114 0c1.6.2 2 1.9.8 2.7-1 .7-1.9-.1-2.7.4-.9.6-1.6 1-2.6.4-.9-.6-1.5-.5-2.5 0-1 .6-1.8.5-2.6-.1-.8-.5-1.6.1-2.6 0-2.2-.2-3.3-2.9-1.8-3.4z"/><path d="M8 16.4h8L12 23z" opacity=".85"/></svg>';

/** 톡 누르는 손가락 */
const FINGER_ICON = `<svg viewBox="0 0 48 58" width="50" height="60" aria-hidden="true"><path d="M18 27V8a5 5 0 0110 0v14l10.4 2.6c3.3.8 5.6 3.8 5.6 7.2V41c0 8-6.3 14.5-14 14.5h-4.5c-4.600 0-8.800-2.500-11-6.600L6.200 33.600a4.300 4.300 0 017.300-4.500L18 34.500z" fill="${LIME}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/></svg>`;
/** 끝 화면의 기록이 0 에서 올라가는 시간(ms) */
const COUNT_UP_MS = 500;

/** 화면의 한 점(px) */
export interface Spot {
  x: number;
  y: number;
}

/** 그림 안내의 이번 프레임 */
export interface Guide {
  /** 스쿠퍼에 들린 스쿱과 떨어질 자리 */
  from: Spot;
  to: Spot;
  /** 스쿱의 반지름(px) */
  radius: number;
  /** 스쿱이 들려 있나 · 지금 놓으면 얹히나 */
  isHeld: boolean;
  isNow: boolean;
}

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  private readonly count: HTMLElement;
  private readonly goalText: HTMLElement;
  private readonly shoutBox: HTMLElement;
  private shoutUntil = 0;
  private readonly aim: HTMLElement;
  private readonly ring: HTMLElement;
  private readonly finger: HTMLElement;
  private readonly ripple: HTMLElement;
  private isGuideShown = false;
  private countUp = 0;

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
    this.aim = add(this.frame.root, "div", {
      position: "absolute",
      display: "none",
      width: "0",
      borderLeft: `3px dashed ${INK}`,
      opacity: "0.8",
    });
    this.ring = add(this.frame.root, "div", {
      position: "absolute",
      display: "none",
      boxSizing: "border-box",
      border: `3px solid ${INK}`,
      borderRadius: "50%",
      transition: "background-color .08s",
    });
    this.finger = add(this.frame.root, "div", {
      position: "absolute",
      // 아바타를 가리지 않게 오른쪽 아래에
      left: "74%",
      bottom: "calc(120px + env(safe-area-inset-bottom))",
      display: "none",
      width: "50px",
      height: "60px",
      marginLeft: "-14px",
      transformOrigin: "30% 0",
      transition: REDUCED_MOTION ? "none" : "transform .09s ease-out",
    });
    this.ripple = add(this.finger, "div", {
      position: "absolute",
      left: "-1px",
      top: "-20px",
      width: "42px",
      height: "42px",
      boxSizing: "border-box",
      border: `3px solid ${INK}`,
      borderRadius: "50%",
      background: LIME,
      transition: REDUCED_MOTION ? "none" : "transform .12s ease-out, opacity .12s",
    });
    const hand = add(this.finger, "div", { position: "absolute", inset: "0" });
    hand.innerHTML = FINGER_ICON;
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

  /** 아직 스쿱이 없는데 눌렀다: 수가 고개를 젓는다 */
  nudge() {
    if (REDUCED_MOTION) return;
    const shake = ["0", "-3px", "3px", "0"].map((x) => ({ transform: `translateX(${x})` }));
    this.count.animate(shake, { duration: 140 });
  }

  /** 그림 안내: 스쿠퍼 아래의 점선과 떨어질 자리의 고리, 놓을 때에 맞춰 톡 누르는 손가락. null 이면 거둔다 */
  guide(guide: Guide | null) {
    const isShown = guide !== null;
    if (isShown !== this.isGuideShown) {
      this.isGuideShown = isShown;
      this.ring.style.display = isShown ? "block" : "none";
      this.finger.style.display = isShown ? "block" : "none";
    }
    if (!guide) {
      this.aim.style.display = "none";
      return;
    }
    const { from, to, radius, isHeld, isNow } = guide;
    const wide = radius * 1.9,
      tall = wide * 0.3;
    style(this.ring, {
      left: `${to.x - wide / 2}px`,
      top: `${to.y - tall / 2}px`,
      width: `${wide}px`,
      height: `${tall}px`,
      backgroundColor: isNow ? LIME : "transparent",
    });
    const top = from.y + radius * 1.15,
      length = to.y - tall / 2 - top;
    style(this.aim, {
      display: isHeld && length > 0 ? "block" : "none",
      left: `${from.x - 1.5}px`,
      top: `${top}px`,
      height: `${length}px`,
    });
    this.finger.style.transform = isNow ? "translateY(-12px) scale(.9)" : "none";
    style(this.ripple, {
      opacity: isNow ? "1" : "0",
      transform: isNow ? "scale(1.25)" : "scale(.5)",
    });
  }

  /** 끝 화면: note 한 줄, 가장 크게 걸린 시간(0 에서 올라간다), 그 아래 내 최고와 견준 한 줄 */
  showEnding(note: string, seconds: number, line: string) {
    const final = `${seconds.toFixed(1)}초`;
    this.frame.showEnding(note, final, 22);
    // 끝 화면의 판은 공용 틀의 것 — 안내 줄 바로 다음에 놓인다
    const card = this.frame.tip.nextElementSibling,
      title = card?.lastElementChild;
    if (!(card instanceof HTMLElement) || !(title instanceof HTMLElement)) return;
    const record = add(card, "div", { marginTop: "14px", fontSize: "20px", fontWeight: "700" });
    record.textContent = line;
    if (REDUCED_MOTION) return;
    title.style.fontVariantNumeric = "tabular-nums";
    const began = performance.now();
    const climb = (now: number) => {
      const share = (now - began) / COUNT_UP_MS,
        t = Math.min(1, share),
        eased = 1 - (1 - t) ** 3,
        shown = seconds * eased;
      title.textContent = t < 1 ? `${shown.toFixed(1)}초` : final;
      if (t < 1 && title.isConnected) this.countUp = requestAnimationFrame(climb);
    };
    this.countUp = requestAnimationFrame(climb);
    record.animate(
      [
        { opacity: 0, transform: "translateY(10px)" },
        { opacity: 0, transform: "translateY(10px)", offset: 0.6 },
        { opacity: 1, transform: "none" },
      ],
      { duration: COUNT_UP_MS + 200, easing: "ease-out" },
    );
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
    cancelAnimationFrame(this.countUp);
    this.frame.clear();
    this.hush();
  }

  dispose() {
    cancelAnimationFrame(this.countUp);
    this.frame.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private hush() {
    this.shoutUntil = 0;
    this.shoutBox.style.display = "none";
  }
}
