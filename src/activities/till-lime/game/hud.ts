import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say } from "@/lib/game-words";

import { TILL_LIME_GOAL } from "../goal";
import { FRUITS } from "./fruits";
import { AWNING_CREAM, JUICE } from "./palette";

// 이 게임의 화면 표시: 공용 틀(GameFrame)에 라임 칸, 상자 흔들기 단추, 이어 합칠 때의 숫자,
// 글 없이 배우게 하는 세 가지(끌다 떼는 손·과일이 자라는 차례·손이 비는 동안의 고리)를 더한다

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

// 끌다 떼는 손(검지를 편 손)
const HAND =
  '<svg viewBox="0 0 40 48" width="44" height="53" aria-hidden="true"><path d="M15 3.5a3.6 3.6 0 0 1 7.2 0V20l9.3 2.2a5.4 5.4 0 0 1 4.1 6.1l-1.7 10.2a8 8 0 0 1-7.9 6.7h-7.3a8 8 0 0 1-6.3-3.1L4.2 31.5a3.3 3.3 0 0 1 5.1-4.2l5.7 5.2Z" fill="INK" stroke="CREAM" stroke-width="2.4" stroke-linejoin="round"/></svg>'
    .replace("INK", INK)
    .replace("CREAM", AWNING_CREAM);
/** 손이 비는 동안의 고리: 둘레(px)와 그림. 색을 칠한 호가 줄어든다 */
const WAIT_ROUND = 94.2;
const WAIT_RING =
  '<svg viewBox="0 0 40 40" width="40" height="40" fill="none" stroke-width="6" aria-hidden="true"><circle cx="20" cy="20" r="15" stroke="INK" opacity=".35"/><circle data-arc cx="20" cy="20" r="15" stroke="CREAM" stroke-linecap="round" stroke-dasharray="94.2" transform="rotate(-90 20 20)"/></svg>'
    .replace("INK", INK)
    .replace("CREAM", AWNING_CREAM);
/** 차례의 점 크기(px): 가장 작은 과일과 라임 */
const STEP_SMALL = 12,
  STEP_LARGE = 26;
