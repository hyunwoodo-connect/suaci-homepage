import { add, isPcScreen, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say } from "@/lib/game-words";

import { DAY_OFF_GOAL } from "../goal";

// 연차의 화면 표시: 공용 틀(GameFrame)에 모은 도장 수와 바람의 줄, 비행기 옆에 튀어 오르는 짧은 말,
// 자동응답의 띠, 그리고 시작 전에 꾹 누르고 떼는 손 그림을 더한다. 시키는 대로 보여 주기만 한다

/** 튀어 오른 말이 떠 있는 시간(ms)과 동시에 떠 있는 수 */
const SAY_MS = 950,
  SAY_ROOM = 4;
/** 이어 모은 수를 보여 주기 시작하는 수 */
const CHAIN_FROM = 5;
/** 이보다 낮은 화면(눕힌 전화)은 아래 표시를 구석으로 옮긴다(px) */
const LOW_SCREEN = 480;
/** 도장 그림: 톱니 테두리 안의 종이비행기 */
const STAMP_ICON = `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="${INK}"/><circle cx="12" cy="12" r="7.6" fill="none" stroke="${LIME}" stroke-width="1.3" stroke-dasharray="2 1.6"/><path d="M17 8.2 7 10.6l3.2 1.6L11.4 16z" fill="${LIME}"/></svg>`;
/** 누르는 손 그림 */
const HAND_ICON = `<svg viewBox="0 0 64 72" width="54" height="60" aria-hidden="true"><path d="M25 38V14a5.5 5.5 0 0111 0v15l12 2.6a7 7 0 015.5 8L51 56a9 9 0 01-9 7H32a10 10 0 01-7.6-3.6L13 45a4.4 4.4 0 016.6-5.8z" fill="${LIME}" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"/></svg>`;
const ARROW_ICON = `<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="${LIME}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V5M5 11l7-7 7 7"/></svg>`;

