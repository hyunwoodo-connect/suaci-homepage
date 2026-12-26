import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import { HandCue } from "./hand";
import type { Advice } from "./hint";
import { timeText } from "./record";

// 퇴근할게요의 화면 표시: 공용 틀(GameFrame)에 도장 칸, 층 사이에 닫혔다 열리는 엘리베이터 문, 쾅 찍히는 도장,
// 들켰을 때의 말풍선, 조작을 보여 주는 손 그림, 아슬아슬했을 때 튀는 글자와 속도선, 끝 화면의 기록 한 줄을 더한다.
// 판정은 모르고 시키는 대로 보여 주기만 한다

/** 문이 닫히고 열리는 시간·층 이름이 떠 있는 시간(ms) */
const DOOR_MS = REDUCED_MOTION ? 0 : 260,
  LABEL_MS = 340;
/** 도장이 찍혀 있는 시간(ms): 여느 도장 · 마지막 도장 */
const STAMP_MS = 520,
  LAST_STAMP_MS = 900;
/** 속도선의 수 */
const RUSH_LINES = 14;

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  private readonly root: HTMLElement;
  private readonly slots: HTMLElement[] = [];
  private readonly slotRow: HTMLElement;
  private readonly depth: HTMLElement;
  private readonly bubble: HTMLElement;
  private readonly lift: HTMLElement;
  private readonly liftDoors: readonly [HTMLElement, HTMLElement];
  private readonly liftLabel: HTMLElement;
  private readonly stamp: HTMLElement;
  private readonly stampRing: HTMLElement;
  private readonly time: HTMLElement;
  private readonly hand: HandCue;
  private readonly rush: HTMLElement;
  private readonly record: HTMLElement;
  private stamped = 0;
  private timeShown = "";
  private isRushing = false;

  /** count: 모을 도장의 수 */
  constructor(parent: HTMLElement, count: number, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(parent, "누르면 걷고, 떼면 숨어요", isMuted, on);
    this.root = this.frame.root;
    const { pill } = this.frame;
    this.slotRow = document.createElement("div");
    style(this.slotRow, { display: "flex", gap: "4px" });
    this.slotRow.setAttribute("role", "status");
    for (let i = 0; i < count; i += 1) {
      const slot = add(this.slotRow, "span", {
        width: "24px",
        height: "24px",
        boxSizing: "border-box",
        borderRadius: "50%",
        border: `1.5px dashed ${INK}`,
        display: "grid",
        placeItems: "center",
        fontSize: "9px",
        fontWeight: "700",
        letterSpacing: "-0.04em",
      });
      this.slots.push(slot);
    }
    this.depth = document.createElement("span");
    style(this.depth, { display: "none", fontSize: "15px", fontWeight: "700" });
    pill.prepend(this.slotRow, this.depth);
    // 순위는 소수 한 자리까지 가린다 — 틀의 시계(분:초) 대신 같은 자리에 초를 적는다
    this.frame.setClock(null);
    this.time = add(pill, "span", {
      minWidth: "52px",
      textAlign: "right",
      fontSize: "15px",
      fontWeight: "700",
      fontVariantNumeric: "tabular-nums",
    });
    this.rush = this.addRush();
    this.hand = new HandCue(this.root);

    this.bubble = add(this.root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      display: "none",
      padding: "9px 15px",
      borderRadius: "18px 18px 18px 4px",
      background: INK,
      color: LIME,
      fontSize: "19px",
      fontWeight: "700",
      whiteSpace: "nowrap",
    });
    this.bubble.textContent = "잠깐만!";

    this.lift = add(this.root, "div", { position: "absolute", inset: "0", display: "none" });
    this.liftDoors = [this.addLiftDoor("left"), this.addLiftDoor("right")];
    this.liftLabel = add(this.lift, "div", {
      position: "absolute",
      inset: "0",
      display: "grid",
      placeItems: "center",
      fontSize: "min(52vw, 300px)",
      fontWeight: "700",
      letterSpacing: "-0.06em",
      lineHeight: "1",
    });

    this.stamp = add(this.root, "div", {
      position: "absolute",
      left: "50%",
      top: "25%",
      width: "184px",
      height: "184px",
      margin: "-92px 0 0 -92px",
      boxSizing: "border-box",
      display: "none",
      placeItems: "center",
      borderRadius: "50%",
      border: `9px solid ${INK}`,
      outline: `3px solid ${INK}`,
      outlineOffset: "-20px",
      background: LIME,
      fontSize: "58px",
      fontWeight: "800",
      letterSpacing: "-0.06em",
      transform: "rotate(-12deg)",
    });
    this.stamp.textContent = "퇴근";
    this.stampRing = add(this.root, "div", {
      position: "absolute",
      left: "50%",
      top: "25%",
      width: "184px",
      height: "184px",
      margin: "-92px 0 0 -92px",
      boxSizing: "border-box",
      display: "none",
      borderRadius: "50%",
      border: `10px solid ${LIME}`,
    });
    this.record = add(this.root, "div", {
      position: "absolute",
      left: "24px",
      zIndex: "2",
      display: "none",
      padding: "10px 16px",
      borderRadius: "999px",
      background: INK,
      color: LIME,
      fontSize: "17px",
      fontWeight: "700",
      whiteSpace: "nowrap",
    });
  }

  /** 걸린 시간(초). null 이면 감춘다(목표 없이 계속 놀 때) */
  setTime(seconds: number | null) {
    this.time.style.display = seconds === null ? "none" : "block";
    if (seconds === null) return;
    const text = timeText(seconds);
    if (text === this.timeShown) return;
    this.timeShown = text;
    this.time.textContent = text;
  }

  /** 손 그림: 지금 손이 할 일. null 이면 감춘다. isLoud: 손이 그와 다르게 하고 있다. feet: 걷는 사람의 발(px) */
  showHand(advice: Advice | null, isLoud: boolean, feet?: { x: number; y: number }) {
    if (feet) this.hand.place(feet);
    this.hand.show(advice, isLoud);
  }

  /** 아슬아슬했다: 그 자리(px)에 글자가 튄다 */
  pop(at: { x: number; y: number }, text: string) {
    const word = add(this.root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      padding: "7px 14px",
      borderRadius: "999px",
      background: INK,
      color: LIME,
      fontSize: "22px",
      fontWeight: "800",
      letterSpacing: "-0.04em",
      whiteSpace: "nowrap",
    });
    word.textContent = text;
    const half = word.offsetWidth / 2,
      right = this.root.clientWidth - half - 8,
      left = half + 8,
      inside = Math.max(left, at.x),
      x = Math.min(right, inside) - half,
      y = Math.max(70, at.y);
    const place = `translate(${x}px, ${y}px)`;
    const rise = REDUCED_MOTION ? 0 : 46;
    const flight = word.animate(
      [
        { transform: `${place} rotate(-7deg) scale(.3)`, opacity: 0 },
        { transform: `${place} rotate(-7deg) scale(1.18)`, opacity: 1, offset: 0.16 },
        { transform: `${place} rotate(-7deg) scale(1)`, opacity: 1, offset: 0.3 },
        {
          transform: `${place} translateY(${-rise * 0.7}px) rotate(-7deg)`,
          opacity: 1,
          offset: 0.8,
        },
        { transform: `${place} translateY(${-rise}px) rotate(-7deg)`, opacity: 0 },
      ],
      { duration: 900, easing: "ease-out" },
    );
    flight.onfinish = () => word.remove();
    flight.oncancel = () => word.remove();
  }

  /** 빨리 걷는 동안 화면 가장자리에 속도선이 흐른다 */
  setRush(isOn: boolean) {
    if (isOn === this.isRushing) return;
    this.isRushing = isOn;
    this.rush.style.opacity = isOn ? "1" : "0";
  }

  /** 끝 화면의 큰 글자(titleLength 자) 아래에 기록 한 줄. isNew: 신기록 */
  showRecord(text: string, titleLength: number, isNew: boolean) {
    // 끝 화면은 note(24px)·틈(8px)·큰 글자를 화면 높이의 46% 에 가운데로 둔다 — 그 바로 아래에 놓는다
    const perLetter = 96 / titleLength,
      size = Math.min(26, perLetter) / 2;
    style(this.record, {
      display: "block",
      top: `calc(46% + 16px + min(${size}vw, 60px) + 16px)`,
    });
    this.record.textContent = text;
    if (REDUCED_MOTION) return;
    const settle = isNew ? "rotate(-4deg)" : "rotate(0deg)";
    this.record.style.transform = settle;
    this.record.animate(
      [
        { transform: `${settle} scale(.2)`, opacity: 0 },
        { transform: `${settle} scale(1.2)`, opacity: 1, offset: 0.6 },
        { transform: `${settle} scale(1)`, opacity: 1 },
      ],
      { duration: 420, delay: 380, fill: "backwards", easing: "ease-out" },
    );
  }

  /** 찍은 도장 수 */
  setStamps(count: number) {
    const fresh = count > this.stamped ? this.slots[count - 1] : null;
    this.stamped = count;
    if (fresh && !REDUCED_MOTION)
      fresh.animate(
        [
          { transform: "rotate(-12deg) scale(2.4)" },
          { transform: "rotate(-12deg) scale(.85)", offset: 0.6 },
          { transform: "rotate(-12deg) scale(1)" },
        ],
        { duration: 320, easing: "ease-out" },
      );
    this.slots.forEach((slot, i) => {
      const isStamped = i < count;
      slot.textContent = isStamped ? "퇴근" : "";
      style(slot, {
        background: isStamped ? INK : "transparent",
        color: isStamped ? LIME : INK,
        borderStyle: isStamped ? "solid" : "dashed",
        transform: isStamped ? "rotate(-12deg)" : "none",
      });
    });
    const spoken = `퇴근 도장 ${this.slots.length}개 가운데 ${count}개`;
    this.slotRow.setAttribute("aria-label", spoken);
  }

  /** 도장 칸 대신 지하 층을 적는다(계속 놀기). null 이면 도장 칸으로 */
  setDepth(depth: number | null) {
    this.slotRow.style.display = depth === null ? "flex" : "none";
    this.depth.style.display = depth === null ? "none" : "block";
    if (depth !== null) this.depth.textContent = `지하 ${depth}층`;
  }

  /** 들켰을 때의 말풍선을 그 자리(px)에. null 이면 숨긴다 */
  sayWait(at: { x: number; y: number } | null) {
    if (!at) {
      this.bubble.style.display = "none";
      return;
    }
    // 화면 밖으로 잘리지 않게(말풍선 폭 100px 남짓)
    const right = this.root.clientWidth - 112,
      above = at.y - 46;
    const inside = Math.max(12, at.x),
      x = Math.min(right, inside),
      y = Math.max(76, above);
    const isFresh = this.bubble.style.display === "none";
    style(this.bubble, { display: "block", translate: `${x}px ${y}px` });
    if (!isFresh || REDUCED_MOTION) return;
    this.bubble.animate(
      [
        { transform: "scale(.2) rotate(-10deg)" },
        { transform: "scale(1.25)" },
        { transform: "none" },
      ],
      { duration: 240, easing: "ease-out" },
    );
  }

  /** 도장을 쾅 찍고, 위의 칸으로 보낸 뒤 onDone. isLast: 마지막 도장은 더 크게, 테두리가 번지며 오래 */
  slam(isLast: boolean, onDone: () => void) {
    const size = isLast ? 1.4 : 1,
      rest = `rotate(-12deg) scale(${size})`;
    style(this.stamp, { display: "grid", transform: rest });
    if (!REDUCED_MOTION) {
      this.stamp.animate(
        [
          { transform: `rotate(8deg) scale(${size * 2.6})`, opacity: 0 },
          { transform: `rotate(-12deg) scale(${size * 0.9})`, opacity: 1, offset: 0.7 },
          { transform: rest, opacity: 1 },
        ],
        { duration: isLast ? 260 : 190, easing: "cubic-bezier(.5,0,.9,.4)" },
      );
      if (isLast) this.ringOut();
    }
    const ms = isLast ? LAST_STAMP_MS : STAMP_MS;
    this.frame.after(ms, () => {
      this.stamp.style.display = "none";
      onDone();
    });
  }

  /** 엘리베이터 문이 닫히고(onClosed 에서 다음 층을 짓는다) 층 이름을 보였다가 열린다 */
  rideLift(label: string, onClosed: () => void, onOpened: () => void) {
    this.lift.style.display = "block";
    this.liftLabel.textContent = "";
    this.slideDoors(true);
    this.frame.after(DOOR_MS + 40, () => {
      this.liftLabel.textContent = label;
      // 층 숫자가 위에서 굴러 내려온다(내려가는 엘리베이터)
      if (!REDUCED_MOTION)
        this.liftLabel.animate(
          [
            { transform: "translateY(-55%)", opacity: 0 },
            { transform: "translateY(4%)", opacity: 1, offset: 0.7 },
            { transform: "none", opacity: 1 },
          ],
          { duration: 220, easing: "ease-out" },
        );
      onClosed();
      this.frame.after(LABEL_MS, () => {
        this.liftLabel.textContent = "";
        this.slideDoors(false);
        onOpened();
        this.frame.after(DOOR_MS, () => {
          this.lift.style.display = "none";
        });
      });
    });
  }

  /** 끝 화면·말풍선·문을 모두 거둔다(한 번 더, 계속 놀기) */
  clear() {
    this.frame.clear();
    this.lift.style.display = "none";
    this.stamp.style.display = "none";
    this.stampRing.style.display = "none";
    this.record.style.display = "none";
    this.hand.show(null, false);
    this.setRush(false);
    this.sayWait(null);
  }

  /** 치운다 */
  dispose() {
    this.frame.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 마지막 도장: 라임 테두리가 두 번 번져 나간다
  private ringOut() {
    this.stampRing.style.display = "block";
    const wave = this.stampRing.animate(
      [
        { transform: "scale(1)", opacity: 1 },
        { transform: "scale(4.2)", opacity: 0 },
      ],
      { duration: 460, iterations: 2, easing: "ease-out" },
    );
    wave.onfinish = () => {
      this.stampRing.style.display = "none";
    };
  }

  // 속도선: 양쪽 가장자리에서 아래로 흐르는 짧은 줄들(걷는 사람은 화면 위쪽으로 간다)
  private addRush(): HTMLElement {
    const rush = add(this.root, "div", {
      position: "absolute",
      inset: "0",
      opacity: "0",
      transition: "opacity .15s",
    });
    for (let i = 0; i < RUSH_LINES; i += 1) {
      const isLeft = i % 2 === 0,
        pair = i / 2,
        step = Math.floor(pair),
        inset = 2.5 + step * 3.6,
        height = 70 + ((i * 37) % 80);
      const line = add(rush, "span", {
        position: "absolute",
        top: "0",
        [isLeft ? "left" : "right"]: `${inset}%`,
        width: "5px",
        height: `${height}px`,
        borderRadius: "3px",
        background: INK,
        opacity: REDUCED_MOTION ? "0" : "0.6",
      });
      if (REDUCED_MOTION) continue;
      line.animate([{ transform: "translateY(-180px)" }, { transform: "translateY(105vh)" }], {
        duration: 380 + ((i * 53) % 220),
        delay: -i * 90,
        iterations: Infinity,
      });
    }
    return rush;
  }

  private slideDoors(isClosing: boolean) {
    this.liftDoors.forEach((door, i) => {
      const away = `translateX(${i === 0 ? -101 : 101}%)`;
      const from = isClosing ? away : "none",
        to = isClosing ? "none" : away;
      door.style.transform = to;
      door.animate([{ transform: from }, { transform: to }], {
        duration: DOOR_MS,
        easing: "cubic-bezier(.5,0,.2,1)",
      });
    });
  }

  private addLiftDoor(side: "left" | "right"): HTMLElement {
    const seam = side === "left" ? "borderRight" : "borderLeft";
    const door = add(this.lift, "div", {
      position: "absolute",
      top: "0",
      bottom: "0",
      width: "50%",
      boxSizing: "border-box",
      background: LIME,
      [side]: "0",
      [seam]: `1.5px solid ${INK}`,
    });
    return door;
  }
}
