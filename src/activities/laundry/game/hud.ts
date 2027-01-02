import { add, isLyingPhone, isPcScreen } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { TallyHud } from "@/lib/game-kit/tally-hud";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say } from "@/lib/game-words";

import { TRIPS } from "./rules";

// 게임 위에 얹는 표시: 몇 번째 탑인가, 손이 미는 정도, 한마디, 첫 탑의 손 시연

const STACK_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="4.5" rx="1.5"/><rect x="4" y="9.8" width="16" height="4.5" rx="1.5"/><rect x="4" y="15.6" width="16" height="4.5" rx="1.5"/></svg>';
/** 손 시연의 손가락 그림 */
const FINGER_ICON =
  '<svg viewBox="0 0 48 60" width="44" height="55" aria-hidden="true"><path d="M17 31V9a5 5 0 0 1 10 0v15l11 3a6 6 0 0 1 4 6l-2 13a9 9 0 0 1-9 8H22a9 9 0 0 1-7-4L6 38a4 4 0 0 1 6-5z" fill="#fff" stroke="#0e0e0e" stroke-width="3" stroke-linejoin="round"/></svg>';
/** 손이 미는 정도를 보이는 줄의 반폭(px) */
const TRACK = 70;
/** 손 시연에서 손가락이 가는 거리(px) */
const DEMO_REACH = 58;
/** 손 시연의 종류: 왼쪽으로 밀기 · 오른쪽으로 밀기 · 위로 밀기(빨리 걷기) · 꾹 대고 좌우로(손을 대기 전) */
export type Demo = "left" | "right" | "up" | "down" | "hold";
const DEMO_HINT = {
    hold: say({
      ko: "꾹 누르고, 기우는 반대쪽으로 밀어요",
      en: "Hold to walk, lean against the tilt",
      ja: "長押しで歩く、傾いたら反対へ",
    }),
    // 옆으로 미는 것은 손 그림이 보여 준다
    left: "",
    right: "",
    up: say({ ko: "↑ 빨리", en: "↑ Faster", ja: "↑ はやく" }),
    down: say({ ko: "↓ 살살", en: "↓ Slower", ja: "↓ ゆっくり" }),
  } as const,
  DEMO_MOVE = {
    hold: "scale(0.9)",
    left: `translateX(-${DEMO_REACH}px)`,
    right: `translateX(${DEMO_REACH}px)`,
    up: `translateY(-${DEMO_REACH}px)`,
    down: `translateY(${DEMO_REACH}px)`,
  } as const;
/** 손을 대기 전의 시연: 손가락이 내려와 꾹 대고(작아진다), 댄 채로 왼쪽·오른쪽으로 밀었다가 뗀다 */
const HOLD_SLIDE = 44,
  HOLD_STEPS = [
    { transform: "translate(0, -10px) scale(1.12)", offset: 0 },
    { transform: "translate(0, 0) scale(0.9)", offset: 0.14 },
    { transform: "translate(0, 0) scale(0.9)", offset: 0.3 },
    { transform: `translate(-${HOLD_SLIDE}px, 0) scale(0.9)`, offset: 0.48 },
    { transform: `translate(${HOLD_SLIDE}px, 0) scale(0.9)`, offset: 0.74 },
    { transform: "translate(0, 0) scale(0.9)", offset: 0.9 },
    { transform: "translate(0, -10px) scale(1.12)", offset: 1 },
  ];
