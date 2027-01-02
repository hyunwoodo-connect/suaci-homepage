import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Point } from "./view";
import { TIP } from "./words";

// 별 보러 갈래의 화면 표시: 공용 틀(GameFrame)에 그린 별자리의 수, 옆에서 건네는 한마디,
// 긋는 법을 보여 주는 손 모양, 손을 놓쳐 못 잡는 동안의 남은 시간 고리를 더한다

/** 한마디가 떠 있는 시간(ms) */
const SAY_MS = 1400;
/** 끊겨서 붙은 시간이 떠 있는 시간(ms)과 그 글자색 */
const PENALTY_MS = 1600,
  PENALTY_COLOR = "#c2261c";
/** 유성 게이지 막대의 길이(px)와 그 앞의 유성 그림 */
const GAUGE_WIDTH = 38;
const COMET_ICON = `<svg viewBox="0 0 20 14" width="18" height="13" aria-hidden="true"><path d="M1 12.500 10 6" stroke="${INK}" stroke-width="2.400" stroke-linecap="round" opacity=".45"/><path d="M3 7.500 9.500 3.500" stroke="${INK}" stroke-width="1.800" stroke-linecap="round" opacity=".3"/><path d="m14 .8 1.500 3 3.300.5-2.400 2.300.6 3.300-3-1.600-3 1.600.6-3.300L9.200 4.300l3.300-.5z" fill="${INK}"/></svg>`;
/** 고리의 지름(px) */
const RING_SIZE = 58;
/** 긋는 법을 보여 주는 손 그림(던져 버려와 같은 손): 크기와 검지 끝의 자리(px) */
const HAND = { w: 60, h: 75, tipX: 22, tipY: 5 };
const HAND_ICON = `<svg viewBox="0 0 48 60" width="${HAND.w}" height="${HAND.h}" aria-hidden="true"><path d="M18 4c3 0 5 2 5 5v17l2-.5c2-2 6-1.5 7 1 2.5-1.500 6-.5 7 2 3-.5 5.5 1.5 5.5 5v10c0 9-6 15-15 15h-3c-6 0-9-3-12-8L7 37c-2-3.5 2.5-7 5.5-4l.5.5V9c0-3 2-5 5-5z" fill="${LIME}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/></svg>`;
/** 한마디의 자리: 세로 화면은 앉은 사람의 머리 왼쪽(화면 높이의 이 비율만큼 아래에서 띄운다), 눕힌 화면은 왼쪽 위 */
const WORD_UP = 0.352,
  WORD_WIDE_TOP = 64,
  WORD_EDGE = 12;
/** PC 에서 한마디의 자리: 왼쪽에 앉은 사람의 머리 위(화면의 비율) */
const WORD_PC = { left: "5%", right: "auto", top: "auto", bottom: "53%" };

