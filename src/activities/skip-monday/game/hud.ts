import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

// 월요일 건너뛰기의 화면 표시: 공용 틀(GameFrame)에 주말 네 칸과, 그 순간의 한마디를 더한다. 판정은 모르고 시키는 대로 보여 주기만 한다

/** 한마디가 떠 있는 시간(ms) */
const WORD_MS = 900,
  LINE_MS = 1500;

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  private readonly slots: HTMLElement[] = [];
  private readonly slotRow: HTMLElement;
  private readonly week: HTMLElement;
  private readonly word: HTMLElement;
  private wordTimer: ReturnType<typeof setTimeout> | null = null;

  /** count: 모을 주말의 수 */
  constructor(parent: HTMLElement, count: number, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(parent, "꾹 누르고, 떼면 뛰어요", isMuted, on);
    this.slotRow = document.createElement("div");
    style(this.slotRow, { display: "flex", gap: "4px" });
    this.slotRow.setAttribute("role", "status");
    for (let i = 0; i < count; i += 1) {
      const slot = add(this.slotRow, "span", {
        width: "22px",
        height: "24px",
        boxSizing: "border-box",
        borderRadius: "4px",
        border: `1.5px dashed ${INK}`,
        display: "grid",
        placeItems: "center",
        fontSize: "12px",
        fontWeight: "800",
        lineHeight: "1",
      });
      this.slots.push(slot);
    }
    this.week = document.createElement("span");
    style(this.week, { display: "none", fontSize: "15px", fontWeight: "700", paddingLeft: "4px" });
    this.frame.pill.prepend(this.slotRow, this.week);
    this.word = add(this.frame.root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      display: "none",
      padding: "8px 16px",
      borderRadius: "999px",
      background: INK,
      color: LIME,
      fontWeight: "800",
      letterSpacing: "-0.03em",
      whiteSpace: "nowrap",
    });
  }

  /** 닿은 주말의 수. 막 닿은 칸은 통 튄다 */
  setWeekends(count: number) {
    this.slots.forEach((slot, i) => {
      const isReached = i < count;
      const wasReached = slot.textContent !== "";
      slot.textContent = isReached ? "일" : "";
      style(slot, {
        background: isReached ? INK : "transparent",
        color: isReached ? LIME : INK,
        borderStyle: isReached ? "solid" : "dashed",
      });
      if (!isReached || wasReached || REDUCED_MOTION) return;
      slot.animate(
        [{ transform: "scale(1.9) rotate(-14deg)" }, { transform: "scale(1) rotate(0)" }],
        { duration: 420, easing: "cubic-bezier(.2,1.6,.4,1)" },
      );
    });
    const spoken = `주말 ${this.slots.length}번 가운데 ${count}번`;
    this.slotRow.setAttribute("aria-label", spoken);
  }

  /** 주말 칸 대신 몇 주째인지 적는다(계속 놀기). null 이면 주말 칸으로 */
  setWeek(week: number | null) {
    this.slotRow.style.display = week === null ? "flex" : "none";
    this.week.style.display = week === null ? "none" : "block";
    if (week !== null) this.week.textContent = `${week}주째`;
  }

  /** 그 자리(px) 위에 한마디를 띄운다. isLine: 긴 말(조금 작고 오래) */
  say(text: string, at: { x: number; y: number }, isLine = false) {
    const { word } = this;
    word.textContent = text;
    const fontSize = isLine ? "19px" : "26px";
    style(word, { display: "block", fontSize });
    // 화면 밖으로 잘리지 않게, 위의 판과 겹치지 않게
    const { clientWidth: width } = this.frame.root;
    const half = word.offsetWidth / 2,
      leftmost = half + 12,
      rightmost = width - half - 12;
    const inside = Math.max(leftmost, at.x),
      x = Math.min(rightmost, inside) - half,
      above = at.y - word.offsetHeight,
      y = Math.max(72, above);
    word.style.transform = `translate(${x}px, ${y}px)`;
    const still = `translate(${x}px, ${y}px)`,
      small = `${still} scale(.5)`,
      raised = `translate(${x}px, ${y - 14}px)`;
    const duration = isLine ? LINE_MS : WORD_MS;
    if (!REDUCED_MOTION)
      word.animate(
        [
          { transform: small, opacity: 0 },
          { transform: `${still} scale(1.1)`, opacity: 1, offset: 0.12 },
          { transform: still, opacity: 1, offset: 0.22 },
          { transform: raised, opacity: 1, offset: 0.85 },
          { transform: raised, opacity: 0 },
        ],
        { duration },
      );
    this.hush();
    word.style.display = "block";
    this.wordTimer = setTimeout(() => this.hush(), duration);
  }

  /** 끝 화면과 한마디를 거둔다(한 번 더, 계속 놀기) */
  clear() {
    this.frame.clear();
    this.hush();
  }

  /** 치운다 */
  dispose() {
    this.hush();
    this.frame.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private hush() {
    if (this.wordTimer) clearTimeout(this.wordTimer);
    this.wordTimer = null;
    this.word.style.display = "none";
  }
}
