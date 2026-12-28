import { add } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Demo } from "./demo";
import { toScreen } from "./fit";
import { stride } from "./room";
import { COUNTDOWN_FROM, GOAL } from "./rules";

// 게임 위에 얹는 글자(두 색): 틀의 위 가운데 판에 먹은 먼지의 수, 묶음이 바뀔 때 뜨는 한 줄, 막바지에 크게 세는 남은 수.
// 한 줄과 남은 수는 방 아래(엄지 자리)에 뜬다 — 방 위에 얹으면 맨 윗줄의 먼지와 양말을 가린다.
// 끝 화면이 떠 있는 동안에는 그 아래쪽에 이번 판의 숫자(박음·양말·공)를 한 줄로 남긴다 — 다음 판에 줄일 것

/** 조작 안내 한 줄 */
const TIP = "쓱 밀면 그쪽으로 가요";
/** 방 아래에 뜨는 것들의 자리(세운 폰): 조작 안내가 있던 곳 */
const FOOT = "calc(44px + env(safe-area-inset-bottom))";
/** 눕힌 화면에서 한 줄이 뜨는 자리: 방 왼쪽 빈자리의 위 */
const SIDE_TOP = "calc(72px + env(safe-area-inset-top))";
/** 세운 폰에서 조작 안내의 자리: 맨 아래 — 그 위는 시연하는 손가락의 자리다 */
const TIP_FOOT = "calc(8px + env(safe-area-inset-bottom))";
/** 끝 화면 위에 얹는 것의 층 — 틀의 끝 화면(2)보다 위 */
const OVER_ENDING = "3";
/** 세운 폰에서 시연하는 손가락의 자리: 조작 안내 위 — 아래로 밀어도 안내 한 줄에 닿지 않게 띄운다 */
const FINGER_FOOT = "calc(64px + env(safe-area-inset-bottom))";
/** 시연하는 손 그림: 라임 동그라미의 지름과 손끝이 가는 반 길이(px) — walkies·toss-it 와 같은 그림이다 */
const FINGER = 104,
  REACH = 26;
/** 손 그림의 크기와 그 안의 손끝 자리(px) */
const HAND_WIDTH = 38,
  HAND_HEIGHT = 50,
  TIP_X = 17,
  TIP_Y = 4;
const HAND = `<svg viewBox="0 0 40 52" width="${HAND_WIDTH}" height="${HAND_HEIGHT}" fill="${INK}" stroke="${LIME}" stroke-width="2.5" stroke-linejoin="round" aria-hidden="true"><path d="M13 26V8a5 5 0 0 1 10 0v12h6a7 7 0 0 1 7 7v8a13 13 0 0 1-13 13h-3a13 13 0 0 1-11-6L3 33a4 4 0 0 1 6-5z"/></svg>`;
/** 손 뒤에 끌리는 선과 화살촉: 오른쪽으로 미는 모양으로 그려 두고 미는 쪽으로 돌린다. 선은 손이 간 만큼만 그어진다 */
const TRAIL_FROM = FINGER / 2 - REACH - 8,
  TRAIL_TO = FINGER / 2 + REACH + 14,
  TRAIL_MID = FINGER / 2;
const TRAIL = `<svg viewBox="0 0 ${FINGER} ${FINGER}" width="${FINGER}" height="${FINGER}" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path pathLength="1" stroke-dasharray="1" d="M${TRAIL_FROM} ${TRAIL_MID}L${TRAIL_TO} ${TRAIL_MID}"/><path d="M${TRAIL_TO - 11} ${TRAIL_MID - 11}L${TRAIL_TO} ${TRAIL_MID}l-11 11"/></svg>`;
/** 이보다 낮은 화면(눕힌 폰)에서는 손 그림이 오른쪽 아래 빈 바닥으로 비킨다(px) */
const LOW_SCREEN = 480;
/** 화면 밖의 먼지를 가리키는 표시의 크기와, 화면 가장자리에서 띄우는 틈(px): 위(틀의 단추)·아래(엄지 자리)·옆 */
const BEACON = 40,
  BEACON_TOP = 76,
  BEACON_FOOT = 132,
  BEACON_SIDE = 10;
