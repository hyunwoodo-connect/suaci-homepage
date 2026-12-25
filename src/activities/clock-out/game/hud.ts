import { INK, LIME, REDUCED_MOTION } from "./palette";

// 화면 표시(DOM): 위 가운데 도장 칸과 시계, 양쪽 위의 나가기·소리, 처음 한 번의 조작 안내, 층 사이에 닫혔다 열리는 엘리베이터 문,
// 쾅 찍히는 도장, 들켰을 때의 말풍선, 1층을 나서면 뜨는 끝 화면. 판정은 모르고 시키는 대로 보여 주기만 한다

/** 화면 표시가 알리는 것 */
interface HudHandlers {
  onLeave(): void;
  onMute(isMuted: boolean): void;
}

/** 문이 닫히고 열리는 시간·도장이 찍혀 있는 시간(ms) */
const DOOR_MS = REDUCED_MOTION ? 0 : 300,
  STAMP_MS = 620;

const LEAVE_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const SOUND_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M15.5 9a4 4 0 010 6M18 6.5a8 8 0 010 11"/></svg>';
const MUTED_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';

/** 화면 표시 */
export class Hud {
  private readonly root = document.createElement("div");
  private readonly slots: HTMLElement[] = [];
  private readonly slotRow: HTMLElement;
  private readonly depth: HTMLElement;
  private readonly clock: HTMLElement;
  private readonly tip: HTMLElement;
  private readonly bubble: HTMLElement;
  private readonly lift: HTMLElement;
  private readonly liftDoors: readonly [HTMLElement, HTMLElement];
  private readonly liftLabel: HTMLElement;
  private readonly stamp: HTMLElement;
  private readonly ending: HTMLElement;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();

  /** count: 모을 도장의 수 */
  constructor(parent: HTMLElement, count: number, isMuted: boolean, on: HudHandlers) {
    style(this.root, {
      position: "absolute",
      inset: "0",
      overflow: "hidden",
      pointerEvents: "none",
      color: INK,
    });

    const top = "calc(12px + env(safe-area-inset-top))";
    const pill = add(this.root, "div", {
      position: "absolute",
      top,
      left: "50%",
      transform: "translateX(-50%)",
      height: "44px",
      padding: "0 14px 0 10px",
      display: "flex",
      alignItems: "center",
      gap: "10px",
      borderRadius: "999px",
      background: LIME,
      whiteSpace: "nowrap",
    });
    this.slotRow = add(pill, "div", { display: "flex", gap: "4px" });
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
    this.depth = add(pill, "span", { display: "none", fontSize: "15px", fontWeight: "700" });
    this.clock = add(pill, "span", {
      minWidth: "34px",
      textAlign: "right",
      fontSize: "15px",
      fontWeight: "600",
      fontVariantNumeric: "tabular-nums",
    });

    const leave = this.addButton("left", LEAVE_ICON, "나가기");
    leave.addEventListener("click", () => on.onLeave());
    let muted = isMuted;
    const sound = this.addButton("right", SOUND_ICON, "소리");
    const showSound = () => {
      const pressed = String(!muted);
      sound.innerHTML = muted ? MUTED_ICON : SOUND_ICON;
      sound.setAttribute("aria-pressed", pressed);
    };
    showSound();
    sound.addEventListener("click", (e) => {
      // 마우스로 누른 단추에 초점이 남으면 다음 스페이스가 걷기가 아니라 소리를 누른다
      if (e.detail > 0) sound.blur();
      muted = !muted;
      showSound();
      on.onMute(muted);
    });

    this.tip = add(this.root, "p", {
      position: "absolute",
      left: "50%",
      bottom: "calc(44px + env(safe-area-inset-bottom))",
      transform: "translateX(-50%)",
      margin: "0",
      padding: "13px 20px",
      borderRadius: "999px",
      background: INK,
      color: LIME,
      fontSize: "17px",
      fontWeight: "600",
      whiteSpace: "nowrap",
      transition: "opacity .25s",
    });
    this.tip.textContent = "누르면 걷고, 떼면 숨어요";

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

    this.ending = add(this.root, "div", {
      position: "absolute",
      inset: "0",
      display: "none",
      flexDirection: "column",
      justifyContent: "center",
      pointerEvents: "auto",
      padding: "0 24px 8vh",
      background: LIME,
    });
    parent.append(this.root);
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
    this.clock.style.display = depth === null ? "block" : "none";
    if (depth !== null) this.depth.textContent = `지하 ${depth}층`;
  }

