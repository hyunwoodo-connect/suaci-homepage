import { add, isPcScreen, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say } from "@/lib/game-words";
import { TOSS_IT_GOAL } from "../goal";

// 구겨서 던져의 화면 표시: 공용 틀(GameFrame)에 넣은 수와 연속 수, 통 위에 튀는 한마디, 새로 반려된 보고서의 이름표,
// 처음에 밀어 보라고 움직이는 손, 누른 자리의 고리를 더한다. 판정은 모르고 시키는 대로 보여 주기만 한다

/** 한마디가 떠 있는 시간·이름표가 떠 있는 시간(ms) */
const WORD_MS = 900,
  REPORT_MS = 1500;
/** 한마디의 글자 크기(px) · 이름표가 내려와 앉는 자리: 폰 · PC(위 판이 커서 더 아래) */
const WORD_SIZE = 20,
  WORD_SIZE_PC = 28,
  REPORT_TOP = "calc(72px + env(safe-area-inset-top))",
  REPORT_TOP_PC = "88px";
const BALL_ICON = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 2.5l4.2 1.6 3.6 3 .9 4.6-1.5 4.6-3.6 3.4-4.8 1.3-4.4-1.9-3-3.9-.4-4.9 2.3-4.3 3.9-2.6z" fill="${INK}"/><path d="M7.5 8.5l4 2.5 3.500-3M11.5 11l-1 5M11.5 11l5 2.5" fill="none" stroke="${LIME}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const HAND_ICON = `<svg viewBox="0 0 48 60" width="48" height="60" aria-hidden="true"><path d="M18 4c3 0 5 2 5 5v17l2-.5c2-2 6-1.5 7 1 2.5-1.500 6-.5 7 2 3-.5 5.5 1.5 5.5 5v10c0 9-6 15-15 15h-3c-6 0-9-3-12-8L7 37c-2-3.5 2.5-7 5.5-4l.5.5V9c0-3 2-5 5-5z" fill="${LIME}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/></svg>`;

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  private readonly root: HTMLElement;
  private readonly count: HTMLElement;
  private readonly streak: HTMLElement;
  private readonly words: HTMLElement[] = [];
  private readonly report: HTMLElement;
  private readonly reportName: HTMLElement;
  private readonly rejected: HTMLElement;
  private readonly hand: HTMLElement;
  private readonly anchor: HTMLElement;
  private readonly alert: HTMLElement;
  private wordAt = 0;
  private goal: number | null = 0;

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(
      parent,
      say({
        ko: "밀어서 겨누고 놓아요",
        en: "Drag to aim, let go to throw",
        ja: "スワイプで狙って離す",
      }),
      isMuted,
      on,
    );
    this.root = this.frame.root;
    const { pill } = this.frame;
    const icon = document.createElement("span");
    style(icon, { display: "grid", placeItems: "center" });
    icon.innerHTML = BALL_ICON;
    this.count = document.createElement("span");
    style(this.count, {
      fontSize: "17px",
      fontWeight: "700",
      fontVariantNumeric: "tabular-nums",
      letterSpacing: "-0.02em",
    });
    this.count.setAttribute("role", "status");
    this.streak = document.createElement("span");
    style(this.streak, {
      display: "none",
      padding: "3px 9px",
      borderRadius: "999px",
      background: INK,
      color: LIME,
      fontSize: "13px",
      fontWeight: "700",
    });
    pill.prepend(icon, this.count, this.streak);

    for (let i = 0; i < 4; i += 1) {
      const word = add(this.root, "div", {
        position: "absolute",
        left: "0",
        top: "0",
        display: "none",
        padding: "7px 14px",
        borderRadius: "999px",
        fontSize: `${WORD_SIZE}px`,
        fontWeight: "800",
        letterSpacing: "-0.03em",
        whiteSpace: "nowrap",
      });
      this.words.push(word);
    }

    this.report = add(this.root, "div", {
      position: "absolute",
      left: "50%",
      top: REPORT_TOP,
      display: "none",
      alignItems: "center",
      gap: "10px",
      padding: "10px 12px 10px 16px",
      borderRadius: "14px",
      background: INK,
      color: LIME,
      fontSize: "17px",
      fontWeight: "700",
      whiteSpace: "nowrap",
      transform: "translateX(-50%)",
    });
    this.reportName = add(this.report, "span", {});
    this.rejected = add(this.report, "span", {
      padding: "2px 7px",
      border: `2.5px solid ${LIME}`,
      borderRadius: "6px",
      fontSize: "15px",
      fontWeight: "800",
      transform: "rotate(-9deg)",
    });
    this.rejected.textContent = say({ ko: "반려", en: "REDO", ja: "却下" });

    this.anchor = add(this.root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      width: "44px",
      height: "44px",
      margin: "-22px 0 0 -22px",
      boxSizing: "border-box",
      display: "none",
      borderRadius: "50%",
      border: `2.5px solid ${LIME}`,
      outline: `1.5px solid ${INK}`,
      opacity: "0.85",
    });
    this.alert = add(this.root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      width: "26px",
      height: "26px",
      margin: "-30px 0 0 -13px",
      boxSizing: "border-box",
      display: "none",
      borderRadius: "50%",
      background: LIME,
      border: `2px solid ${INK}`,
      color: INK,
      font: "800 17px/22px system-ui, sans-serif",
      textAlign: "center",
    });
    this.alert.textContent = "!";
    this.alert.setAttribute("aria-hidden", "true");
    this.hand = add(this.root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      width: "48px",
      height: "60px",
      margin: "-6px 0 0 -18px",
      display: "none",
    });
    this.hand.innerHTML = HAND_ICON;
  }

  /** 목표(넣을 수). null 이면 끝없이 논다 */
  setGoal(goal: number | null) {
    this.goal = goal;
  }

  /** 넣은 수. hasChanged 면 숫자가 튄다 */
  setCount(made: number, hasChanged: boolean) {
    const { goal } = this;
    this.count.textContent = goal === null ? String(made) : `${made}/${goal}`;
    const spoken = `${say(TOSS_IT_GOAL.name)} ${this.count.textContent}`;
    this.count.setAttribute("aria-label", spoken);
    if (!hasChanged || REDUCED_MOTION) return;
    this.frame.pill.animate(
      [{ transform: "translateX(-50%) scale(1.22)" }, { transform: "translateX(-50%) scale(1)" }],
      { duration: 320, easing: "cubic-bezier(.2,1.6,.4,1)" },
    );
  }

  /** 연속으로 넣은 수(둘부터 보인다) */
  setStreak(combo: number) {
    this.streak.style.display = combo >= 2 ? "block" : "none";
    this.streak.textContent = `COMBO ×${combo}`;
  }

  /** 그 자리(px)에 한마디를 튀긴다. isGood: 골의 말(짙은 바탕) · 아니면 빗나간 말(라임 바탕) */
  say(text: string, at: { x: number; y: number }, isGood: boolean) {
    const word = this.words[this.wordAt];
    this.wordAt = (this.wordAt + 1) % this.words.length;
    word.textContent = text;
    // 화면 밖으로 잘리지 않게
    const size = isPcScreen(this.root) ? WORD_SIZE_PC : WORD_SIZE,
      half = text.length * size * 0.55 + 16,
      right = this.root.clientWidth - half - 8,
      left = half + 8,
      inside = Math.max(left, at.x),
      x = Math.min(right, inside),
      y = Math.max(96, at.y);
    style(word, {
      display: "block",
      fontSize: `${size}px`,
      background: isGood ? INK : LIME,
      color: isGood ? LIME : INK,
      border: isGood ? "0" : `2px solid ${INK}`,
      transform: `translate(${x}px, ${y}px) translate(-50%, -100%)`,
    });
    const from = `translate(${x}px, ${y + 12}px) translate(-50%, -100%)`,
      to = `translate(${x}px, ${y - 26}px) translate(-50%, -100%)`;
    if (!REDUCED_MOTION)
      word.animate(
        [
          { transform: `${from} scale(.4)`, opacity: 0 },
          { transform: `${word.style.transform} scale(1.15)`, opacity: 1, offset: 0.18 },
          { transform: `${word.style.transform} scale(1)`, opacity: 1, offset: 0.7 },
          { transform: `${to} scale(1)`, opacity: 0 },
        ],
        { duration: WORD_MS, easing: "ease-out" },
      );
    this.frame.after(WORD_MS - 20, () => {
      word.style.display = "none";
    });
  }

  /** 새로 반려된 보고서의 이름표: 이름이 내려오고 '반려' 도장이 쾅 */
  showReport(name: string) {
    this.reportName.textContent = name;
    const isPc = isPcScreen(this.root);
    style(this.report, {
      display: "flex",
      top: isPc ? REPORT_TOP_PC : REPORT_TOP,
      fontSize: isPc ? "22px" : "17px",
    });
    if (!REDUCED_MOTION) {
      this.report.animate(
        [
          { transform: "translateX(-50%) translateY(-30px)", opacity: 0 },
          { transform: "translateX(-50%)", opacity: 1 },
        ],
        { duration: 220, easing: "cubic-bezier(.2,1.4,.4,1)" },
      );
      this.rejected.animate(
        [
          { transform: "rotate(14deg) scale(3)", opacity: 0 },
          { transform: "rotate(14deg) scale(3)", opacity: 0, offset: 0.45 },
          { transform: "rotate(-9deg) scale(.9)", opacity: 1, offset: 0.8 },
          { transform: "rotate(-9deg) scale(1)", opacity: 1 },
        ],
        { duration: 520, easing: "ease-in" },
      );
    }
    this.frame.after(REPORT_MS, () => {
      this.report.style.display = "none";
    });
  }

  /** 밀어 보라는 손: at 자리(px)에. null 이면 거둔다 */
  showHand(at: { x: number; y: number } | null, fade = 1) {
    this.hand.style.display = at ? "block" : "none";
    if (!at) return;
    const opacity = String(fade);
    style(this.hand, { transform: `translate(${at.x}px, ${at.y}px)`, opacity });
  }

  /** 고양이 머리 위(px)의 "!" — 뛰어들 참인 동안 내내 떠 있다. null 이면 거둔다 */
  showAlert(at: { x: number; y: number } | null) {
    const wasShown = this.alert.style.display !== "none";
    this.alert.style.display = at ? "block" : "none";
    if (!at) return;
    this.alert.style.transform = `translate(${at.x}px, ${at.y}px)`;
    if (wasShown || REDUCED_MOTION) return;
    const scale = [{ scale: "0.3" }, { scale: "1.35" }, { scale: "1" }];
    this.alert.animate(scale, { duration: 260, easing: "ease-out" });
  }

  /** 누른 자리의 고리(여기서부터 민 만큼이 던지기다). null 이면 거둔다 */
  showAnchor(at: { x: number; y: number } | null) {
    this.anchor.style.display = at ? "block" : "none";
    if (at) this.anchor.style.transform = `translate(${at.x}px, ${at.y}px)`;
  }

  /** 끝 화면·한마디·이름표를 모두 거둔다(한 번 더, 계속 놀기) */
  clear() {
    this.frame.clear();
    for (const word of this.words) word.style.display = "none";
    this.alert.style.display = "none";
    this.report.style.display = "none";
    this.showHand(null);
    this.showAnchor(null);
  }

  /** 치운다 */
  dispose() {
    this.frame.dispose();
  }
}
