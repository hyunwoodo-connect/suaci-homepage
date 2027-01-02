import { add, style, isPcScreen } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say } from "@/lib/game-words";

import { TEMPO_LEVELS } from "./round";

// 월급 사수의 화면 표시: 공용 틀(GameFrame)에 모은 동전 수, 머리 위로 튀어 오르는 짧은 말, 보너스·자석의 띠,
// 그리고 시작 전에 좌우로 미는 손 그림을 더한다

/** 튀어 오른 말이 떠 있는 시간(ms) */
const SAY_MS = 900;
/** 동시에 떠 있는 말의 수 */
const SAY_ROOM = 4;
/** 꺼진 빠르기 눈금의 진하기 */
const TICK_OFF = "0.2";
/** 동전 그림 */
const COIN_ICON =
  '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M12 6.2l1.7 3.6 3.9.5-2.9 2.7.8 3.9-3.5-2-3.5 2 .8-3.9-2.9-2.7 3.9-.5z" fill="#caf15e"/></svg>';
/** 좌우로 미는 손 그림 */
const HAND_ICON =
  '<svg viewBox="0 0 64 64" width="58" height="58" aria-hidden="true"><path d="M27 34V14a5 5 0 0110 0v14l11 2.4a7 7 0 015.4 8L51 52a8 8 0 01-8 6H32a9 9 0 01-7-3.4L14 41a4.2 4.2 0 016.4-5.4z" fill="#caf15e" stroke="#08341e" stroke-width="3.4" stroke-linejoin="round"/></svg>';
const ARROWS_ICON =
  '<svg viewBox="0 0 120 24" width="132" height="26" fill="none" stroke="#caf15e" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 12h92M24 3l-10 9 10 9M96 3l10 9-10 9"/></svg>';

