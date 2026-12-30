import { add, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say } from "@/lib/game-words";
import { TO_DO_GOAL } from "../goal";

// 이 게임의 화면 표시: 공용 틀(GameFrame)에 남은 장수, 이어 뗀 수, 처음에 보여 주는 '옆으로 밀기' 손짓을 더한다

// 한쪽 귀가 들뜬 포스트잇
const NOTE_ICON =
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M4 4h16v10l-6 6H4z" fill="currentColor"/><path d="M20 14h-6v6" stroke="LIME"/><path d="M8 9.5l2.6 2.6L16 7" stroke="LIME"/></svg>'.replaceAll(
    "LIME",
    LIME,
  );
// 검지를 편 손
const HAND_ICON =
  '<svg viewBox="0 0 24 24" width="34" height="34" fill="currentColor" aria-hidden="true"><path d="M9 11V4.6a1.6 1.6 0 013.2 0V10l5.1 1c1.1.2 1.9 1.2 1.9 2.3V16c0 3-2.4 5.4-5.4 5.4h-1.9c-1.6 0-3.1-.8-4.1-2.1L4.9 15a1.5 1.5 0 012.3-1.9L9 14.8z"/></svg>';
const ARROW =
  '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  private readonly counter: HTMLElement;
  private readonly number: HTMLElement;
  private readonly hint: HTMLElement;
  private shown = -1;
  /** 떠 있는 숫자들(이어 뗀 수·다시 붙은 수) */
  private chip: HTMLElement | null = null;

  constructor(parent: HTMLElement, isMuted: boolean, on: FrameHandlers) {
    this.frame = new GameFrame(
      parent,
      say({ ko: "밀어서 받아쳐요", en: "Swipe to hit it back", ja: "スワイプで打ち返す" }),
      isMuted,
      on,
    );
    const { pill, root } = this.frame;
    this.counter = document.createElement("div");
    style(this.counter, { display: "flex", alignItems: "center", gap: "5px" });
    this.counter.setAttribute("role", "status");
    this.counter.innerHTML = NOTE_ICON;
    this.number = add(this.counter, "span", {
      minWidth: "26px",
      fontSize: "20px",
      fontWeight: "800",
      letterSpacing: "-0.03em",
      fontVariantNumeric: "tabular-nums",
    });
    pill.prepend(this.counter);

    this.hint = add(root, "div", {
      position: "absolute",
      left: "50%",
      top: "56%",
      transform: "translateX(-50%)",
      display: "flex",
      alignItems: "center",
      gap: "30px",
      padding: "7px 14px",
      borderRadius: "999px",
      background: LIME,
      color: INK,
      transition: "opacity .25s",
    });
    this.hint.setAttribute("aria-hidden", "true");
    const left = add(this.hint, "span", { display: "grid" }),
      hand = add(this.hint, "span", { display: "grid" }),
      right = add(this.hint, "span", { display: "grid", transform: "scaleX(-1)" });
    left.innerHTML = ARROW;
    hand.innerHTML = HAND_ICON;
    right.innerHTML = ARROW;
    if (REDUCED_MOTION) return;
    hand.animate(
      [
        { transform: "translateX(-26px) rotate(-8deg)" },
        { transform: "translateX(26px) rotate(8deg)" },
      ],
      { duration: 620, direction: "alternate", iterations: Infinity, easing: "ease-in-out" },
    );
  }

  /** 남은 장수(count) — 줄면 톡 튀고, 늘면(놓쳐서 다시 붙음) 흔들린다 */
  setLeft(count: number) {
    if (count === this.shown) return;
    const isBack = this.shown >= 0 && count > this.shown,
      isFirst = this.shown < 0;
    this.shown = count;
    this.number.textContent = String(count);
    this.counter.setAttribute("aria-label", `${say(TO_DO_GOAL.name)} ${count}`);
    if (REDUCED_MOTION || isFirst) return;
    const frames = isBack
      ? [
          { transform: "translateX(0)" },
          { transform: "translateX(-5px) scale(1.25)" },
          { transform: "translateX(5px) scale(1.25)" },
          { transform: "translateX(-3px)" },
          { transform: "translateX(0)" },
        ]
      : [{ transform: "scale(1.32)" }, { transform: "scale(.94)" }, { transform: "none" }];
    const duration = isBack ? 380 : 200;
    this.number.animate(frames, { duration, easing: "ease-out" });
  }

  /** 계속 놀 때: 남은 장수 대신 지금까지 뗀 장수 */
  setTally(count: number) {
    this.shown = -1;
    this.number.textContent = String(count);
    this.counter.setAttribute("aria-label", `${say(TO_DO_GOAL.name)} ${count}`);
  }

  /** 옆으로 미는 손짓을 보이고 감춘다 */
  showHint(isShown: boolean) {
    this.hint.style.opacity = isShown ? "1" : "0";
    this.frame.showTip(isShown);
  }

  /** 낮고 넓은 화면에서는 판을 왼쪽으로 비켜 준다 — 가운데 두면 맨 윗줄 포스트잇을 가린다 */
  stepAside(isLow: boolean) {
    const { pill, tip } = this.frame;
    pill.style.left = isLow ? "calc(68px + env(safe-area-inset-left))" : "50%";
    pill.style.transform = isLow ? "none" : "translateX(-50%)";
    tip.style.bottom = isLow
      ? "calc(14px + env(safe-area-inset-bottom))"
      : "calc(44px + env(safe-area-inset-bottom))";
    // 낮은 화면에서는 판이 가운데 좁게 선다 — 손짓과 안내 글이 공·쿠션·아바타를 가리지 않게 왼쪽 빈 벽으로
    tip.style.left = isLow ? "21%" : "50%";
    this.hint.style.left = isLow ? "21%" : "50%";
    this.hint.style.top = isLow ? "44%" : "56%";
  }

  /** 글 한 조각을 그 자리(px)에 띄운다: 이어 뗀 수(×5)나 다시 붙은 수(+3) */
  pop(text: string, at: { x: number; y: number }, scale: number) {
    const room = this.frame.root.clientWidth - 86,
      left = at.x - 36,
      inside = Math.max(10, left),
      x = Math.min(room, inside);
    const grown = 22 + scale * 2.2,
      size = Math.min(46, grown);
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
      whiteSpace: "nowrap",
    });
    this.chip = chip;
    chip.textContent = text;
    const rise = REDUCED_MOTION ? 0 : -46;
    const show = chip.animate(
      [
        { transform: "translateY(0) scale(.4)", opacity: 0 },
        { transform: `translateY(${rise * 0.4}px) scale(1.14)`, opacity: 1, offset: 0.2 },
        { transform: `translateY(${rise * 0.6}px) scale(1)`, opacity: 1, offset: 0.7 },
        { transform: `translateY(${rise}px) scale(.9)`, opacity: 0 },
      ],
      { duration: 760, easing: "ease-out" },
    );
    show.onfinish = () => chip.remove();
    show.oncancel = () => chip.remove();
  }

  dispose() {
    this.frame.dispose();
  }
}
