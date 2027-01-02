import { say } from "@/lib/game-words";
import type { Css } from "./dom";
import { add, style, isPcScreen } from "./dom";
import { INK, LIME, REDUCED_MOTION } from "./theme";

/** 나가기·소리 단추를 읽어 주는 이름 */
export const EXIT_LABEL = say({ ko: "나가기", en: "Exit", ja: "出る" }),
  SOUND_LABEL = say({ ko: "소리", en: "Sound", ja: "サウンド" });

// 모든 게임이 똑같이 얹는 화면 표시(DOM): 왼쪽 위 나가기·오른쪽 위 소리, 위 가운데 판(목표의 수·시계),
// 아래 조작 안내 한 줄, 깬 뒤의 끝 화면. 게임만의 표시는 root 에 더한다

/** 화면 표시가 알리는 것 */
export interface FrameHandlers {
  onLeave(): void;
  onMute(isMuted: boolean): void;
}

const LEAVE_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const SOUND_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M15.5 9a4 4 0 010 6M18 6.5a8 8 0 010 11"/></svg>';
const MUTED_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';

/** 모든 게임이 같이 쓰는 화면 표시 */
export class GameFrame {
  /** 화면을 덮는 판(누름은 통과한다) */
  readonly root: HTMLElement;
  /** 위 가운데 라임 판 — 게임이 목표의 수를 여기 앞쪽에 넣는다(prepend) */
  readonly pill: HTMLElement;
  private readonly clock: HTMLElement;
  /** 조작 안내 한 줄 — 아래에 단추를 둔 게임은 자리를 올린다. 넓은 화면의 크기와 자리는 globals.css 의 .game-tip 이 정한다 */
  readonly tip: HTMLElement;
  /** 끝 화면(글 세 줄) — 그 위에 그림을 이어 얹는 게임은 글의 자리를 좁힌다 */
  readonly ending: HTMLElement;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();

