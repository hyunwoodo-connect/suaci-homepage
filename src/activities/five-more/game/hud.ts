import { add, isPcScreen, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say } from "@/lib/game-words";

import { BUNDLE } from "./assets";
import { swing } from "./curve";
import { Hints } from "./hints";

// 5분만 더의 화면 표시: 공용 틀(GameFrame)에 끈 알람 수, 머리맡에 떠 있는 '잠' 눈금(zzz), 말풍선, 연달아 끈 수를 더한다.
// 판정은 모르고 시키는 대로 보여 주기만 한다

/** 화면의 자리(px) */
interface Spot {
  x: number;
  y: number;
}

/** 잠이 이만큼 남으면 눈금이 떤다 */
const LOW_SLEEP = 0.35;
/** 이보다 낮은 화면(px)은 눕힌 폰이다 */
const SHORT = 500;
/** 동시에 뜨는 콤보 글의 수 */
const POPS = 4;

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  /** 글 없는 안내(두드리는 손가락, 고양이 위의 가위표) */
  readonly hints: Hints;
  private readonly root: HTMLElement;
  private readonly count: HTMLElement;
  private readonly shade: HTMLElement;
  private readonly meter: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly bubble: HTMLElement;
  private readonly pops: HTMLElement[] = [];
  private readonly tip: HTMLElement | null;
  /** 눕힌 폰인가 */
  isShort = false;
  /** 글의 배수 — PC 는 멀리서 보므로 키운다 */
  private textSize = 1;
  private meterSize = 1;
  private popAt = 0;
  private shown = "";

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(
      parent,
      say({
        ko: "울리는 것만 톡! 고양이는 빼고",
        en: "Tap what rings, not the cat",
        ja: "鳴ったらタップ、猫はダメ",
      }),
      isMuted,
      on,
    );
    this.root = this.frame.root;
    this.tip = this.root.querySelector("p");
    // 새벽의 어둑한 가장자리 — 가운데 침대로 눈이 모인다
    this.shade = document.createElement("div");
    style(this.shade, {
      position: "absolute",
      inset: "0",
      background:
        "radial-gradient(120% 78% at 50% 52%, rgba(24,12,58,0) 52%, rgba(24,12,58,.62) 100%)",
    });
    this.root.prepend(this.shade);

    const tally = document.createElement("div");
    style(tally, { display: "flex", alignItems: "center", gap: "7px" });
    tally.setAttribute("role", "status");
    const icon = add(tally, "img", { width: "26px", height: "26px", filter: "url(#suaci-duo)" });
    icon.src = `${BUNDLE.base}/${BUNDLE.version}/alarm.webp`;
    icon.alt = "";
    this.count = add(tally, "span", {
      fontSize: "17px",
      fontWeight: "700",
      fontVariantNumeric: "tabular-nums",
      letterSpacing: "-0.02em",
    });
    this.frame.pill.prepend(tally);

    this.meter = add(this.root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      width: "112px",
      height: "30px",
      margin: "-15px 0 0 -56px",
      boxSizing: "border-box",
      borderRadius: "999px",
      border: `3px solid ${INK}`,
      overflow: "hidden",
      background: INK,
      display: "none",
    });
    this.meter.setAttribute("aria-hidden", "true");
    this.addZs(LIME, "transparent");
    this.fill = add(this.meter, "div", {
      position: "absolute",
      inset: "0",
      overflow: "hidden",
      borderRadius: "999px",
    });
    this.addZs(INK, LIME, this.fill);

    this.hints = new Hints(this.root);
    this.bubble = add(this.root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      padding: "10px 16px",
      borderRadius: "20px 20px 20px 4px",
      background: LIME,
      color: INK,
      fontSize: "20px",
      fontWeight: "700",
      whiteSpace: "nowrap",
      display: "none",
    });
    for (let i = 0; i < POPS; i += 1) {
      const pop = add(this.root, "div", {
        position: "absolute",
        left: "0",
        top: "0",
        padding: "3px 9px",
        borderRadius: "999px",
        background: INK,
        color: LIME,
        fontSize: "17px",
        fontWeight: "800",
        letterSpacing: "-0.02em",
        opacity: "0",
      });
      this.pops.push(pop);
    }
  }

  /** 화면 크기에 맞춘다: 눕힌 폰에서는 안내가 첫 알람을 가리지 않게 침대 왼쪽 바닥으로 비킨다 */
  fit() {
    const isShort = this.root.clientHeight < SHORT;
    this.isShort = isShort;
    const isPc = isPcScreen(this.root),
      // 눈금은 침대와 같이 큰다 — 바로 위 시계의 숫자를 덮지 않게
      grown = this.root.clientHeight / 900,
      capped = Math.min(1.25, grown),
      usual = isPc ? Math.max(1, capped) : 1;
    this.meterSize = isShort ? 0.72 : usual;
    this.textSize = isPc ? 1.35 : 1;
    this.bubble.style.fontSize = `${20 * this.textSize}px`;
    if (this.tip) this.tip.style.left = isShort ? "18%" : "50%";
  }

  /** 끈 알람. goal 이 없으면(계속 놀기) 수만 */
  setCount(count: number, goal: number | null) {
    const text = goal === null ? `${count}` : `${count}/${goal}`;
    if (text === this.shown) return;
    this.shown = text;
    this.count.textContent = text;
    if (REDUCED_MOTION) return;
    this.count.animate([{ transform: "scale(1.35)" }, { transform: "none" }], 180);
  }

  /** 남은 잠(0..1)을 그 자리(px)에. null 이면 감춘다 */
  setSleep(sleep: number, at: Spot | null, time: number) {
    this.meter.style.display = at ? "block" : "none";
    if (!at) return;
    const empty = 100 - Math.max(0, sleep) * 100;
    this.fill.style.clipPath = `inset(0 ${empty.toFixed(1)}% 0 0)`;
    const isLow = sleep < LOW_SLEEP && !REDUCED_MOTION;
    const shake = isLow ? swing(time, 50, 3) : 0;
    const x = this.keepInside(at.x, 62) + shake;
    this.meter.style.transform = `translate(${x.toFixed(1)}px, ${at.y.toFixed(1)}px) scale(${this.meterSize})`;
  }

  /** 말풍선을 그 자리(px)에. 글이 null 이면 숨긴다 */
  say(text: string | null, at: Spot) {
    this.bubble.style.display = text === null ? "none" : "block";
    if (text === null) return;
    if (this.bubble.textContent !== text) this.bubble.textContent = text;
    const right = this.root.clientWidth - this.bubble.offsetWidth - 12,
      left = Math.max(12, at.x),
      x = Math.min(right, left),
      y = Math.max(72, at.y);
    this.bubble.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }

  /** 누른 자리에서 짧은 글이 튀어 오른다. isBig: 마지막 알람처럼 크게 알릴 때 */
  pop(text: string, at: Spot, isBig = false) {
    const pop = this.pops[this.popAt];
    this.popAt = (this.popAt + 1) % POPS;
    pop.textContent = text;
    const size = isBig ? 30 : 17;
    pop.style.fontSize = `${size * this.textSize}px`;
    pop.style.padding = isBig ? "6px 16px" : "3px 9px";
    // 긴 글도 화면 밖으로 나가지 않게, 글의 반 너비만큼 가장자리에서 띄운다
    const half = pop.offsetWidth / 2,
      margin = half + 8,
      x = this.keepInside(at.x, margin) - half,
      above = at.y - 62,
      y = Math.max(84, above);
    const base = `translate(${x}px, ${y}px)`,
      high = `translate(${x}px, ${y - 26}px)`;
    const still = [
      { transform: base, opacity: 1 },
      { transform: base, opacity: 0 },
    ];
    const lively = [
      { transform: `${base} scale(.4)`, opacity: 0 },
      { transform: `${base} scale(1.25)`, opacity: 1, offset: 0.22 },
      { transform: `${high} scale(1)`, opacity: 1, offset: 0.7 },
      { transform: `${high} scale(.9)`, opacity: 0 },
    ];
    const frames = REDUCED_MOTION ? still : lively,
      duration = isBig ? 1100 : 620;
    pop.animate(frames, { duration, easing: "ease-out" });
  }

  /** 가장자리의 어둠(0..1) */
  setShade(power: number) {
    this.shade.style.opacity = power.toFixed(2);
  }

  /** 끝 화면·말풍선을 거둔다(한 번 더, 계속 놀기) */
  clear() {
    this.frame.clear();
    this.bubble.style.display = "none";
    this.hints.crossAt(null, 0);
  }

  /** 치운다 */
  dispose() {
    this.frame.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 눈금은 zzz 그 자체다: 남은 만큼 라임이 차 있다
  private addZs(color: string, background: string, parent: HTMLElement = this.meter) {
    const row = add(parent, "div", {
      position: "absolute",
      inset: "0",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-evenly",
      color,
      background,
      fontWeight: "800",
      lineHeight: "1",
    });
    for (const size of [15, 18, 21]) {
      const z = add(row, "span", { fontSize: `${size}px`, marginTop: "-3px" });
      z.textContent = "z";
    }
  }

  private keepInside(x: number, margin: number): number {
    const right = this.root.clientWidth - margin,
      left = Math.max(margin, x);
    return Math.min(right, left);
  }
}
