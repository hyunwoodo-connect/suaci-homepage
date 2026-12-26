import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Demo } from "./demo";
import type { RecordLine } from "./record";

// 월요일 건너뛰기의 화면 표시: 공용 틀(GameFrame)에 주말 네 칸과, 그 순간의 한마디, 조작을 보여 주는 손, 끝 화면의 기록을 더한다.
// 판정은 모르고 시키는 대로 보여 주기만 한다

/** 한마디가 떠 있는 시간(ms) */
const WORD_MS = 900,
  LINE_MS = 1500;

/** 손 그림의 크기(px)와, 손끝 둘레에 차오르는 고리의 길이 */
const HAND_SIZE = 104,
  RING_LENGTH = 2 * Math.PI * 15;
/** 손 그림: 검지를 편 손과, 누르는 동안 차오르는 고리. 두 색으로만 그린다 */
const HAND_PICTURE = `<svg viewBox="0 0 84 84" width="${HAND_SIZE}" height="${HAND_SIZE}" fill="none">
<circle cx="34" cy="20" r="15" stroke="${INK}" stroke-opacity=".25" stroke-width="5"/>
<circle data-ring cx="34" cy="20" r="15" stroke="${INK}" stroke-width="5" stroke-linecap="round"
 stroke-dasharray="${RING_LENGTH}" stroke-dashoffset="${RING_LENGTH}" transform="rotate(-90 34 20)"/>
<g data-finger><path d="M34 14a6.5 6.5 0 0 1 6.5 6.5V40l15.3 3.2a8 8 0 0 1 6.3 8.9l-2 13.4A12 12 0 0 1 48.2 76H38.6
a12 12 0 0 1-9.5-4.7L17.6 56.5a5.6 5.6 0 0 1 8.3-7.4l1.6 1.6V20.5A6.5 6.5 0 0 1 34 14Z"
 fill="${INK}" stroke="${LIME}" stroke-width="3.5" stroke-linejoin="round"/></g></svg>`;

/** 낮은 화면(누운 폰): 가운데 아래의 안내와 손이 선 칸을 덮지 않게 자리를 옮긴다 */
const LOW_SCREEN = "(max-height: 520px)";

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  private readonly slots: HTMLElement[] = [];
  private readonly slotRow: HTMLElement;
  private readonly week: HTMLElement;
  private readonly word: HTMLElement;
  private readonly hand: HTMLElement;
  private readonly finger: SVGElement | null;
  private readonly ring: SVGElement | null;
  /** 공용 끝 화면의 판 — 기록 한 줄을 그 안에 더한다 */
  private readonly ending: Element | null;
  private readonly lowScreen = typeof matchMedia === "function" ? matchMedia(LOW_SCREEN) : null;
  private wordTimer: ReturnType<typeof setTimeout> | null = null;

  /** count: 모을 주말의 수 */
  constructor(parent: HTMLElement, count: number, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(parent, "꾹 누르고, 떼면 뛰어요", isMuted, on);
    this.ending = this.frame.root.lastElementChild;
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
    this.hand = add(this.frame.root, "div", {
      position: "absolute",
      width: `${HAND_SIZE}px`,
      height: `${HAND_SIZE}px`,
      marginLeft: `${-HAND_SIZE / 2}px`,
      display: "none",
    });
    this.hand.setAttribute("aria-hidden", "true");
    this.hand.innerHTML = HAND_PICTURE;
    this.finger = this.hand.querySelector<SVGElement>("[data-finger]");
    this.ring = this.hand.querySelector<SVGElement>("[data-ring]");
    this.lowScreen?.addEventListener("change", this.arrange);
    this.arrange();
  }

  /** 조작을 보여 주는 손: 누르면 내려앉고 고리가 차오르다, 떼면 올라온다. null 이면 감춘다. full: 다 차는 시간(초) */
  showHand(demo: Demo | null, full = 1) {
    this.hand.style.display = demo ? "block" : "none";
    if (!demo || !this.finger || !this.ring) return;
    const filled = demo.isDown ? demo.hold / full : 0,
      left = RING_LENGTH * (1 - Math.min(1, filled));
    this.ring.style.strokeDashoffset = `${left}`;
    this.finger.style.transform = demo.isDown ? "translate(0, 0)" : "translate(9px, 20px)";
    this.finger.style.transition = "transform .1s";
  }

  /** 끝 화면: 이번 기록을 크게, 그 아래 한 줄과 큰 글 */
  showEnding(record: RecordLine, note: string, title: string) {
    this.frame.showEnding(note, title);
    if (!this.ending) return;
    const row = document.createElement("div");
    style(row, { display: "flex", alignItems: "center", gap: "10px", marginBottom: "14px" });
    const time = add(row, "span", {
      fontSize: "44px",
      fontWeight: "800",
      letterSpacing: "-0.04em",
      lineHeight: "1",
      fontVariantNumeric: "tabular-nums",
    });
    time.textContent = record.time;
    const remark = add(row, "span", {
      padding: "7px 12px",
      borderRadius: "999px",
      border: `1.5px solid ${INK}`,
      background: record.isNewBest ? INK : "transparent",
      color: record.isNewBest ? LIME : INK,
      fontSize: "15px",
      fontWeight: "700",
      whiteSpace: "nowrap",
    });
    remark.textContent = record.remark;
    this.ending.prepend(row);
    if (!record.isNewBest || REDUCED_MOTION) return;
    remark.animate(
      [{ transform: "scale(.4) rotate(-10deg)" }, { transform: "scale(1) rotate(0)" }],
      { duration: 460, delay: 380, fill: "backwards", easing: "cubic-bezier(.2,1.6,.4,1)" },
    );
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
    this.showHand(null);
  }

  /** 치운다 */
  dispose() {
    this.hush();
    this.lowScreen?.removeEventListener("change", this.arrange);
    this.frame.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 세로 화면에서는 안내 위 가운데에 손, 낮은 화면에서는 안내를 바닥에 붙이고 손을 그 오른쪽에
  private readonly arrange = () => {
    const isLow = this.lowScreen?.matches ?? false;
    const inset = "env(safe-area-inset-bottom)";
    this.frame.tip.style.bottom = isLow ? `calc(10px + ${inset})` : `calc(44px + ${inset})`;
    style(this.hand, {
      left: isLow ? "calc(50% + 170px)" : "50%",
      bottom: isLow ? `calc(4px + ${inset})` : `calc(112px + ${inset})`,
    });
  };

  private hush() {
    if (this.wordTimer) clearTimeout(this.wordTimer);
    this.wordTimer = null;
    this.word.style.display = "none";
  }
}