  /** tip: 조작 안내 한 줄 */
  constructor(parent: HTMLElement, tip: string, isMuted: boolean, on: FrameHandlers) {
    this.root = document.createElement("div");
    style(this.root, {
      position: "absolute",
      inset: "0",
      overflow: "hidden",
      pointerEvents: "none",
      color: INK,
    });
    this.pill = add(this.root, "div", {
      position: "absolute",
      top: "calc(12px + env(safe-area-inset-top))",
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
    this.pill.className = "game-pill";
    this.clock = add(this.pill, "span", {
      minWidth: "34px",
      textAlign: "right",
      fontSize: "15px",
      fontWeight: "600",
      fontVariantNumeric: "tabular-nums",
    });
    this.addButtons(isMuted, on);

    this.tip = add(this.root, "p", {
      position: "absolute",
      left: "50%",
      // 눕힌 폰에서는 놀이판을 덮지 않게 바닥에 붙는다
      bottom: "calc(min(44px, 5dvh) + env(safe-area-inset-bottom))",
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
    this.tip.textContent = tip;
    this.tip.className = "game-tip";

    this.ending = add(this.root, "div", {
      position: "absolute",
      inset: "0",
      zIndex: "2",
      display: "none",
      flexDirection: "column",
      justifyContent: "center",
      pointerEvents: "auto",
      padding: "0 24px 8vh",
      background: LIME,
    });
    parent.append(this.root);
  }

  /** 걸린 시간(초). null 이면 시계를 감춘다(목표 없이 계속 놀 때). 소수 한 자리까지 보인다(기록을 다투므로) */
  setClock(seconds: number | null) {
    this.clock.style.display = seconds === null ? "none" : "block";
    if (seconds === null) return;
    const text = preciseClockText(seconds);
    if (this.clock.textContent !== text) this.clock.textContent = text;
  }

  /** 조작 안내를 보이고 감춘다 */
  showTip(isShown: boolean) {
    this.tip.style.opacity = isShown ? "1" : "0";
  }

  /** 끝 화면: 라임이 (화면 높이의 fromY% 에서) 번지고 note 한 줄과 큰 글 title. extra 는 그 아래 한 줄(기록 비교 등) */
  showEnding(note: string, title: string, fromY = 42, extra = "") {
    this.ending.replaceChildren();
    // PC 에서는 왼쪽 끝에 작게 붙지 않게 가운데에 크게 띄운다
    const isPc = isPcScreen(this.root),
      noteSize = isPc ? "30px" : "20px",
      most = isPc ? 220 : 120;
    style(this.ending, {
      alignItems: isPc ? "center" : "stretch",
      textAlign: isPc ? "center" : "left",
    });
    const small = add(this.ending, "div", { fontSize: noteSize, fontWeight: "600" });
    small.textContent = note;
    const perLetter = 96 / title.length,
      size = Math.min(26, perLetter);
    const big = add(this.ending, "div", {
      marginTop: "8px",
      fontSize: `min(${size}vw, ${most}px)`,
      fontWeight: "800",
      letterSpacing: "-0.07em",
      lineHeight: "1",
      whiteSpace: "nowrap",
    });
    big.textContent = title;
    if (extra) {
      const under = add(this.ending, "div", {
        marginTop: "16px",
        fontSize: noteSize,
        fontWeight: "600",
        fontVariantNumeric: "tabular-nums",
      });
      under.textContent = extra;
    }
    this.ending.style.display = "flex";
    if (REDUCED_MOTION) return;
    const closed = `circle(0% at 50% ${fromY}%)`,
      open = `circle(125% at 50% ${fromY}%)`;
    this.ending.animate([{ clipPath: closed }, { clipPath: open }], {
      duration: 520,
      easing: "cubic-bezier(.6,0,.3,1)",
    });
  }

  /** ms 뒤에 run — clear·dispose 하면 부르지 않는다 */
  after(ms: number, run: () => void) {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      run();
    }, ms);
    this.timers.add(timer);
  }

  /** 끝 화면과 기다리던 일을 거둔다(한 번 더, 계속 놀기) */
  clear() {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    this.ending.style.display = "none";
  }

  /** 치운다 */
  dispose() {
    this.clear();
    this.root.remove();
  }

  /* ─── 내부 ─────────────────────────── */

  private addButtons(isMuted: boolean, on: FrameHandlers) {
    const leave = this.addButton({ left: "12px" }, EXIT_LABEL);
    leave.innerHTML = LEAVE_ICON;
    leave.addEventListener("click", () => on.onLeave());
    let muted = isMuted;
    const sound = this.addButton({ right: "12px" }, SOUND_LABEL);
    const showSound = () => {
      const pressed = String(!muted);
      sound.innerHTML = muted ? MUTED_ICON : SOUND_ICON;
      sound.setAttribute("aria-pressed", pressed);
    };
    showSound();
    sound.addEventListener("click", (e) => {
      // 마우스로 누른 단추에 초점이 남으면 다음 스페이스가 게임이 아니라 소리를 누른다
      if (e.detail > 0) sound.blur();
      muted = !muted;
      showSound();
      on.onMute(muted);
    });
  }

  private addButton(side: Css, label: string): HTMLButtonElement {
    const button = add(this.root, "button", {
      ...side,
      position: "absolute",
      // 끝 화면에서도 나갈 수 있게 그 위에 둔다
      zIndex: "3",
      top: "calc(12px + env(safe-area-inset-top))",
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
    button.className = "game-corner";
    button.setAttribute("aria-label", label);
    return button;
  }
}

/** 초 → 분:초(예: 73.4 → 1:13) */
export function clockText(seconds: number): string {
  const whole = Math.floor(seconds),
    spare = whole % 60,
    minutes = (whole - spare) / 60,
    rest = String(spare).padStart(2, "0");
  return `${minutes}:${rest}`;
}

/** 걸린 밀리초 → 기록(초, 소수 한 자리). 버린다 — 시계(preciseClockText)·결과 화면(recordText)과 같은 쪽이라 0.1초도 어긋나 보이지 않는다 */
export function recordSeconds(elapsedMs: number): number {
  // 1e-6: 49400 / 100 이 493.99999… 로 나오는 소수 오차
  const scaled = elapsedMs / 100 + 1e-6,
    tenths = Math.floor(scaled);
  return tenths / 10;
}

/** 초 → 분:초.소수 한 자리(예: 73.46 → 1:13.4) — 버린다(시계가 기록보다 앞서 보이지 않게) */
export function preciseClockText(seconds: number): string {
  const scaled = seconds * 10,
    tenths = Math.floor(scaled) % 10;
  return `${clockText(seconds)}.${tenths}`;
}