/** 과일의 차례가 놓이는 자리: 판 바로 아래 · PC 는 판의 오른쪽(판의 가운데에서 잰다) */
const LADDER_TOP = "calc(64px + env(safe-area-inset-top))",
  LADDER_PC = { left: "calc(50% + 116px)", top: "17px" };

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
  private readonly ladder: HTMLElement;
  private readonly steps: HTMLElement[] = [];
  private readonly demo: HTMLElement;
  private readonly wait: HTMLElement;

  /** count: 모을 라임의 수, shakes: 흔들 수 있는 수 */
  constructor(
    parent: HTMLElement,
    count: number,
    shakes: number,
    isMuted: boolean,
    on: HudHandlers,
  ) {
    this.frame = new GameFrame(
      parent,
      say({
        ko: "끌어서 겨누고, 같은 과일 위에 놓아요",
        en: "Drag to aim, drop on a match",
        ja: "ドラッグで狙って、同じ果物に落とす",
      }),
      isMuted,
      on,
    );
    const { pill, root, tip } = this.frame;
    // 세운 폰: 상자와 팻말 사이(흔들기 단추와도 겹치지 않는다). 눕힌 폰: 상자를 덮지 않게 바닥
    const isLying = window.innerWidth > window.innerHeight,
      rise = isLying ? "8px" : "116px";
    tip.style.bottom = `calc(${rise} + env(safe-area-inset-bottom))`;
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
    this.button.className = "game-corner";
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
    this.ladder = this.addLadder(root);
    this.demo = this.addDemo(root);
    this.wait = add(root, "span", {
      position: "absolute",
      left: "0",
      top: "0",
      width: "40px",
      height: "40px",
      margin: "-20px 0 0 -20px",
      opacity: "0",
    });
    this.wait.innerHTML = WAIT_RING;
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
    const spoken = `${say(TILL_LIME_GOAL.name)} ${count}/${this.slots.length}`;
    this.row.setAttribute("aria-label", spoken);
  }

  /** 라임 칸 대신 지금까지 만든 수를 적는다(계속 놀기). null 이면 칸으로 */
  setTally(count: number | null) {
    this.row.style.display = count === null ? "flex" : "none";
    this.tally.style.display = count === null ? "none" : "block";
    if (count === null) return;
    this.tally.textContent = `${say(TILL_LIME_GOAL.name)} ${count}`;
    this.popIn(this.tally);
  }

  /** 낮고 넓은 화면에서는 판을 왼쪽으로 비켜 준다 — 가운데 두면 그네 탄 사람을 가린다.
   * PC 에서는 과일의 차례가 커진 판 밑에 깔리지 않게 판의 오른쪽에 나란히 선다 */
  stepAside(isLow: boolean, isPc: boolean) {
    const { pill } = this.frame;
    pill.style.left = isLow ? "calc(68px + env(safe-area-inset-left))" : "50%";
    pill.style.transform = isLow ? "none" : "translateX(-50%)";
    this.ladder.style.left = isPc ? LADDER_PC.left : pill.style.left;
    this.ladder.style.top = isPc ? LADDER_PC.top : LADDER_TOP;
    this.ladder.style.transform = isPc ? "none" : pill.style.transform;
  }

  /** 과일이 자라는 차례에서 지금까지 만든 가장 큰 것(tier)까지 불을 켠다 */
  setReached(tier: number) {
    this.steps.forEach((step, i) => {
      const isTop = i === tier,
        wasTop = step.dataset.top === "1";
      step.dataset.top = isTop ? "1" : "0";
      step.style.opacity = i <= tier ? "1" : "0.6";
      step.style.boxShadow = isTop ? `0 0 0 2.5px ${AWNING_CREAM}` : "none";
      if (isTop && !wasTop && tier > 0) this.popIn(step);
    });
  }

  /** 끌다 떼는 손 시연을 보이고 감춘다 */
  showDemo(isShown: boolean) {
    this.demo.style.opacity = isShown ? "1" : "0";
  }

  /** 손이 비는 동안(빗맞힌 뒤·쏟은 뒤) 그 자리(px)에 줄어드는 고리. left 는 남은 비율(0..1), 0 이면 감춘다 */
  showWait(at: { x: number; y: number }, left: number) {
    this.wait.style.opacity = left > 0 ? "1" : "0";
    if (left <= 0) return;
    const spent = WAIT_ROUND * (1 - left),
      arc = this.wait.querySelector<SVGCircleElement>("[data-arc]");
    this.wait.style.transform = `translate(${at.x}px, ${at.y}px)`;
    const offset = spent.toFixed(1);
    arc?.setAttribute("stroke-dashoffset", offset);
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
    const label = say(
      {
        ko: "상자 흔들기, {left}번 남음",
        en: "Shake the box ({left} left)",
        ja: "箱をゆらす（残り{left}回）",
      },
      { left },
    );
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

  // 가장 작은 과일에서 라임까지: 과즙 색의 점이 차례로 커진다
  private addLadder(root: HTMLElement): HTMLElement {
    const ladder = add(root, "div", {
      position: "absolute",
      top: LADDER_TOP,
      left: "50%",
      transform: "translateX(-50%)",
      height: "34px",
      padding: "0 11px",
      display: "flex",
      alignItems: "center",
      gap: "6px",
      borderRadius: "999px",
      background: "rgba(31,36,25,.5)",
    });
    ladder.className = "game-pill";
    ladder.setAttribute("aria-hidden", "true");
    const last = FRUITS.length - 1;
    FRUITS.forEach((_, i) => {
      const grown = STEP_SMALL + ((STEP_LARGE - STEP_SMALL) * i) / last,
        size = `${Math.round(grown)}px`;
      const step = add(ladder, "span", {
        width: size,
        height: size,
        borderRadius: "50%",
        background: JUICE[i],
        transition: "opacity .2s",
      });
      this.steps.push(step);
    });
    return ladder;
  }

  // 손이 옆으로 끌다가 떼는 시연(되풀이). 움직임을 줄이는 기기에서는 화살표 위에 멈춰 있다
  private addDemo(root: HTMLElement): HTMLElement {
    const demo = add(root, "div", {
      position: "absolute",
      left: "50%",
      bottom: "calc(168px + env(safe-area-inset-bottom))",
      width: "170px",
      height: "64px",
      marginLeft: "-85px",
      transition: "opacity .25s",
    });
    demo.setAttribute("aria-hidden", "true");
    add(demo, "span", {
      position: "absolute",
      left: "0",
      right: "0",
      top: "4px",
      height: "6px",
      borderRadius: "3px",
      background: AWNING_CREAM,
      opacity: "0.75",
    });
    const hand = add(demo, "span", { position: "absolute", left: "63px", top: "0" });
    hand.innerHTML = HAND;
    if (REDUCED_MOTION) return demo;
    hand.animate(
      [
        { transform: "translate(-62px, 0) scale(.92)", opacity: 1 },
        { transform: "translate(62px, 0) scale(.92)", opacity: 1, offset: 0.36 },
        { transform: "translate(18px, 0) scale(.92)", opacity: 1, offset: 0.62 },
        { transform: "translate(18px, 0) scale(.92)", opacity: 1, offset: 0.7 },
        { transform: "translate(18px, 16px) scale(1.12)", opacity: 0.35, offset: 0.82 },
        { transform: "translate(18px, 16px) scale(1.12)", opacity: 0, offset: 0.92 },
        { transform: "translate(-62px, 0) scale(.92)", opacity: 0 },
      ],
      { duration: 2300, iterations: Infinity, easing: "ease-in-out" },
    );
    return demo;
  }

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