/** 누운 장면의 한 줄: 화면 아래에서 띄우는 높이(세로 화면 · 눕힌 화면, 화면 높이의 비율) — 돗자리 아래 빈 하늘에 앉힌다 */
const VERDICT_UP = 0.07,
  VERDICT_UP_WIDE = 0.025;

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  private readonly count: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly penalty: HTMLElement;
  private readonly word: HTMLElement;
  private readonly hand: HTMLElement;
  private readonly ring: HTMLElement;
  private readonly verdict: HTMLElement;
  private hush: ReturnType<typeof setTimeout> | null = null;
  private isTipOn = true;
  private isWide = false;
  private isPc = false;
  private done = "";
  private fade: ReturnType<typeof setTimeout> | null = null;

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(parent, TIP, isMuted, on);
    const { pill, root, tip } = this.frame;
    // 밤하늘 위라 안내는 라임 판에 짙은 글씨로 뒤집는다
    style(tip, { background: LIME, color: INK, maxWidth: "94vw", textAlign: "center" });
    this.count = document.createElement("span");
    style(this.count, { fontSize: "15px", fontWeight: "700", fontVariantNumeric: "tabular-nums" });
    this.count.setAttribute("role", "status");
    // 유성 게이지: 유성 그림이 붙은 작은 막대 — 다 차면 유성이 한 줄을 거저 잇는다
    const gauge = document.createElement("span");
    style(gauge, { display: "inline-flex", alignItems: "center", gap: "3px" });
    gauge.setAttribute("aria-hidden", "true");
    gauge.innerHTML = COMET_ICON;
    const track = add(gauge, "span", {
      display: "block",
      width: `${GAUGE_WIDTH}px`,
      height: "7px",
      borderRadius: "999px",
      background: "rgba(18, 24, 20, 0.22)",
      overflow: "hidden",
    });
    this.bar = add(track, "span", {
      display: "block",
      width: "0%",
      height: "100%",
      borderRadius: "999px",
      background: INK,
      transition: "width .18s",
    });
    pill.prepend(this.count, gauge);
    // 끊겨서 붙은 시간: 시계 옆에 잠깐 뜬다
    this.penalty = add(pill, "span", {
      fontSize: "15px",
      fontWeight: "800",
      color: PENALTY_COLOR,
      fontVariantNumeric: "tabular-nums",
      display: "none",
    });
    this.word = add(root, "p", {
      position: "absolute",
      margin: "0",
      padding: "10px 16px",
      borderRadius: "999px",
      background: LIME,
      color: INK,
      fontSize: "16px",
      fontWeight: "700",
      whiteSpace: "nowrap",
      opacity: "0",
      transition: "opacity .18s",
    });
    this.word.setAttribute("aria-live", "polite");
    this.hand = add(root, "div", {
      position: "absolute",
      left: `${-HAND.tipX}px`,
      top: `${-HAND.tipY}px`,
      width: `${HAND.w}px`,
      height: `${HAND.h}px`,
      transformOrigin: `${HAND.tipX}px ${HAND.tipY}px`,
      pointerEvents: "none",
      display: "none",
      willChange: "transform",
    });
    this.hand.innerHTML = HAND_ICON;
    this.ring = add(root, "div", {
      position: "absolute",
      left: `${-RING_SIZE / 2}px`,
      top: `${-RING_SIZE / 2}px`,
      width: `${RING_SIZE}px`,
      height: `${RING_SIZE}px`,
      borderRadius: "50%",
      display: "none",
      // 가운데를 뚫어 고리로 만든다
      mask: "radial-gradient(circle, transparent 56%, #000 58%)",
    });
    // 밤하늘 위에 바로 쓰는 글이라 라임 글씨에 남색 그림자를 깐다
    this.verdict = add(root, "div", {
      position: "absolute",
      left: "6vw",
      right: "6vw",
      textAlign: "center",
      color: LIME,
      textShadow: "0 2px 10px rgba(14, 18, 60, 0.9)",
      pointerEvents: "none",
      display: "none",
    });
    this.verdict.setAttribute("role", "status");
  }

  /** 누운 장면의 한 줄을 크게 띄운다: 이번 판을 말하는 줄과 그 아래 기록 */
  showVerdict(line: string, record: string) {
    this.verdict.replaceChildren();
    const big = add(this.verdict, "div", {
      fontSize: this.isPc ? "34px" : this.isWide ? "22px" : "clamp(22px, 6.6vw, 30px)",
      fontWeight: "800",
      letterSpacing: "-0.03em",
      lineHeight: "1.25",
      wordBreak: "keep-all",
      textWrap: "balance",
    });
    big.textContent = line;
    const small = add(this.verdict, "div", {
      marginTop: this.isWide ? "2px" : "8px",
      fontSize: this.isPc ? "22px" : "17px",
      fontWeight: "700",
      opacity: "0.86",
      fontVariantNumeric: "tabular-nums",
    });
    small.textContent = record;
    this.verdict.style.display = "block";
    if (REDUCED_MOTION) return;
    this.verdict.animate(
      [
        { opacity: "0", translate: "0 14px" },
        { opacity: "1", translate: "0 0" },
      ],
      { duration: 360, easing: "cubic-bezier(.2,.9,.3,1)" },
    );
  }

  private hideVerdict() {
    this.verdict.style.display = "none";
  }

  /** 그린 별자리의 수. goal 이 null 이면(계속 놀 때) 수만 보인다 */
  setDone(done: number, goal: number | null) {
    this.done = goal === null ? `★ ${done}` : `★ ${done}/${goal}`;
    this.write();
  }

  /** 유성 게이지: full 가운데 filled 만큼 찼다 */
  setGauge(filled: number, full: number) {
    const ratio = (filled / full) * 100;
    this.bar.style.width = `${Math.round(ratio)}%`;
  }

  /** 끊겨서 기록에 시간이 붙었다: 시계 옆에 잠깐 띄운다 */
  showPenalty(text: string) {
    if (this.fade) clearTimeout(this.fade);
    this.penalty.textContent = text;
    this.penalty.style.display = "block";
    if (!REDUCED_MOTION)
      this.penalty.animate([{ scale: "1.7" }, { scale: "1" }], {
        duration: 260,
        easing: "ease-out",
      });
    this.fade = setTimeout(() => this.hidePenalty(), PENALTY_MS);
  }

  private hidePenalty() {
    if (this.fade) clearTimeout(this.fade);
    this.fade = null;
    this.penalty.style.display = "none";
  }

  private write() {
    this.count.textContent = this.done;
  }

  /** 화면 크기에 맞춰 한마디와 시작 안내의 자리를 잡는다 — 사람을 덮지 않는 한 자리를 같이 쓴다 */
  layout(width: number, height: number, isPc: boolean) {
    const isWide = width > height,
      lifted = height * WORD_UP,
      up = Math.round(lifted),
      spot = isWide
        ? { left: `${WORD_EDGE}px`, right: "auto", top: `${WORD_WIDE_TOP}px`, bottom: "auto" }
        : { left: `${WORD_EDGE}px`, right: "auto", top: "auto", bottom: `${up}px` };
    const wordSpot = isPc && isWide ? WORD_PC : spot;
    style(this.word, wordSpot);
    this.word.style.fontSize = isPc ? "22px" : "16px";
    style(this.frame.tip, { ...spot, transform: "none" });
    this.isWide = isWide;
    this.isPc = isPc;
    const rise = isWide ? VERDICT_UP_WIDE : VERDICT_UP,
      raised = height * rise,
      lift = Math.round(raised);
    this.verdict.style.bottom = `${lift}px`;
  }

  /** 시작 안내를 보이거나 거둔다 */
  showTip(isShown: boolean) {
    this.isTipOn = isShown;
    this.frame.showTip(isShown);
    if (isShown) this.quiet();
  }

  /** 한마디를 잠깐 띄운다(시작 안내가 떠 있는 동안에는 안 띄운다 — 말은 늘 하나만) */
  say(text: string) {
    if (this.isTipOn) return;
    if (this.hush) clearTimeout(this.hush);
    this.word.textContent = text;
    this.word.style.opacity = "1";
    if (!REDUCED_MOTION)
      this.word.animate([{ scale: "0.8" }, { scale: "1.06", offset: 0.6 }, { scale: "1" }], {
        duration: 220,
        easing: "ease-out",
      });
    this.hush = setTimeout(() => this.quiet(), SAY_MS);
  }

  /** 한마디를 거둔다 */
  quiet() {
    if (this.hush) clearTimeout(this.hush);
    this.hush = null;
    this.word.style.opacity = "0";
  }

  /** 긋는 법을 보여 주는 손 모양: at 자리(px)에, 늘 누른 모양으로. null 이면 거둔다 */
  showHand(at: Point | null) {
    this.hand.style.display = at ? "block" : "none";
    if (!at) return;
    this.hand.style.transform = `translate(${at.x}px, ${at.y}px) scale(0.9)`;
  }

  /** 손을 놓쳐 못 잡는 동안: at 자리(px)에 남은 시간(left: 1 → 0)의 고리. null 이면 거둔다 */
  showStun(at: Point | null, left = 0) {
    this.ring.style.display = at ? "block" : "none";
    if (!at) return;
    const degrees = left * 360,
      turn = Math.round(degrees);
    style(this.ring, {
      transform: `translate(${at.x}px, ${at.y}px)`,
      background: `conic-gradient(${LIME} ${turn}deg, ${INK} ${turn}deg)`,
    });
  }

  /** 끝 화면·한마디·손 모양을 모두 거둔다(한 번 더, 계속 놀기) */
  clear() {
    this.frame.clear();
    this.quiet();
    this.hidePenalty();
    this.hideVerdict();
    this.showHand(null);
    this.showStun(null);
  }

  /** 치운다 */
  dispose() {
    this.quiet();
    this.hidePenalty();
    this.frame.dispose();
  }
}
