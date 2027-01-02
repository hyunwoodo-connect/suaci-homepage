import { add, isPcScreen } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import { DAYS, FIRST_TWIST } from "./rules";

/** 손 그림이 보여 줄 손짓: 오른쪽으로 끌기 · 왼쪽으로 당기기 · 톡 누르기 */
export type Demo = "drag" | "pull" | "tap" | null;

/** 손 그림(toss-it 과 같은 손) */
const HAND_ICON = `<svg viewBox="0 0 48 60" width="48" height="60" aria-hidden="true"><path d="M18 4c3 0 5 2 5 5v17l2-.5c2-2 6-1.5 7 1 2.5-1.500 6-.5 7 2 3-.5 5.5 1.5 5.5 5v10c0 9-6 15-15 15h-3c-6 0-9-3-12-8L7 37c-2-3.5 2.5-7 5.5-4l.5.5V9c0-3 2-5 5-5z" fill="${LIME}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/></svg>`;
/** 끄는 시연의 한 바퀴(ms) — 아바타도 이 박자에 맞춰 미는 시늉을 한다 */
export const DEMO_MS = 1500;
/** 화면이 이보다 좁으면(px) 위쪽 띠를 줄인다 */
const NARROW = 380;

/** 게임 위에 얹는 표시: 같이 쓰는 틀 + 위 판의 요일 다섯 칸과 오늘 치울 차의 점 + 무대 위의 말풍선 + 손 그림 시연 + 끝 장면의 한 줄 */
export class Hud {
  readonly frame: GameFrame;
  private readonly chips: HTMLElement[] = [];
  private readonly bubble: HTMLElement;
  private readonly hand: HTMLElement;
  private readonly track: HTMLElement;
  private readonly dots: HTMLElement;
  private readonly veil: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly alarm: HTMLElement;
  private trackMove: Animation | null = null;
  private handMove: Animation | null = null;
  private said = "";
  private demo: Demo = null;
  private readonly goal: HTMLElement;
  /** 끄는 시연의 길이(px). 자리를 받기 전에는 화면 너비로 어림한다 */
  private reach: number | null = null;

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(parent, FIRST_TWIST.says, isMuted, on);
    // 좁은 폰에서는 요일을 조금 작게 — 위쪽 두 단추 밑으로 들어가지 않는다
    const isNarrow = parent.clientWidth < NARROW,
      chipSize = isNarrow ? "20px" : "24px",
      chipGap = isNarrow ? "1px" : "4px";
    const week = document.createElement("span");
    Object.assign(week.style, { display: "flex", alignItems: "center", gap: chipGap });
    for (const day of DAYS) {
      const chip = add(week, "span", {
        width: chipSize,
        height: chipSize,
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
    this.dots = document.createElement("span");
    Object.assign(this.dots.style, { display: "flex", alignItems: "center", gap: "3px" });
    this.frame.pill.prepend(week, this.dots);
    // 안내 한 줄은 위에 둔다 — 아래에 서 있는 아바타를 덮지 않는다
    Object.assign(this.frame.tip.style, {
      bottom: "auto",
      top: "calc(70px + env(safe-area-inset-top))",
      padding: "9px 16px",
      fontSize: "15px",
    });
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
    // 끄는 시연: 손이 오른쪽으로 가는 길(점선 화살표)과 그 끝의 P
    this.track = add(this.frame.root, "div", {
      position: "absolute",
      left: "20%",
      width: "60%",
      bottom: "calc(15% + 26px)",
      height: "0",
      borderTop: `5px dashed ${INK}`,
      transformOrigin: "left center",
      pointerEvents: "none",
      opacity: "0",
    });
    const goal = add(this.track, "span", {
      position: "absolute",
      right: "-30px",
      top: "-19px",
      width: "32px",
      height: "32px",
      borderRadius: "9px",
      background: LIME,
      border: `3px solid ${INK}`,
      boxSizing: "border-box",
      display: "grid",
      placeItems: "center",
      color: INK,
      fontSize: "19px",
      fontWeight: "900",
    });
    goal.textContent = "P";
    this.goal = goal;
    this.hand = add(this.frame.root, "div", {
      position: "absolute",
      left: "20%",
      bottom: "calc(15% - 34px)",
      width: "48px",
      height: "60px",
      marginLeft: "-18px",
      pointerEvents: "none",
      opacity: "0",
    });
    this.hand.innerHTML = HAND_ICON;
    // 요일을 넘길 때 화면을 덮는 하늘색 막
    this.veil = add(this.frame.root, "div", {
      position: "absolute",
      inset: "0",
      pointerEvents: "none",
      opacity: "0",
    });
    this.alarm = add(this.frame.root, "div", {
      position: "absolute",
      left: "50%",
      top: "30%",
      transform: "translate(-50%, -50%)",
      padding: "10px 20px",
      borderRadius: "20px",
      background: INK,
      color: LIME,
      fontSize: "30px",
      fontWeight: "900",
      letterSpacing: "-0.03em",
      whiteSpace: "nowrap",
      pointerEvents: "none",
      opacity: "0",
      transition: "opacity .15s",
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

  /** 오늘 치울 차의 점(세운 차는 채운다). total 이 0 이면 감춘다 */
  setCars(total: number, parked: number) {
    while (this.dots.children.length > total) this.dots.lastChild?.remove();
    while (this.dots.children.length < total)
      add(this.dots, "span", {
        width: "16px",
        height: "12px",
        borderRadius: "4px",
        border: `2px solid ${INK}`,
        boxSizing: "border-box",
      });
    for (const [at, dot] of [...this.dots.children].entries())
      (dot as HTMLElement).style.background = at < parked ? INK : "transparent";
  }

  /** 화면 가운데에 크게 알린다(차단기가 내려온다). 빈 글이면 거둔다 */
  warn(text: string) {
    if (text) this.alarm.textContent = text;
    // PC 에서는 출구 간판이 그 높이에 걸린다 — 간판 위로 올린다
    this.alarm.style.top = isPcScreen(this.frame.root) ? "15%" : "30%";
    this.alarm.style.opacity = text ? "1" : "0";
  }

  /** 요일을 넘긴다: 그 하늘색으로 화면을 덮었다가 걷는다(카메라가 날아가지 않는다) */
  wipe(color: string) {
    if (REDUCED_MOTION) return;
    this.veil.style.background = color;
    this.veil.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }], {
      duration: 640,
      easing: "ease-out",
    });
  }

  /** 손 그림 시연이 놓일 자리(px): 밀 차(fromX)에서 빈 칸(toX)까지, 그 높이(y) — 손이 차를 잡아 칸까지 끈다 */
  aim(fromX: number, toX: number, y: number) {
    const long = toX - fromX,
      reach = Math.max(48, long),
      moved = reach - (this.reach ?? -99),
      { hand, track } = this;
    if (Math.abs(moved) < 3) return;
    this.reach = reach;
    this.goal.style.display = "none";
    Object.assign(hand.style, { left: `${fromX}px`, top: `${y}px`, bottom: "auto" });
    Object.assign(track.style, { left: `${fromX}px`, top: `${y - 4}px`, bottom: "auto", width: `${reach}px` }); // prettier-ignore
    // 자리가 바뀌면 시연을 새 길이로 다시 튼다
    const playing = this.demo;
    this.demo = null;
    this.show(playing);
  }

  /** 손 그림 시연을 켜고 끈다 */
  show(demo: Demo) {
    if (demo === this.demo) return;
    this.demo = demo;
    this.handMove?.cancel();
    this.trackMove?.cancel();
    this.handMove = null;
    this.trackMove = null;
    this.hand.style.opacity = demo && REDUCED_MOTION ? "0.95" : "0";
    this.track.style.opacity = demo === "drag" && REDUCED_MOTION ? "0.9" : "0";
    if (!demo || REDUCED_MOTION) return;
    const reach = this.reach ?? this.frame.root.clientWidth * 0.6,
      far = demo === "pull" ? -reach * 0.35 : reach,
      from = demo === "pull" ? reach * 0.6 : 0,
      to = from + far,
      frames =
        demo === "tap"
          ? [
              { transform: `translateX(${reach / 2}px) scale(1.2)`, opacity: 0 },
              { transform: `translateX(${reach / 2}px) scale(0.9)`, opacity: 1, offset: 0.25 },
              { transform: `translateX(${reach / 2}px) scale(1.2)`, opacity: 0, offset: 0.5 },
              { transform: `translateX(${reach / 2}px) scale(1.2)`, opacity: 0 },
            ]
          : [
              { transform: `translateX(${from}px) scale(1.12)`, opacity: 0.6 },
              { transform: `translateX(${from}px) scale(0.94)`, opacity: 1, offset: 0.08 },
              { transform: `translateX(${to}px) scale(0.94)`, opacity: 1, offset: 0.6 },
              { transform: `translateX(${to}px) scale(1.12)`, opacity: 0, offset: 0.74 },
              { transform: `translateX(${from}px) scale(1.12)`, opacity: 0 },
            ],
      duration = demo === "tap" ? 1000 : DEMO_MS;
    this.handMove = this.hand.animate(frames, { duration, iterations: Infinity });
    if (demo !== "drag") return;
    this.trackMove = this.track.animate(
      [
        { transform: "scaleX(0)", opacity: 0 },
        { transform: "scaleX(0)", opacity: 0.9, offset: 0.14 },
        { transform: "scaleX(1)", opacity: 0.9, offset: 0.6 },
        { transform: "scaleX(1)", opacity: 0, offset: 0.8 },
        { transform: "scaleX(0)", opacity: 0 },
      ],
      { duration, iterations: Infinity },
    );
  }

  /** 무대 위의 그 자리(px) 위에 말풍선을 띄운다. text 가 비면 거둔다 */
  say(text: string, x: number, y: number) {
    const { bubble } = this;
    if (text !== this.said) {
      this.said = text;
      bubble.style.opacity = text ? "1" : "0";
      if (text) bubble.textContent = text;
      bubble.style.fontSize = isPcScreen(this.frame.root) ? "21px" : "15px";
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
      top = Math.max(112, lifted);
    bubble.style.transform = `translate(${left.toFixed(0)}px, ${top.toFixed(0)}px)`;
  }

  /** 끝 장면 위의 글: 그 판의 한 줄, 큰 기록, 견준 줄, 잃은 곳 한 줄. 비우면 거둔다 */
  showEnding(note: string, title = "", extra = "", lost = "") {
    this.banner.replaceChildren();
    this.banner.style.display = note ? "flex" : "none";
    if (!note) return;
    // 눕힌 폰에서는 글을 왼쪽에 둔다(아바타와 차는 오른쪽에 선다)
    const { clientWidth, clientHeight } = this.frame.root,
      isWide = clientWidth > clientHeight * 1.2;
    this.banner.style.right = isWide ? "52%" : "0";
    this.banner.style.top = isWide ? "96px" : "88px";
    const lines: [string, string, string][] = [
      [note, "19px", "700"],
      [title, "min(17vw, 30vh, 84px)", "800"],
      [extra, "17px", "600"],
      [lost, "16px", "700"],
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