const POINTER = `<svg viewBox="0 0 40 40" width="${BEACON}" height="${BEACON}" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="${INK}" stroke="${LIME}" stroke-width="3"/><path d="M15 11l11 9-11 9z" fill="${LIME}"/></svg>`;
/** 한 줄이 떠 있는 시간(ms) */
const LINE_MS = 1500;

/** 게임 위의 글자 */
export class Hud {
  readonly frame: GameFrame;
  private readonly count: HTMLElement;
  private readonly line: HTMLElement;
  private readonly left: HTMLElement;
  private readonly recap: HTMLElement;
  private readonly finger: HTMLElement;
  private readonly hand: HTMLElement;
  private readonly trail: HTMLElement;
  private readonly beacon: HTMLElement;
  private lineTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(parent, TIP, isMuted, on);
    this.count = document.createElement("span");
    Object.assign(this.count.style, {
      fontSize: "15px",
      fontWeight: "700",
      fontVariantNumeric: "tabular-nums",
      paddingLeft: "6px",
      display: "inline-block",
    });
    this.frame.pill.prepend(this.count);
    this.line = add(this.frame.root, "p", {
      position: "absolute",
      left: "50%",
      bottom: FOOT,
      transform: "translateX(-50%)",
      margin: "0",
      padding: "9px 16px",
      borderRadius: "999px",
      background: INK,
      color: LIME,
      fontSize: "16px",
      fontWeight: "700",
      whiteSpace: "nowrap",
      opacity: "0",
      transition: "opacity .2s",
    });
    this.left = add(this.frame.root, "p", {
      position: "absolute",
      left: "50%",
      bottom: "calc(20px + env(safe-area-inset-bottom))",
      transform: "translateX(-50%)",
      margin: "0",
      color: INK,
      fontSize: "76px",
      lineHeight: "1",
      fontWeight: "800",
      fontVariantNumeric: "tabular-nums",
      opacity: "0",
      pointerEvents: "none",
    });
    this.recap = add(this.frame.root, "p", {
      position: "absolute",
      left: "50%",
      bottom: FOOT,
      transform: "translateX(-50%)",
      zIndex: OVER_ENDING,
      margin: "0",
      padding: "9px 16px",
      borderRadius: "999px",
      background: INK,
      color: LIME,
      fontSize: "16px",
      fontWeight: "700",
      fontVariantNumeric: "tabular-nums",
      whiteSpace: "nowrap",
      display: "none",
    });
    this.finger = add(this.frame.root, "div", {
      position: "absolute",
      left: "50%",
      bottom: FINGER_FOOT,
      width: `${FINGER}px`,
      height: `${FINGER}px`,
      marginLeft: `${-FINGER / 2}px`,
      borderRadius: "50%",
      background: LIME,
      opacity: "0",
      pointerEvents: "none",
    });
    this.finger.setAttribute("aria-hidden", "true");
    this.trail = add(this.finger, "div", { position: "absolute", left: "0", top: "0" });
    this.trail.innerHTML = TRAIL;
    this.hand = add(this.finger, "div", {
      position: "absolute",
      left: `${FINGER / 2 - TIP_X}px`,
      top: `${FINGER / 2 - TIP_Y}px`,
      width: `${HAND_WIDTH}px`,
      height: `${HAND_HEIGHT}px`,
    });
    this.hand.innerHTML = HAND;
    this.beacon = add(this.frame.root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      width: `${BEACON}px`,
      height: `${BEACON}px`,
      opacity: "0",
      transition: "opacity .2s",
      pointerEvents: "none",
    });
    this.beacon.innerHTML = POINTER;
    this.beacon.setAttribute("aria-hidden", "true");
    // 위 가운데 판이 같은 수를 읽어 준다 — 큰 숫자는 눈으로만 본다
    this.left.setAttribute("aria-hidden", "true");
    this.setCount(0, true);
  }

  /** 먹은 먼지의 수. hasGoal 이 아니면(계속 놀 때) 수만 센다 */
  setCount(eaten: number, hasGoal: boolean) {
    const text = hasGoal ? `먼지 ${eaten}/${GOAL}` : `먼지 ${eaten}`;
    if (this.count.textContent === text) return;
    this.count.textContent = text;
    const remaining = GOAL - eaten,
      isClosing = hasGoal && remaining > 0 && remaining <= COUNTDOWN_FROM;
    const closing = isClosing ? remaining : null;
    this.countDown(closing);
    if (REDUCED_MOTION || eaten === 0) return;
    this.count.animate([{ transform: "scale(1.18)" }, { transform: "scale(1)" }], {
      duration: 160,
      easing: "ease-out",
    });
  }

  // 막바지: 남은 수를 크게 센다(줄어들 때마다 통 튄다). null 이면 내린다
  private countDown(remaining: number | null) {
    this.left.style.opacity = remaining === null ? "0" : "1";
    if (remaining === null) return;
    this.hush();
    this.left.textContent = String(remaining);
    if (REDUCED_MOTION) return;
    this.left.animate(
      [{ transform: "translateX(-50%) scale(1.5)" }, { transform: "translateX(-50%) scale(1)" }],
      { duration: 220, easing: "ease-out" },
    );
  }

  /**
   * 화면 밖에 있는 다음 먼지 쪽을 화면 가장자리에서 가리킨다. spot: 그 먼지의 화면 자리(px). 화면 안에 보이거나 null 이면 거둔다
   */
  pointTo(spot: { x: number; y: number } | null) {
    const { clientWidth: width, clientHeight: height } = this.frame.root,
      half = BEACON / 2,
      left = BEACON_SIDE + half,
      right = width - BEACON_SIDE - half,
      top = BEACON_TOP + half,
      bottom = height - BEACON_FOOT - half;
    const isInside =
      !spot || (spot.x >= left && spot.x <= right && spot.y >= top && spot.y <= bottom);
    if (isInside || right <= left || bottom <= top) {
      this.beacon.style.opacity = "0";
      return;
    }
    // 화면 가운데에서 그 먼지로 가는 곧은 길이 가장자리와 만나는 곳에 둔다
    const midX = width / 2,
      midY = (top + bottom) / 2,
      dx = spot.x - midX,
      dy = spot.y - midY,
      spanX = Math.abs(dx) / (right - midX),
      spanY = Math.abs(dy) / (bottom - midY),
      over = Math.max(spanX, spanY, 1),
      x = midX + dx / over - half,
      y = midY + dy / over - half,
      angle = Math.atan2(dy, dx);
    this.beacon.style.opacity = "0.92";
    this.beacon.style.transform = `translate(${x}px, ${y}px) rotate(${angle}rad)`;
  }

  /** 시연하는 손 그림: 엄지 자리의 라임 동그라미 안에서 손이 민 쪽으로 쓱 간다. demo 가 null 이면 거둔다 */
  showFinger(demo: Demo | null, isTurned: boolean) {
    if (!demo) {
      this.finger.style.opacity = "0";
      return;
    }
    const onScreen = toScreen(demo.pushed, isTurned),
      [dx, dy] = stride(onScreen),
      reach = (demo.slide * 2 - 1) * REACH,
      x = dx * reach,
      y = dy * reach;
    this.finger.style.opacity = "0.94";
    this.hand.style.opacity = String(demo.fade);
    this.hand.style.transform = `translate(${x}px, ${y}px)`;
    // 끌린 선은 손이 간 만큼 그어지고, 화살촉은 손이 다 갔을 때 찍힌다
    const [line, head] = this.trail.querySelectorAll("path"),
      angle = Math.atan2(dy, dx),
      undrawn = 1 - demo.slide,
      faded = demo.fade * 0.55,
      headShown = demo.slide > 0.85 ? "1" : "0";
    this.trail.style.opacity = `${faded}`;
    this.trail.style.transform = `rotate(${angle}rad)`;
    line.setAttribute("stroke-dashoffset", `${undrawn}`);
    head.setAttribute("opacity", headShown);
  }

  /** 한 줄을 잠깐 띄운다 */
  say(text: string) {
    if (this.lineTimer) clearTimeout(this.lineTimer);
    this.line.textContent = text;
    this.line.style.opacity = "1";
    this.lineTimer = setTimeout(() => this.hush(), LINE_MS);
  }

  /** 떠 있던 한 줄을 내린다 */
  hush() {
    if (this.lineTimer) clearTimeout(this.lineTimer);
    this.lineTimer = null;
    this.line.style.opacity = "0";
  }

  /** 끝 화면 아래쪽에 이번 판의 숫자 한 줄을 남긴다. null 이면 거둔다 */
  showRecap(text: string | null) {
    this.recap.style.display = text === null ? "none" : "block";
    if (text === null) return;
    this.recap.textContent = text;
    if (REDUCED_MOTION) return;
    this.recap.animate([{ opacity: "0" }, { opacity: "0" }, { opacity: "1" }], { duration: 700 });
  }

  /**
   * 눕힌 화면에서는 방이 화면 아래까지 온다 — 안내와 한 줄을 방 옆의 빈자리로 비킨다.
   * 세운 폰에서 안내는 시연하는 손가락 아래에 작게 놓인다
   */
  stepAside(isTurned: boolean) {
    // 눕힌 폰은 방이 화면 가운데를 다 쓴다 — 손 그림과 안내는 오른쪽 아래 빈 바닥으로 간다
    const isLow = !isTurned && this.frame.root.clientHeight < LOW_SCREEN,
      isAside = isTurned || isLow,
      fingerFoot = isLow ? "60px" : FINGER_FOOT;
    Object.assign(this.finger.style, {
      left: isAside ? "auto" : "50%",
      right: isAside ? "48px" : "auto",
      marginLeft: isAside ? "0" : `${-FINGER / 2}px`,
      bottom: isTurned ? "112px" : fingerFoot,
    });
    Object.assign(this.frame.tip.style, {
      left: isAside ? "auto" : "50%",
      right: isAside ? "12px" : "auto",
      bottom: isTurned ? "12px" : TIP_FOOT,
      transform: isAside ? "none" : "translateX(-50%)",
      maxWidth: isTurned ? "104px" : "none",
      padding: "8px 14px",
      fontSize: "14px",
      whiteSpace: isTurned ? "normal" : "nowrap",
      borderRadius: isTurned ? "20px" : "999px",
      textAlign: "center",
      wordBreak: "keep-all",
    });
    Object.assign(this.left.style, {
      left: isTurned ? "56px" : "50%",
      bottom: isTurned ? "64px" : "calc(20px + env(safe-area-inset-bottom))",
      fontSize: isTurned ? "56px" : "76px",
    });
    Object.assign(this.recap.style, {
      bottom: isTurned ? "12px" : FOOT,
    });
    Object.assign(this.line.style, {
      top: isTurned ? SIDE_TOP : "auto",
      bottom: isTurned ? "auto" : FOOT,
      left: isTurned ? "12px" : "50%",
      transform: isTurned ? "none" : "translateX(-50%)",
      maxWidth: isTurned ? "140px" : "none",
      whiteSpace: isTurned ? "normal" : "nowrap",
      borderRadius: isTurned ? "16px" : "999px",
      wordBreak: "keep-all",
    });
  }

  /** 치운다 */
  dispose() {
    this.hush();
    this.frame.dispose();
  }
}
