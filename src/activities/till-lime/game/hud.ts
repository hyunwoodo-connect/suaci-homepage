import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

// 이 게임의 화면 표시: 공용 틀(GameFrame)에 라임 칸, 상자 흔들기 단추, 이어 합칠 때의 숫자를 더한다

/** 화면 표시가 알리는 것 */
export interface HudHandlers extends FrameHandlers {
  onShake(): void;
}

// 라임을 가로로 자른 조각
const SLICE =
  '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="12" cy="12" r="10.6" stroke-width="1.8"/><path d="M12 12V4.6M12 12v7.4M12 12l6.4-3.7M12 12l-6.4 3.7M12 12l6.4 3.7M12 12L5.6 8.3" stroke-width="1.6" stroke-linecap="round"/></svg>';
const FULL =
  '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><circle cx="12" cy="12" r="11.5" fill="currentColor"/><path d="M12 12V4.6M12 12v7.4M12 12l6.4-3.7M12 12l-6.4 3.7M12 12l6.4 3.7M12 12L5.6 8.3" stroke="LIME" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="12" r="8.7" fill="none" stroke="LIME" stroke-width="1.4"/></svg>'.replaceAll(
    "LIME",
    LIME,
  );
// 양옆으로 흔들리는 상자
const SHAKE_ICON =
  '<svg viewBox="3 4 26 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g transform="rotate(-9 16 16)"><path d="M9 9v14h14V9"/><circle cx="13.4" cy="19" r="2.4" fill="currentColor" stroke="none"/><circle cx="19" cy="18.4" r="3" fill="currentColor" stroke="none"/></g><path d="M4.6 12.5v7M27.6 11.5v7"/></svg>';

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  private readonly row: HTMLElement;
  private readonly slots: HTMLElement[] = [];
  private readonly tally: HTMLElement;
  private readonly button: HTMLButtonElement;
  private readonly dots: HTMLElement[] = [];
  /** 떠 있는 연쇄 숫자(늘 하나) */
  private chip: HTMLElement | null = null;

  /** count: 모을 라임의 수, shakes: 흔들 수 있는 수 */
  constructor(
    parent: HTMLElement,
    count: number,
    shakes: number,
    isMuted: boolean,
    on: HudHandlers,
  ) {
    this.frame = new GameFrame(parent, "끌어서 겨누고, 떼면 떨어져요", isMuted, on);
    const { pill, root, tip } = this.frame;
    // 좁은 폰에서 오른쪽 아래의 흔들기 단추와 겹치지 않게
    tip.style.bottom = "calc(100px + env(safe-area-inset-bottom))";
    this.row = document.createElement("div");
    style(this.row, { display: "flex", gap: "4px" });
    this.row.setAttribute("role", "status");
    for (let i = 0; i < count; i += 1) {
      const slot = add(this.row, "span", { display: "grid", width: "26px", height: "26px" });
      this.slots.push(slot);
    }
    this.tally = document.createElement("span");
    style(this.tally, { display: "none", fontSize: "15px", fontWeight: "700" });
    pill.prepend(this.row, this.tally);

    this.button = add(root, "button", {
      position: "absolute",
      right: "calc(14px + env(safe-area-inset-right))",
      bottom: "calc(24px + env(safe-area-inset-bottom))",
      width: "64px",
      height: "64px",
      padding: "0 0 11px",
      display: "grid",
      placeItems: "center",
      border: "0",
      borderRadius: "50%",
      background: LIME,
      color: INK,
      cursor: "pointer",
      pointerEvents: "auto",
      touchAction: "manipulation",
      transition: "opacity .2s",
    });
    this.button.type = "button";
    this.button.innerHTML = SHAKE_ICON;
    const dotRow = add(this.button, "span", {
      position: "absolute",
      bottom: "9px",
      left: "0",
      right: "0",
      display: "flex",
      justifyContent: "center",
      gap: "4px",
    });
    for (let i = 0; i < shakes; i += 1) {
      const dot = add(dotRow, "span", {
        width: "7px",
        height: "7px",
        boxSizing: "border-box",
        borderRadius: "50%",
        border: `1.5px solid ${INK}`,
      });
      this.dots.push(dot);
    }
    this.button.addEventListener("click", (e) => {
      // 마우스로 누른 단추에 초점이 남으면 다음 스페이스가 과일이 아니라 상자를 흔든다
      if (e.detail > 0) this.button.blur();
      on.onShake();
    });
  }

  /** 모은 라임 */
  setLimes(count: number) {
    this.slots.forEach((slot, i) => {
      const isFilled = i < count,
        wasFilled = slot.dataset.filled === "1";
      slot.dataset.filled = isFilled ? "1" : "0";
      slot.innerHTML = isFilled ? FULL : SLICE;
      slot.style.opacity = isFilled ? "1" : "0.55";
      if (isFilled && !wasFilled) this.popIn(slot);
    });
    const spoken = `라임 ${this.slots.length}개 가운데 ${count}개`;
    this.row.setAttribute("aria-label", spoken);
  }

  /** 라임 칸 대신 지금까지 만든 수를 적는다(계속 놀기). null 이면 칸으로 */
  setTally(count: number | null) {
    this.row.style.display = count === null ? "flex" : "none";
    this.tally.style.display = count === null ? "none" : "block";
    if (count === null) return;
    this.tally.textContent = `라임 ${count}개`;
    this.popIn(this.tally);
  }

  /** 낮고 넓은 화면에서는 판을 왼쪽으로 비켜 준다 — 가운데 두면 그네 탄 사람을 가린다 */
  stepAside(isLow: boolean) {
    const { pill } = this.frame;
    pill.style.left = isLow ? "calc(68px + env(safe-area-inset-left))" : "50%";
    pill.style.transform = isLow ? "none" : "translateX(-50%)";
  }

  /** 라임 칸의 가운데(화면 표시 기준 px) — 날아온 라임이 꽂히는 자리 */
  slotSpot(): { x: number; y: number } {
    const box = this.frame.pill.getBoundingClientRect(),
      home = this.frame.root.getBoundingClientRect();
    return { x: box.left - home.left + 36, y: box.top - home.top + box.height / 2 };
  }

  /** 남은 흔들기 */
  setShakes(left: number) {
    this.dots.forEach((dot, i) => {
      dot.style.background = i < left ? INK : "transparent";
    });
    const label = `상자 흔들기 ${left}번 남음`;
    this.button.setAttribute("aria-label", label);
    this.button.style.opacity = left > 0 ? "1" : "0.45";
  }

  /** 넘칠 듯하면 흔들기 단추가 들썩인다 */
  urgeShake() {
    if (REDUCED_MOTION || this.button.getAnimations().length > 0) return;
    this.button.animate(
      [
        { transform: "rotate(0)" },
        { transform: "rotate(-11deg) scale(1.08)" },
        { transform: "rotate(11deg) scale(1.08)" },
        { transform: "rotate(0)" },
      ],
      { duration: 320 },
    );
  }

  /** 이어 합친 수를 그 자리(px)에 띄운다 */
  showChain(chain: number, at: { x: number; y: number }) {
    const room = this.frame.root.clientWidth - 78,
      left = at.x - 33,
      inside = Math.max(12, left),
      x = Math.min(room, inside);
    const grown = 22 + chain * 3,
      size = Math.min(44, grown);
    this.chip?.remove();
    const chip = add(this.frame.root, "span", {
      position: "absolute",
      left: `${x}px`,
      top: `${at.y}px`,
      padding: "4px 13px 5px",
      borderRadius: "999px",
      background: INK,
      color: LIME,
      fontSize: `${size}px`,
      fontWeight: "800",
      letterSpacing: "-0.04em",
      lineHeight: "1",
    });
    this.chip = chip;
    chip.textContent = `×${chain}`;
    const rise = REDUCED_MOTION ? 0 : -54;
    const show = chip.animate(
      [
        { transform: "translateY(0) scale(.4)", opacity: 0 },
        { transform: `translateY(${rise * 0.4}px) scale(1.12)`, opacity: 1, offset: 0.2 },
        { transform: `translateY(${rise * 0.6}px) scale(1)`, opacity: 1, offset: 0.7 },
        { transform: `translateY(${rise}px) scale(.9)`, opacity: 0 },
      ],
      { duration: 820, easing: "ease-out" },
    );
    show.onfinish = () => chip.remove();
    show.oncancel = () => chip.remove();
  }

  /** 흔들기 단추를 감춘다(끝 화면으로 가는 동안) */
  showButton(isShown: boolean) {
    this.button.style.visibility = isShown ? "visible" : "hidden";
  }

  dispose() {
    this.frame.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private popIn(el: HTMLElement) {
    if (REDUCED_MOTION) return;
    el.animate(
      [
        { transform: "scale(1.9) rotate(-40deg)" },
        { transform: "scale(.88)" },
        { transform: "none" },
      ],
      { duration: 360, easing: "cubic-bezier(.3,1.4,.5,1)" },
    );
  }
}