/** 말의 빛깔: 좋은 일(라임 바탕)·나쁜 일(짙은 바탕) */
export type Tone = "good" | "bad";

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  private readonly icon: HTMLElement;
  private readonly count: HTMLElement;
  private readonly wind: HTMLElement;
  private readonly says: HTMLElement[] = [];
  private nextSay = 0;
  private saidAt = 0;
  private saidTop = 0;
  private readonly banner: HTMLElement;
  private readonly chain: HTMLElement;
  private readonly reply: HTMLElement;
  private chainShown = 0;
  private readonly bannerBar: HTMLElement;
  private readonly guide: HTMLElement;
  private readonly hand: HTMLElement;
  private readonly ring: HTMLElement;
  private readonly up: HTMLElement;
  private readonly down: HTMLElement;
  private isPressed: boolean | null = null;

  /** onTap: 끝 화면을 눌렀다(끝 화면은 캔버스를 덮어 손길이 게임에 닿지 않는다) */
  constructor(
    parent: HTMLElement,
    isMuted: boolean,
    on: FrameHandlers,
    private readonly onTap: () => void,
  ) {
    this.frame = new GameFrame(
      parent,
      say({
        ko: "꾹 누르면 오르고, 떼면 내려가요",
        en: "Hold to climb, let go to drop",
        ja: "長押しで上がる、離すと下がる",
      }),
      isMuted,
      on,
    );
    const { pill, root } = this.frame;
    root.addEventListener("pointerdown", this.onDown);
    const meter = document.createElement("div");
    style(meter, { display: "flex", alignItems: "center", gap: "7px" });
    this.icon = add(meter, "span", { display: "grid" });
    this.icon.innerHTML = STAMP_ICON;
    this.count = add(meter, "span", {
      fontSize: "17px",
      fontWeight: "700",
      fontVariantNumeric: "tabular-nums",
      minWidth: "62px",
    });
    this.count.setAttribute("role", "status");
    pill.prepend(meter);
    // 바람: 도장을 이어 모을수록 차오르는 가는 줄 — 가득 차면 가장 빠르다
    const track = add(pill, "div", {
      position: "absolute",
      left: "16px",
      right: "16px",
      bottom: "3px",
      height: "7px",
      borderRadius: "7px",
      overflow: "hidden",
      boxShadow: `inset 0 0 0 1px ${INK}`,
    });
    this.wind = add(track, "div", {
      height: "100%",
      background: INK,
      transformOrigin: "left",
      transform: "scaleX(0)",
    });
    for (let i = 0; i < SAY_ROOM; i += 1) {
      const box = addSay(root);
      this.says.push(box);
    }
    this.banner = add(root, "div", {
      position: "absolute",
      left: "50%",
      top: "calc(96px + env(safe-area-inset-top))",
      transform: "translateX(-50%)",
      display: "none",
      overflow: "hidden",
      padding: "7px 16px 11px",
      borderRadius: "14px",
      background: LIME,
      color: INK,
      fontSize: "16px",
      fontWeight: "800",
      whiteSpace: "nowrap",
    });
    this.banner.textContent = say({ ko: "자동응답 켜짐", en: "Auto-reply on", ja: "自動返信オン" });
    // 이어 모은 수: 다섯부터 알약 아래에 뜨고, 끊기면 털려 사라진다
    this.chain = add(root, "div", {
      position: "absolute",
      left: "50%",
      top: "calc(62px + env(safe-area-inset-top))",
      transform: "translateX(-50%)",
      display: "none",
      padding: "3px 12px",
      borderRadius: "999px",
      background: INK,
      color: LIME,
      fontSize: "15px",
      fontWeight: "800",
      fontVariantNumeric: "tabular-nums",
      whiteSpace: "nowrap",
    });
    this.reply = addTalk(root, LIME, INK, 30);
    this.bannerBar = add(this.banner, "i", {
      position: "absolute",
      left: "0",
      bottom: "0",
      width: "100%",
      height: "4px",
      background: INK,
      transformOrigin: "0 50%",
    });
    this.guide = add(root, "div", {
      position: "absolute",
      display: "none",
      alignItems: "center",
      gap: "6px",
      padding: "10px 16px 8px 12px",
      borderRadius: "24px",
      background: INK,
    });
    const arrows = add(this.guide, "div", { display: "grid", gap: "2px" });
    this.up = add(arrows, "span", { display: "grid" });
    this.up.innerHTML = ARROW_ICON;
    this.down = add(arrows, "span", { display: "grid", transform: "rotate(180deg)" });
    this.down.innerHTML = ARROW_ICON;
    const finger = add(this.guide, "div", { position: "relative", display: "grid" });
    this.ring = add(finger, "i", {
      position: "absolute",
      left: "11px",
      top: "-7px",
      width: "36px",
      height: "36px",
      borderRadius: "50%",
      border: `4px solid ${LIME}`,
      boxSizing: "border-box",
      transition: "transform .12s, opacity .12s",
    });
    this.hand = add(finger, "span", { display: "grid", transition: "transform .12s" });
    this.hand.innerHTML = HAND_ICON;
    this.layout();
  }

  /** 화면 크기에 맞춰 아래 표시의 자리를 잡는다: 눕힌 화면에서는 비행기를 가리지 않게 구석으로 */
  layout() {
    const isLow = this.frame.root.clientHeight < LOW_SCREEN,
      { tip } = this.frame;
    style(tip, {
      bottom: isLow ? "calc(10px + env(safe-area-inset-bottom))" : "calc(44px + env(safe-area-inset-bottom))", // prettier-ignore
      fontSize: isLow ? "14px" : "17px",
      padding: isLow ? "9px 16px" : "13px 20px",
    });
    style(this.guide, {
      left: isLow ? "auto" : "50%",
      right: isLow ? "calc(18px + env(safe-area-inset-right))" : "auto",
      bottom: isLow ? "calc(14px + env(safe-area-inset-bottom))" : "calc(112px + env(safe-area-inset-bottom))", // prettier-ignore
      transform: isLow ? "none" : "translateX(-50%)",
    });
    // PC 에서는 위 판이 커진다: 이은 수는 그 아래로 내리고 글자를 키운다
    const isPc = isPcScreen(this.frame.root);
    style(this.chain, {
      top: isPc ? "84px" : "calc(62px + env(safe-area-inset-top))",
      fontSize: isPc ? "20px" : "15px",
    });
    style(this.banner, {
      top: isPc ? "126px" : "calc(96px + env(safe-area-inset-top))",
      fontSize: isPc ? "22px" : "16px",
    });
    for (const box of this.says) box.style.fontSize = isPc ? "26px" : "18px";
  }

  /** 모은 도장. goal 이 null 이면 목표 없이 센다. change: 늘었다(톡 튄다)·줄었다(덜컥 흔들린다) */
  setCount(count: number, goal: number | null, change: "up" | "down" | "none" = "none") {
    this.count.textContent = goal === null ? String(count) : `${count}/${goal}`;
    const spoken = `${say(DAY_OFF_GOAL.name)} ${count}`;
    this.count.setAttribute("aria-label", spoken);
    if (change === "none" || REDUCED_MOTION) return;
    const swell = [{ transform: "scale(1.4) rotate(-18deg)" }, { transform: "none" }],
      shudder = [-6, 6, -4, 3, 0].map((x) => ({ transform: `translateX(${x}px)` }));
    const frames = change === "up" ? swell : shudder;
    this.icon.animate(frames, { duration: 240, easing: "ease-out" });
  }

  /** 바람(0..1) */
  setWind(wind: number) {
    this.wind.style.transform = `scaleX(${wind.toFixed(3)})`;
  }

  /** 바람이 찼다: 줄이 한 번 번쩍 부푼다 */
  cheerWind() {
    if (REDUCED_MOTION) return;
    const swell = [
      { transform: "scaleY(1)" },
      { transform: "scaleY(2.6)" },
      { transform: "scaleY(1)" },
    ];
    this.wind.parentElement?.animate(swell, { duration: 420, easing: "ease-out" });
  }

  /** 이어 모은 수(다섯부터 보인다). 0 이면 조용히 거둔다 */
  setChain(chain: number) {
    if (chain === 0) {
      this.chainShown = 0;
      this.chain.style.display = "none";
    }
    if (chain < CHAIN_FROM) return;
    this.chainShown = chain;
    for (const run of this.chain.getAnimations()) run.cancel();
    this.chain.textContent = `COMBO ×${chain}`;
    style(this.chain, { display: "block", opacity: "1" });
  }

  /** 줄이 끊겼다: 이은 수의 딱지가 흔들리며 떨어진다 */
  dropChain() {
    if (this.chainShown === 0) return;
    this.chainShown = 0;
    const fall = REDUCED_MOTION ? "0px" : "22px",
      tip = REDUCED_MOTION ? "0deg" : "14deg";
    const run = this.chain.animate(
      [
        { transform: "translateX(-50%)", opacity: 1 },
        { transform: `translate(-50%, ${fall}) rotate(${tip})`, opacity: 0 },
      ],
      { duration: 420, easing: "ease-in" },
    );
    run.onfinish = () => {
      this.chain.style.display = "none";
    };
    this.wind.parentElement?.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 300 });
  }

  /** 끝 장면의 대답을 (x, y)px 에 띄운다(묻는 말은 날아온 말풍선에 적혀 있다) — hush 할 때까지 떠 있다 */
  talk(text: string, x: number, y: number) {
    const box = this.reply;
    box.textContent = text;
    box.style.display = "block";
    const half = box.offsetWidth / 2 + 10,
      { clientWidth, clientHeight } = this.frame.root,
      isLow = clientHeight < LOW_SCREEN,
      // 낮은 화면에서는 대답을 머리 옆으로 뺀다 — 위에 두면 묻는 말을 덮는다
      wantedX = isLow ? x + half + 60 : x,
      wantedY = isLow ? y + 70 : y,
      rightMost = clientWidth - half,
      inRight = Math.min(rightMost, wantedX),
      left = Math.max(half, inRight),
      floor = isLow ? 100 : 150,
      top = Math.max(floor, wantedY);
    style(box, { left: `${left}px`, top: `${top}px` });
    if (REDUCED_MOTION) return;
    const pop = [
      { transform: "translate(-50%, -100%) scale(.3)" },
      { transform: "translate(-50%, -100%) scale(1.14)", offset: 0.6 },
      { transform: "translate(-50%, -100%) scale(1)" },
    ];
    box.animate(pop, { duration: 300, easing: "ease-out" });
  }

  /** 끝 장면의 말을 거둔다 */
  hush() {
    style(this.reply, { display: "none", opacity: "1", transform: "translate(-50%, -100%)" });
  }

  /** (x, y)px 에서 짧은 말이 튀어 올라 사라진다 */
  say(text: string, x: number, y: number, tone: Tone) {
    const box = this.says[this.nextSay];
    this.nextSay = (this.nextSay + 1) % SAY_ROOM;
    const isGood = tone === "good";
    box.textContent = text;
    const background = isGood ? LIME : INK,
      color = isGood ? INK : LIME;
    style(box, { display: "block", background, color });
    const half = box.offsetWidth / 2 + 10,
      rightMost = this.frame.root.clientWidth - half,
      inRight = Math.min(rightMost, x),
      left = Math.max(half, inRight),
      // 바로 앞의 말이 아직 떠 있으면 그 위에 얹는다 — 겹쳐서 못 읽는 일이 없게
      isCrowded = performance.now() - this.saidAt < SAY_MS * 0.7,
      above = this.saidTop - 44,
      stacked = Math.min(y, above),
      wanted = isCrowded ? stacked : y,
      top = Math.max(124, wanted);
    this.saidAt = performance.now();
    this.saidTop = top;
    style(box, { left: `${left}px`, top: `${top}px` });
    for (const run of box.getAnimations()) run.cancel();
    const rise = REDUCED_MOTION ? 0 : 30,
      pop = REDUCED_MOTION ? 1 : 0.5;
    const run = box.animate(
      [
        { transform: `translate(-50%, -100%) scale(${pop})`, opacity: 1 },
        { transform: "translate(-50%, -120%) scale(1.08)", opacity: 1, offset: 0.18 },
        {
          transform: `translate(-50%, calc(-120% - ${rise}px)) scale(1)`,
          opacity: 1,
          offset: 0.78,
        },
        { transform: `translate(-50%, calc(-120% - ${rise}px)) scale(1)`, opacity: 0 },
      ],
      { duration: SAY_MS, easing: "ease-out" },
    );
    run.onfinish = () => {
      box.style.display = "none";
    };
  }

  /** 자동응답의 띠: left(초)가 남았다(0 이면 거둔다). whole 은 처음의 길이(초) */
  setShield(left: number, whole: number) {
    const isOn = left > 0;
    if (isOn && this.banner.style.display === "none" && !REDUCED_MOTION)
      this.banner.animate(
        [
          { transform: "translateX(-50%) scale(.6)" },
          { transform: "translateX(-50%) scale(1.1)", offset: 0.6 },
          { transform: "translateX(-50%) scale(1)" },
        ],
        { duration: 260, easing: "ease-out" },
      );
    this.banner.style.display = isOn ? "block" : "none";
    this.bannerBar.style.transform = `scaleX(${(left / whole).toFixed(3)})`;
  }

  /** 시작 전의 손 그림을 보이고 감춘다 */
  showGuide(isShown: boolean) {
    this.guide.style.display = isShown ? "flex" : "none";
  }

  /** 손 그림이 누르고 있나 — 비행기의 시연과 같은 박자로 부른다 */
  pressGuide(isPressed: boolean) {
    if (isPressed === this.isPressed) return;
    this.isPressed = isPressed;
    this.hand.style.transform = isPressed ? "translateY(-5px) scale(.94)" : "translateY(3px)";
    style(this.ring, {
      transform: isPressed ? "scale(1)" : "scale(1.5)",
      opacity: isPressed ? "1" : "0",
    });
    this.up.style.opacity = isPressed ? "1" : "0.25";
    this.down.style.opacity = isPressed ? "0.25" : "1";
  }

  // 단추가 아닌 곳(끝 화면)을 누른 것만 알린다
  private readonly onDown = (e: PointerEvent) => {
    const isButton = e.target instanceof Element && e.target.closest("button") !== null;
    if (!isButton && e.button === 0) this.onTap();
  };

  /** 끝 화면·말·띠를 거둔다(한 번 더, 계속 놀기) */
  clear() {
    this.frame.clear();
    this.setShield(0, 1);
    this.hush();
    this.chainShown = 0;
    this.chain.style.display = "none";
    for (const box of this.says) {
      for (const run of box.getAnimations()) run.cancel();
      box.style.display = "none";
    }
  }

  /** 치운다 */
  dispose() {
    this.frame.root.removeEventListener("pointerdown", this.onDown);
    this.clear();
    this.frame.dispose();
  }
}

/* ─── 내부 ─────────────────────────── */

// 끝 장면의 말풍선: 판 도중의 짧은 말보다 크고, 거둘 때까지 떠 있다
function addTalk(root: HTMLElement, background: string, color: string, size: number): HTMLElement {
  return add(root, "div", {
    position: "absolute",
    left: "0",
    top: "0",
    display: "none",
    padding: "10px 20px",
    borderRadius: "22px",
    background,
    color,
    fontSize: `${size}px`,
    fontWeight: "800",
    letterSpacing: "-0.04em",
    whiteSpace: "nowrap",
    transform: "translate(-50%, -100%)",
    transition: "transform .35s, opacity .35s",
  });
}

function addSay(root: HTMLElement): HTMLElement {
  return add(root, "div", {
    position: "absolute",
    left: "0",
    top: "0",
    display: "none",
    padding: "6px 13px",
    borderRadius: "999px",
    fontSize: "18px",
    fontWeight: "800",
    letterSpacing: "-0.03em",
    whiteSpace: "nowrap",
    transform: "translate(-50%, -100%)",
    willChange: "transform, opacity",
  });
}