/** 말의 빛깔: 좋은 일(라임 바탕)·나쁜 일(짙은 바탕) */
export type Tone = "good" | "bad";

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  private readonly count: HTMLElement;
  private readonly goalText: HTMLElement;
  private readonly gauge: HTMLElement;
  private readonly ticks: HTMLElement[] = [];
  private tempo = 0;
  private readonly says: HTMLElement[] = [];
  private nextSay = 0;
  private readonly banner: HTMLElement;
  private readonly bannerText: HTMLElement;
  private readonly bannerBar: HTMLElement;
  private bannerRun: Animation | null = null;
  private readonly guide: HTMLElement;
  private shown = 0;

  constructor(parent: HTMLElement, goal: number, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(
      parent,
      say({
        ko: "끌어서 받고, 고지서는 피해요",
        en: "Drag to catch, dodge the bills",
        ja: "ドラッグで集めて、請求書はよける",
      }),
      isMuted,
      on,
    );
    const { root } = this.frame;
    const row = document.createElement("div");
    style(row, { display: "flex", alignItems: "center", gap: "5px", fontWeight: "700" });
    row.setAttribute("role", "status");
    const icon = add(row, "span", { display: "grid" });
    icon.innerHTML = COIN_ICON;
    this.count = add(row, "span", {
      minWidth: "32px",
      textAlign: "right",
      fontSize: "20px",
      fontVariantNumeric: "tabular-nums",
      letterSpacing: "-0.03em",
    });
    this.goalText = add(row, "span", { fontSize: "13px", fontWeight: "600" });
    this.goalText.textContent = `/ ${goal}`;
    // 빠르기 눈금: 이어 받을수록 한 칸씩 차고(동전이 촘촘히 온다), 끊기면 한꺼번에 꺼진다
    style(row, { position: "relative", paddingBottom: "5px", marginBottom: "-2px" });
    this.gauge = add(row, "span", {
      position: "absolute",
      left: "27px",
      right: "0",
      bottom: "0",
      display: "flex",
      gap: "2px",
    });
    for (let i = 0; i < TEMPO_LEVELS; i += 1) {
      const tick = add(this.gauge, "i", {
        flex: "1",
        height: "4px",
        borderRadius: "2px",
        background: INK,
        opacity: TICK_OFF,
      });
      this.ticks.push(tick);
    }
    this.frame.pill.prepend(row);
    for (let i = 0; i < SAY_ROOM; i += 1) {
      const box = this.addSay(root);
      this.says.push(box);
    }
    this.banner = add(root, "div", {
      position: "absolute",
      left: "50%",
      top: "calc(66px + env(safe-area-inset-top))",
      transform: "translateX(-50%)",
      display: "none",
      overflow: "hidden",
      padding: "7px 16px 10px",
      borderRadius: "14px",
      background: INK,
      color: LIME,
      fontSize: "17px",
      fontWeight: "800",
      letterSpacing: "-0.03em",
      whiteSpace: "nowrap",
    });
    this.bannerText = add(this.banner, "span", {});
    this.bannerBar = add(this.banner, "i", {
      position: "absolute",
      left: "0",
      bottom: "0",
      width: "100%",
      height: "4px",
      background: LIME,
      transformOrigin: "0 50%",
    });
    this.guide = this.addGuide(root);
  }

  /** 모은 수. isBump: 늘었다 — 톡 튄다. isLoss: 줄었다 — 덜컥 흔들린다 */
  setCount(count: number, change: "up" | "down" | "none" = "none") {
    this.shown = count;
    this.count.textContent = String(count);
    if (change === "none" || REDUCED_MOTION) return;
    const frames =
      change === "up"
        ? [{ transform: "scale(1.5)" }, { transform: "scale(1)" }]
        : [
            { transform: "translateX(-5px) rotate(-8deg)" },
            { transform: "translateX(5px) rotate(6deg)" },
            { transform: "translateX(0)" },
          ];
    this.count.animate(frames, { duration: 240, easing: "cubic-bezier(.2,1.6,.4,1)" });
  }

  /** 빠르기 단계(0..TEMPO_LEVELS): 오르면 새 칸이 톡 튀고, 0 으로 떨어지면 눈금이 덜컥 흔들리며 꺼진다 */
  setTempo(level: number) {
    if (level === this.tempo) return;
    const isBroken = level < this.tempo;
    this.tempo = level;
    for (let i = 0; i < this.ticks.length; i += 1)
      this.ticks[i].style.opacity = i < level ? "1" : TICK_OFF;
    if (REDUCED_MOTION) return;
    if (isBroken) {
      this.gauge.animate(
        [
          { transform: "translateX(-4px)" },
          { transform: "translateX(4px)" },
          { transform: "translateX(-2px)" },
          { transform: "translateX(0)" },
        ],
        { duration: 260 },
      );
      return;
    }
    this.ticks[level - 1].animate([{ transform: "scaleY(3.4)" }, { transform: "scaleY(1)" }], {
      duration: 280,
      easing: "ease-out",
    });
  }

  /** 지금 보이는 수 */
  get countShown(): number {
    return this.shown;
  }

  /** 목표의 수를 보이고 감춘다(계속 놀 때는 없다) */
  setGoalShown(isShown: boolean) {
    this.goalText.style.display = isShown ? "inline" : "none";
  }

  /** (x, y)px 에서 짧은 말이 튀어 올라 사라진다 */
  say(text: string, x: number, y: number, tone: Tone) {
    const box = this.says[this.nextSay];
    this.nextSay = (this.nextSay + 1) % SAY_ROOM;
    const isGood = tone === "good";
    box.textContent = text;
    style(box, {
      display: "block",
      background: isGood ? LIME : INK,
      color: isGood ? INK : LIME,
    });
    const { clientWidth } = this.frame.root;
    const half = box.offsetWidth / 2,
      leftMost = half + 10,
      rightMost = clientWidth - leftMost,
      inRight = Math.min(rightMost, x),
      left = Math.max(leftMost, inRight),
      top = Math.max(118, y);
    style(box, { left: `${left}px`, top: `${top}px` });
    for (const run of box.getAnimations()) run.cancel();
    const rise = REDUCED_MOTION ? 0 : 34,
      pop = REDUCED_MOTION ? 1 : 0.5;
    const run = box.animate(
      [
        { transform: `translate(-50%, -100%) scale(${pop})`, opacity: 1 },
        { transform: "translate(-50%, -120%) scale(1.08)", opacity: 1, offset: 0.18 },
        {
          transform: `translate(-50%, calc(-120% - ${rise * 0.7}px)) scale(1)`,
          opacity: 1,
          offset: 0.75,
        },
        { transform: `translate(-50%, calc(-120% - ${rise}px)) scale(1)`, opacity: 0 },
      ],
      { duration: SAY_MS, easing: "ease-out" },
    );
    run.onfinish = () => {
      box.style.display = "none";
    };
  }

  /** 위 가운데 띠: seconds 동안 줄어드는 막대와 함께 뜬다 */
  showBanner(text: string, seconds: number) {
    this.bannerText.textContent = text;
    // PC 화면에서는 위의 판이 커서, 그 아래로 내려 크게 띄운다
    const isPc = isPcScreen(this.frame.root),
      high = isPc ? "84px" : "66px";
    style(this.banner, {
      top: `calc(${high} + env(safe-area-inset-top))`,
      fontSize: isPc ? "26px" : "17px",
    });
    this.banner.style.display = "block";
    this.bannerRun?.cancel();
    this.bannerRun = this.bannerBar.animate(
      [{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }],
      {
        duration: seconds * 1000,
        easing: "linear",
      },
    );
    this.bannerRun.onfinish = () => this.hideBanner();
    if (REDUCED_MOTION) return;
    this.banner.animate(
      [
        { transform: "translateX(-50%) scale(.6)" },
        { transform: "translateX(-50%) scale(1.1)", offset: 0.6 },
        { transform: "translateX(-50%) scale(1)" },
      ],
      { duration: 260, easing: "ease-out" },
    );
  }

  /** 띠를 거둔다 */
  hideBanner() {
    this.bannerRun?.cancel();
    this.bannerRun = null;
    this.banner.style.display = "none";
  }

  /** 시작 전의 손 그림을 보이고 감춘다 */
  showGuide(isShown: boolean) {
    this.guide.style.display = isShown ? "grid" : "none";
  }

  /** 화면 모양에 맞춘다: 눕힌 폰에서는 손 그림과 안내 알약이 가운데의 아바타를 덮으므로 왼쪽으로 비킨다 */
  layout(isAside: boolean) {
    const inset = "calc(18px + env(safe-area-inset-left))";
    style(this.guide, {
      left: isAside ? inset : "50%",
      top: isAside ? "calc(72px + env(safe-area-inset-top))" : "calc(17% + 40px)",
      transform: isAside ? "none" : "translateX(-50%)",
    });
    style(this.frame.tip, {
      left: isAside ? inset : "50%",
      bottom: isAside
        ? "calc(18px + env(safe-area-inset-bottom))"
        : "calc(44px + env(safe-area-inset-bottom))",
      transform: isAside ? "none" : "translateX(-50%)",
    });
  }

  /** 끝 화면·말·띠를 거둔다(한 번 더, 계속 놀기) */
  clear() {
    this.frame.clear();
    this.hideBanner();
    for (const box of this.says) {
      for (const run of box.getAnimations()) run.cancel();
      box.style.display = "none";
    }
  }

  dispose() {
    this.clear();
    this.frame.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private addSay(root: HTMLElement): HTMLElement {
    return add(root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      display: "none",
      padding: "6px 13px",
      borderRadius: "999px",
      fontSize: "19px",
      fontWeight: "800",
      letterSpacing: "-0.03em",
      whiteSpace: "nowrap",
      transform: "translate(-50%, -100%)",
      willChange: "transform, opacity",
    });
  }

  // 좌우 화살표 위를 손이 오간다 — 글을 읽지 않아도 '끌어서 좌우로'가 보이게
  private addGuide(root: HTMLElement): HTMLElement {
    const guide = add(root, "div", {
      position: "absolute",
      left: "50%",
      top: "calc(17% + 40px)",
      transform: "translateX(-50%)",
      display: "grid",
      justifyItems: "center",
      padding: "10px 16px 4px",
      borderRadius: "22px",
      background: INK,
    });
    guide.innerHTML = ARROWS_ICON;
    const hand = add(guide, "span", { display: "block", marginTop: "-12px" });
    hand.innerHTML = HAND_ICON;
    if (!REDUCED_MOTION)
      hand.animate(
        [
          { transform: "translateX(-40px) rotate(-8deg)" },
          { transform: "translateX(40px) rotate(8deg)" },
        ],
        { duration: 900, direction: "alternate", iterations: Infinity, easing: "ease-in-out" },
      );
    return guide;
  }
}