  /** 걸린 시간(초) */
  setClock(seconds: number) {
    const whole = Math.floor(seconds),
      spare = whole % 60,
      minutes = (whole - spare) / 60,
      rest = String(spare).padStart(2, "0");
    const text = `${minutes}:${rest}`;
    if (this.clock.textContent !== text) this.clock.textContent = text;
  }

  /** 조작 안내 */
  showTip(isShown: boolean) {
    this.tip.style.opacity = isShown ? "1" : "0";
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
    this.after(STAMP_MS, () => {
      this.stamp.style.display = "none";
      onDone();
    });
  }

  /** 엘리베이터 문이 닫히고(onClosed 에서 다음 층을 짓는다) 층 이름을 보였다가 열린다 */
  rideLift(label: string, onClosed: () => void, onOpened: () => void) {
    this.lift.style.display = "block";
    this.liftLabel.textContent = "";
    this.slideDoors(true);
    this.after(DOOR_MS + 40, () => {
      this.liftLabel.textContent = label;
      onClosed();
      this.after(420, () => {
        this.liftLabel.textContent = "";
        this.slideDoors(false);
        onOpened();
        this.after(DOOR_MS, () => {
          this.lift.style.display = "none";
        });
      });
    });
  }

  /** 끝 화면: 라임이 번지고 '퇴근할게요'. note 는 지금 시각에 맞는 말 */
  showEnding(note: string) {
    this.ending.replaceChildren();
    const time = add(this.ending, "div", { fontSize: "20px", fontWeight: "600" });
    time.textContent = note;
    const title = add(this.ending, "div", {
      marginTop: "8px",
      fontSize: "min(19vw, 120px)",
      fontWeight: "800",
      letterSpacing: "-0.07em",
      lineHeight: "1",
    });
    title.textContent = "퇴근할게요";
    this.ending.style.display = "flex";
    if (REDUCED_MOTION) return;
    this.ending.animate(
      [{ clipPath: "circle(0% at 50% 42%)" }, { clipPath: "circle(120% at 50% 42%)" }],
      { duration: 520, easing: "cubic-bezier(.6,0,.3,1)" },
    );
  }

  /** 끝 화면·말풍선·문을 모두 거둔다(한 번 더, 계속 놀기) */
  clear() {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    this.ending.style.display = "none";
    this.lift.style.display = "none";
    this.stamp.style.display = "none";
    this.sayWait(null);
  }

  /** 치운다 */
  dispose() {
    this.clear();
    this.root.remove();
  }

  /* ─── 내부 ─────────────────────────── */

  private after(ms: number, run: () => void) {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      run();
    }, ms);
    this.timers.add(timer);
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

  private addButton(side: "left" | "right", icon: string, label: string): HTMLButtonElement {
    const button = add(this.root, "button", {
      position: "absolute",
      top: "calc(12px + env(safe-area-inset-top))",
      [side]: "12px",
      width: "44px",
      height: "44px",
      padding: "0",
      display: "grid",
      placeItems: "center",
      border: "0",
      borderRadius: "50%",
      background: LIME,
      color: INK,
      cursor: "pointer",
      pointerEvents: "auto",
    });
    button.type = "button";
    button.setAttribute("aria-label", label);
    button.innerHTML = icon;
    return button;
  }
}

/* ─── 내부 ─────────────────────────── */

type Css = Partial<CSSStyleDeclaration>;

function style(el: HTMLElement, css: Css) {
  Object.assign(el.style, css);
}

function add<K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement,
  tag: K,
  css: Css,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  style(el, css);
  parent.append(el);
  return el;
}
