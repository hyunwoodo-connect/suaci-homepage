import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

// 퇴근할게요의 화면 표시: 공용 틀(GameFrame)에 도장 칸, 층 사이에 닫혔다 열리는 엘리베이터 문, 쾅 찍히는 도장,
// 들켰을 때의 말풍선을 더한다. 판정은 모르고 시키는 대로 보여 주기만 한다

/** 문이 닫히고 열리는 시간·도장이 찍혀 있는 시간(ms) */
const DOOR_MS = REDUCED_MOTION ? 0 : 300,
  STAMP_MS = 620;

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
  }

  /** 찍은 도장 수 */
  setStamps(count: number) {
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
    style(this.bubble, { display: "block", transform: `translate(${x}px, ${y}px)` });
  }

  /** 도장을 쾅 찍고, 위의 칸으로 보낸 뒤 onDone */
  slam(onDone: () => void) {
    this.stamp.style.display = "grid";
    if (!REDUCED_MOTION)
      this.stamp.animate(
        [
          { transform: "rotate(8deg) scale(2.6)", opacity: 0 },
          { transform: "rotate(-12deg) scale(.92)", opacity: 1, offset: 0.7 },
          { transform: "rotate(-12deg) scale(1)", opacity: 1 },
        ],
        { duration: 190, easing: "cubic-bezier(.5,0,.9,.4)" },
      );
    this.frame.after(STAMP_MS, () => {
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
      onClosed();
      this.frame.after(420, () => {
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
    this.sayWait(null);
  }

  /** 치운다 */
  dispose() {
    this.frame.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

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