/** 손을 대기 전의 시연에서 손끝 아래 고리: 손가락이 닿을 때 퍼지며 뜨고, 댄 동안 남고, 뗄 때 사라진다 */
const PRESS_STEPS = [
  { opacity: 0, transform: "scale(0.4)", offset: 0 },
  { opacity: 0, transform: "scale(0.4)", offset: 0.12 },
  { opacity: 0.85, transform: "scale(1.25)", offset: 0.2 },
  { opacity: 0.85, transform: "scale(1)", offset: 0.3 },
  { opacity: 0.85, transform: "scale(1)", offset: 0.9 },
  { opacity: 0, transform: "scale(1)", offset: 1 },
];
/** PC 화면에서 가운데 선 몸의 옆자리(화면 가운데에서, 높이의 몫) — 한마디는 왼쪽, 손 시연은 오른쪽. 구석에 두면 눈이 못 간다 */
const BESIDE = { word: "26vh", demo: "22vh" } as const;
/** PC 화면에서 손 시연을 크게 그리는 배율 */
const PC_DEMO = 1.35;
/** 옷장 문이 닫혀 가는 것을 보이는 줄의 폭(px) */
const DOOR_BAR = 92;

/** 화면 표시 */
export class Hud extends TallyHud {
  private readonly track: HTMLElement;
  private readonly knob: HTMLElement;
  private readonly word: HTMLElement;
  private readonly demo: HTMLElement;
  private readonly finger: HTMLElement;
  private readonly press: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly door: HTMLElement;
  private readonly doorLeft: HTMLElement;
  private readonly rest: HTMLElement;
  private demoKind: Demo | null = null;
  private demoMove: Animation | null = null;
  private pressMove: Animation | null = null;

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    super(
      parent,
      say({ ko: "꾹 누르면 걸어요", en: "Hold to walk", ja: "長押しで歩く" }),
      STACK_ICON,
      isMuted,
      on,
    );
    this.track = add(this.frame.root, "div", {
      position: "absolute",
      left: "50%",
      bottom: "calc(env(safe-area-inset-bottom) + 96px)",
      width: `${TRACK * 2}px`,
      height: "6px",
      marginLeft: `-${TRACK}px`,
      borderRadius: "3px",
      background: INK,
      opacity: "0",
      transition: "opacity .15s",
    });
    this.knob = add(this.track, "div", {
      position: "absolute",
      left: "50%",
      top: "50%",
      width: "34px",
      height: "34px",
      margin: "-17px 0 0 -17px",
      borderRadius: "50%",
      background: LIME,
      border: `3px solid ${INK}`,
      boxSizing: "border-box",
    });
    // 한마디: 왼쪽 위(나가기 단추 아래)에 떠 가운데의 얼굴과 머리를 덮지 않는다 — 세운 화면은 폭이 좁아 긴 말은 두 줄이 된다
    this.word = add(this.frame.root, "div", {
      position: "absolute",
      top: "calc(env(safe-area-inset-top) + 76px)",
      maxWidth: "calc(100% - 48px)",
      padding: "8px 16px",
      borderRadius: "20px",
      background: INK,
      color: LIME,
      fontSize: "16px",
      fontWeight: "700",
      textAlign: "center",
      wordBreak: "keep-all",
      opacity: "0",
      transition: "opacity .18s",
      pointerEvents: "none",
    });
    this.demo = add(this.frame.root, "div", {
      position: "absolute",
      left: "50%",
      bottom: "calc(env(safe-area-inset-bottom) + 132px)",
      width: "220px",
      marginLeft: "-110px",
      display: "none",
      flexDirection: "column",
      alignItems: "center",
      gap: "6px",
      pointerEvents: "none",
    });
    this.hint = add(this.demo, "div", {
      padding: "6px 14px",
      borderRadius: "999px",
      background: INK,
      color: LIME,
      fontSize: "15px",
      fontWeight: "700",
      whiteSpace: "nowrap",
    });
    this.finger = add(this.demo, "div", { position: "relative", height: "55px" });
    this.finger.innerHTML = FINGER_ICON;
    // 꾹 눌린 표시: 손끝 아래에 뜨는 고리 — 대고 있다는 것이 먼저 보이고, 그 채로 옆으로 민다
    this.press = add(this.finger, "div", {
      position: "absolute",
      left: "5px",
      top: "-5px",
      width: "30px",
      height: "30px",
      borderRadius: "50%",
      border: `3px solid ${INK}`,
      background: LIME,
      boxSizing: "border-box",
      opacity: "0.85",
      zIndex: "-1",
    });
    // 마지막 탑: 옷장 문이 닫혀 가는 줄 — 옷장이 보이는 오른쪽 위에 둔다(가운데의 아바타 머리를 덮지 않는다)
    this.door = add(this.frame.root, "div", {
      position: "absolute",
      top: "calc(env(safe-area-inset-top) + 124px)",
      right: "calc(env(safe-area-inset-right) + 12px)",
      display: "none",
      alignItems: "center",
      gap: "8px",
      padding: "7px 12px",
      borderRadius: "999px",
      background: INK,
      color: LIME,
      fontSize: "14px",
      fontWeight: "700",
      whiteSpace: "nowrap",
      pointerEvents: "none",
    });
    const label = add(this.door, "span", {});
    label.textContent = say({ ko: "옷장 문", en: "Closet door", ja: "クローゼット" });
    const bar = add(this.door, "div", {
      width: `${DOOR_BAR}px`,
      height: "8px",
      borderRadius: "4px",
      background: "rgba(255,255,255,.22)",
      overflow: "hidden",
    });
    this.doorLeft = add(bar, "div", {
      width: "100%",
      height: "100%",
      background: LIME,
      transformOrigin: "left center",
    });
    // 누워 쉬는 장면의 한 줄: 아바타 위쪽 빈 데에 크게 적는다(화면을 덮지 않는다)
    this.rest = add(this.frame.root, "div", {
      position: "absolute",
      top: "calc(env(safe-area-inset-top) + 92px)",
      left: "20px",
      right: "20px",
      display: "none",
      flexDirection: "column",
      gap: "10px",
      color: INK,
      textAlign: "center",
      wordBreak: "keep-all",
      pointerEvents: "none",
    });
    this.setTrip(0);
  }

  /** 한마디를 잠깐 띄운다 */
  shout(text: string, ms = 1100) {
    const { word } = this;
    const isWide = window.innerWidth > window.innerHeight;
    word.textContent = text;
    word.style.left = isWide
      ? "calc(env(safe-area-inset-left) + 20px)"
      : "calc(env(safe-area-inset-left) + 10px)";
    word.style.maxWidth = isWide ? "calc(100% - 48px)" : "128px";
    const isPc = isPcScreen(this.frame.root);
    if (isPc) word.style.left = "auto";
    word.style.right = isPc ? `calc(50% + ${BESIDE.word})` : "auto";
    word.style.top = isPc ? "26vh" : "calc(env(safe-area-inset-top) + 76px)";
    word.style.fontSize = isPc ? "28px" : "16px";
    word.style.opacity = "1";
    this.frame.after(ms, () => {
      if (word.textContent === text) word.style.opacity = "0";
    });
  }

  /** 한 번 더·계속 놀기: 끝 장면의 한 줄도 거둔다 */
  override clear() {
    super.clear();
    this.rest.style.display = "none";
  }

  /** 누워 쉬는 장면: 웃긴 한 줄(line)을 크게, 그 아래 기록(record)과 견준 말(extra) */
  showRest(line: string, record: string, extra: string) {
    const { rest } = this;
    const isWide = window.innerWidth > window.innerHeight,
      isPc = isPcScreen(this.frame.root),
      wideTop = isPc ? "108px" : "64px",
      wideSize = isPc ? "64px" : "26px";
    rest.replaceChildren();
    rest.style.top = isWide ? wideTop : "calc(env(safe-area-inset-top) + 92px)";
    rest.style.left = isPc ? "56px" : "20px";
    rest.style.right = isWide ? "auto" : "20px";
    rest.style.width = isWide ? "32%" : "auto";
    rest.style.textAlign = isWide ? "left" : "center";
    const big = add(rest, "div", {
      fontSize: isWide ? wideSize : "clamp(27px, 8.4vw, 36px)",
      fontWeight: "800",
      letterSpacing: "-0.04em",
      lineHeight: "1.18",
      // 한 줄은 두 줄로 나뉘어 온다(recap) — 나눈 자리에서만 줄을 바꾼다
      whiteSpace: "pre-line",
      // 눕힌 화면에서는 글이 벽의 초록 문 위에 걸린다 — 벽 색으로 테를 둘러 읽히게 한다
      textShadow: "0 0 3px #fff3e2, 0 0 10px #fff3e2, 0 0 18px #fff3e2",
    });
    big.textContent = line;
    const small = add(rest, "div", {
      fontSize: isPc ? "26px" : "17px",
      fontWeight: "700",
      fontVariantNumeric: "tabular-nums",
    });
    small.textContent = extra ? `${record} · ${extra}` : record;
    rest.style.display = "flex";
    if (REDUCED_MOTION) return;
    const steps = [
      { opacity: 0, transform: "translateY(10px)" },
      { opacity: 1, transform: "translateY(0)" },
    ];
    rest.animate(steps, { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)" });
  }

  /** 마지막 탑의 옷장 문: 열린 정도(1 열림..0 닫힘). null 이면 줄을 감춘다 */
  setDoor(open: number | null) {
    this.door.style.display = open === null ? "none" : "flex";
    if (open === null) return;
    const isWide = window.innerWidth > window.innerHeight;
    const isPc = isPcScreen(this.frame.root),
      shortTop = isPc ? "24vh" : "64px";
    // PC 화면에서는 닫혀 가는 옷장 바로 위에 크게 둔다
    this.door.style.zoom = isPc ? "1.5" : "1";
    this.door.style.left = isPc ? "56%" : "auto";
    this.door.style.right = isPc ? "auto" : "calc(env(safe-area-inset-right) + 12px)";
    this.door.style.top = isWide ? shortTop : "calc(env(safe-area-inset-top) + 124px)";
    this.doorLeft.style.transform = `scaleX(${open})`;
    this.doorLeft.style.background = open < 0.3 ? "#ff7a59" : LIME;
  }

  /** 손 시연: 손가락이 미는 그림을 되풀이한다 — 탑이 기운 반대쪽으로(left·right), 그다음에는 위로(up). null 이면 감춘다 */
  showDemo(kind: Demo | null) {
    if (kind === this.demoKind) return;
    this.demoKind = kind;
    this.demoMove?.cancel();
    this.demoMove = null;
    this.pressMove?.cancel();
    this.pressMove = null;
    this.demo.style.display = kind === null ? "none" : "flex";
    if (kind === null) return;
    // 조작하는 자리(손잡이 줄)에 둔다. 눕힌 화면은 아래가 좁다 — 손가락은 줄 위에, 글은 그 왼쪽 맨 아래 띠에 둔다
    // 살살 가라는 시연(down)만은 방해물이 다가오는 길(화면 아래쪽) 밖, 오른쪽 위(소리 단추 아래)에 둔다 — 다가오는 고양이·오리를 덮지 않는다
    const isLying = isLyingPhone(this.frame.root),
      isAside = kind === "down",
      isSplit = isLying && !isAside,
      isPc = isPcScreen(this.frame.root),
      upright = isPc ? "22px" : "calc(env(safe-area-inset-bottom) + 132px)",
      low = isLying ? "6px" : upright,
      high = isLying ? "64px" : "calc(env(safe-area-inset-top) + 76px)";
    const { style } = this.demo;
    style.left = isAside ? "auto" : "50%";
    style.right = isAside ? "calc(env(safe-area-inset-right) + 10px)" : "auto";
    const span = isPc ? 480 : 220;
    style.width = isAside ? "auto" : `${span}px`;
    style.marginLeft = isAside ? "0" : `${-span / 2}px`;
    style.bottom = isAside ? "auto" : low;
    style.top = isAside ? high : "auto";
    style.zoom = isPc ? String(PC_DEMO) : "1";
    // PC 화면에서는 위아래로 미는 시연을 몸 바로 옆에서 보인다 — 발치의 손잡이 줄을 덮지 않고 구석에도 가지 않는다
    if (isPc && (kind === "up" || isAside)) {
      const beside = `calc(50% + ${BESIDE.demo} / ${PC_DEMO})`;
      Object.assign(style, { left: beside, right: "auto", top: "36%", bottom: "auto" });
      Object.assign(style, { width: "auto", marginLeft: "0" });
    }
    this.hint.style.position = isSplit ? "absolute" : "static";
    this.hint.style.right = "calc(50% + 86px)";
    this.hint.style.bottom = "8px";
    this.frame.tip.style.left = isLying ? "76%" : "50%";
    // 위로 미는 그림에서는 글을 손가락 아래에 둔다(올라가는 손가락이 글을 덮지 않게)
    // PC 화면에서는 꾹 누르는 그림을 글 옆에 나란히 둔다 — 위로 쌓으면 발을 덮는다
    const isRow = isPc && kind === "hold",
      stacked = kind === "up" ? "column-reverse" : "column";
    this.demo.style.flexDirection = isRow ? "row" : stacked;
    this.demo.style.justifyContent = isRow ? "center" : "normal";
    this.demo.style.gap = isRow ? `${HOLD_SLIDE + 8}px` : "6px";
    this.hint.textContent = DEMO_HINT[kind];
    this.hint.style.display = DEMO_HINT[kind] ? "" : "none";
    const pushed = DEMO_MOVE[kind];
    this.finger.style.transform = REDUCED_MOTION ? pushed : "none";
    if (REDUCED_MOTION) return;
    const steps = [
      { transform: "translate(0, 0)", offset: 0 },
      { transform: pushed, offset: 0.45 },
      { transform: pushed, offset: 0.75 },
      { transform: "translate(0, 0)", offset: 1 },
    ];
    const isHold = kind === "hold",
      moves = isHold ? HOLD_STEPS : steps,
      duration = isHold ? 2600 : 1500;
    this.demoMove = this.finger.animate(moves, { duration, iterations: Infinity });
    // 손을 대기 전의 시연에서는 손가락이 닿는 순간 고리가 퍼지며 뜨고, 뗄 때 사라진다(댄 뒤의 시연은 늘 눌린 채다)
    if (isHold)
      this.pressMove = this.press.animate(PRESS_STEPS, { duration, iterations: Infinity });
  }

  /** 몇 번째 탑을 나르는 중인가(0부터). null 이면 수를 감춘다(목표 없이 놀 때) */
  setTrip(trip: number | null) {
    if (trip === null) return this.setTally(null);
    const next = trip + 1,
      nth = Math.min(TRIPS, next);
    this.setTally(`${nth}/${TRIPS}`);
  }

  /** 손이 미는 정도(-1..1)와 걷는 빠르기(0..1 — 손잡이가 위로 갈수록 빠르다). null 이면 손을 뗐다 */
  setPush(push: number | null, drive = 0.6) {
    this.track.style.opacity = push === null ? "0" : "0.9";
    if (push === null) return;
    // 눕힌 폰에서는 줄이 아바타의 발을 덮지 않게 맨 아래로 내린다
    const isLying = isLyingPhone(this.frame.root);
    this.track.style.bottom = isLying ? "26px" : "calc(env(safe-area-inset-bottom) + 96px)";
    // 눕힌 폰은 줄 아래가 좁다 — 손잡이가 화면 밖으로 나가지 않게 덜 움직인다
    const span = isLying ? 30 : 70,
      offset = push * TRACK,
      lift = (0.6 - drive) * span;
    this.knob.style.transform = `translate(${offset}px, ${lift}px)`;
  }
}
