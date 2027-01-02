import type { Px } from "@/lib/game-kit/stage";
import { add, isPcScreen, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say } from "@/lib/game-words";

// 뽁뽁이의 화면 표시: 공용 틀(GameFrame)에 터뜨린 수와 판의 진행(점), 아바타의 한마디, 떠오르는 짧은 글,
// 조작을 보여 주는 손, 자는 고양이의 z 를 더한다

/** 한마디가 떠 있는 시간·짧은 글이 떠오르는 시간(ms) */
const SHOUT_MS = 720,
  FLOAT_MS = 800;
/** 판의 점 줄이 놓이는 자리: 위의 판 바로 아래 */
const DOTS_TOP = "calc(61px + env(safe-area-inset-top))";
/** 방울 그림 */
const BUBBLE_ICON =
  '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="currentColor"/><path d="M7.2 10.2a5.2 5.2 0 013.6-3.7" fill="none" stroke="#CAF15E" stroke-width="2.2" stroke-linecap="round"/></svg>';
/** 가리키는 손(손끝이 왼쪽 위 모서리 근처) */
const HAND_ICON =
  '<svg viewBox="0 0 48 58" width="46" height="56" aria-hidden="true"><path d="M17 5.5a5 5 0 0110 0V24l10.5 2.2c4.6 1 6.8 4.3 6 8.8l-1.9 11c-.9 5-4.2 8-9.2 8H21.5c-3.800 0-6.300-1.700-8.200-4.800L4.700 35.600c-2.200-3.600 1.500-7.300 5.200-5.200L17 34.500z" fill="#CAF15E" stroke="#08341E" stroke-width="3.2" stroke-linejoin="round"/></svg>';

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  private readonly count: HTMLElement;
  private readonly goalText: HTMLElement;
  private readonly dots: HTMLElement[] = [];
  private readonly dotRow: HTMLElement;
  private readonly shoutBox: HTMLElement;
  private readonly hand: HTMLElement;
  private readonly snore: HTMLElement;
  private readonly floats: HTMLElement[] = [];
  private nextFloat = 0;
  private shoutUntil = 0;

  constructor(
    parent: HTMLElement,
    goal: number,
    sheets: number,
    isMuted: boolean,
    on: FrameHandlers,
  ) {
    this.frame = new GameFrame(
      parent,
      say({ ko: "쓱 문질러 터뜨려요", en: "Rub to pop", ja: "こすってプチプチ" }),
      isMuted,
      on,
    );
    // 안내는 판 밑의 빈 자리로 내린다 — 방울을 가리지 않게
    this.frame.tip.style.bottom = "calc(14px + env(safe-area-inset-bottom))";
    const row = document.createElement("div");
    style(row, { display: "flex", alignItems: "center", gap: "5px", fontWeight: "700" });
    row.setAttribute("role", "status");
    const icon = add(row, "span", { display: "grid" });
    icon.innerHTML = BUBBLE_ICON;
    this.count = add(row, "span", {
      minWidth: "32px",
      textAlign: "right",
      fontSize: "20px",
      fontVariantNumeric: "tabular-nums",
      letterSpacing: "-0.03em",
    });
    this.goalText = add(row, "span", { fontSize: "13px", fontWeight: "600" });
    this.goalText.textContent = `/ ${goal}`;
    this.frame.pill.prepend(row);
    this.dotRow = add(this.frame.root, "div", {
      position: "absolute",
      top: DOTS_TOP,
      left: "50%",
      transform: "translateX(-50%)",
      display: "flex",
      gap: "5px",
      padding: "4px 7px",
      borderRadius: "999px",
      background: LIME,
    });
    for (let i = 0; i < sheets; i += 1) {
      const dot = add(this.dotRow, "span", {
        width: "7px",
        height: "7px",
        borderRadius: "50%",
        border: `1.5px solid ${INK}`,
        boxSizing: "border-box",
      });
      this.dots.push(dot);
    }
    this.shoutBox = add(this.frame.root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      display: "none",
      padding: "7px 14px",
      borderRadius: "18px 18px 18px 4px",
      background: INK,
      color: LIME,
      fontSize: "19px",
      fontWeight: "800",
      letterSpacing: "-0.03em",
      whiteSpace: "nowrap",
      transformOrigin: "0 100%",
    });
    this.hand = add(this.frame.root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      display: "none",
      transformOrigin: "20px 4px",
      transition: "scale .12s",
    });
    this.hand.innerHTML = HAND_ICON;
    this.snore = add(this.frame.root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      display: "none",
      padding: "1px 8px 3px",
      borderRadius: "12px",
      background: LIME,
      fontSize: "15px",
      fontWeight: "800",
      fontStyle: "italic",
      letterSpacing: "0.08em",
    });
    this.snore.textContent = "z z";
    for (let i = 0; i < 4; i += 1) {
      const float = add(this.frame.root, "div", {
        position: "absolute",
        left: "0",
        top: "0",
        display: "none",
        padding: "3px 10px",
        borderRadius: "999px",
        background: LIME,
        fontSize: "17px",
        fontWeight: "800",
        whiteSpace: "nowrap",
      });
      this.floats.push(float);
    }
  }

  /** 화면 크기에 맞춘다: PC 에서는 위의 판이 커지므로 점 줄을 그 아래로 내리고, 떠오르는 글을 키운다 */
  fit() {
    const isPc = isPcScreen(this.frame.root);
    this.dotRow.style.top = isPc ? "76px" : DOTS_TOP;
    this.shoutBox.style.fontSize = isPc ? "26px" : "19px";
    this.snore.style.fontSize = isPc ? "20px" : "15px";
    for (const float of this.floats) float.style.fontSize = isPc ? "24px" : "17px";
  }

  /** 터뜨린 수. isBump: 늘었다 — 톡 튄다. isLoss: 줄었다 — 덜컥 */
  setCount(count: number, isBump: boolean, isLoss = false) {
    this.count.textContent = String(count);
    if (REDUCED_MOTION || (!isBump && !isLoss)) return;
    const from = isLoss ? "translateY(5px) scale(.8)" : "scale(1.45)";
    this.count.animate([{ transform: from }, { transform: "none" }], {
      duration: isLoss ? 320 : 180,
      easing: "cubic-bezier(.2,1.6,.4,1)",
    });
  }

  /** 목표의 수와 판의 점을 보이고 감춘다(계속 놀 때는 없다) */
  setGoalShown(isShown: boolean) {
    this.goalText.style.display = isShown ? "inline" : "none";
    this.dotRow.style.display = isShown ? "flex" : "none";
  }

  /** 몇 번째 판인가(0부터) — 지난 판의 점은 채운다 */
  setSheet(sheet: number) {
    this.dots.forEach((dot, i) => {
      dot.style.background = i < sheet ? INK : "transparent";
      dot.style.transform = i === sheet ? "scale(1.35)" : "none";
    });
  }

  /** 조작 안내 한 줄을 바꿔 보인다(null 이면 감춘다) */
  setTip(text: string | null) {
    if (text !== null && this.frame.tip.textContent !== text) this.frame.tip.textContent = text;
    this.frame.showTip(text !== null);
  }

  /** 아바타의 한마디. 자리는 update 가 프레임마다 정한다 */
  shout(text: string, ms = SHOUT_MS) {
    const { shoutBox } = this;
    shoutBox.textContent = text;
    shoutBox.style.display = "block";
    this.shoutUntil = performance.now() + ms;
    if (REDUCED_MOTION) return;
    shoutBox.animate(
      [
        { transform: "scale(.4) rotate(-10deg)" },
        { transform: "scale(1.12) rotate(3deg)", offset: 0.6 },
        { transform: "scale(1) rotate(0)" },
      ],
      { duration: 200, easing: "ease-out" },
    );
  }

  /** 그 자리에서 짧은 글이 떠오르다 사라진다 */
  float(text: string, at: Px) {
    const float = this.floats[this.nextFloat];
    this.nextFloat = (this.nextFloat + 1) % this.floats.length;
    float.textContent = text;
    style(float, { display: "block", left: `${at.x}px`, top: `${at.y}px` });
    const rise = REDUCED_MOTION ? 0 : -46;
    const fade = float.animate(
      [
        { transform: "translate(-50%, -50%) scale(.6)", opacity: 1 },
        { transform: "translate(-50%, -90%) scale(1.1)", opacity: 1, offset: 0.25 },
        { transform: `translate(-50%, calc(-50% + ${rise}px)) scale(1)`, opacity: 0 },
      ],
      { duration: FLOAT_MS, easing: "ease-out" },
    );
    fade.onfinish = () => {
      float.style.display = "none";
    };
  }

  /** 시연하는 손을 그 자리에 둔다(null 이면 감춘다). isDown: 누르고 있는 모양 */
  showHand(at: Px | null, isDown: boolean) {
    const { hand } = this;
    hand.style.display = at ? "block" : "none";
    if (!at) return;
    hand.style.translate = `${at.x - 20}px ${at.y - 4}px`;
    hand.style.scale = isDown ? "0.86" : "1";
  }

  /** 자는 고양이 위의 z(null 이면 감춘다) */
  showSnore(at: Px | null) {
    this.snore.style.display = at ? "block" : "none";
    if (at) this.snore.style.translate = `${at.x + 6}px ${at.y - 40}px`;
  }

  /** 한마디를 아바타 곁(px)에 붙이고, 시간이 지났으면 거둔다 */
  update(at: Px) {
    if (this.shoutUntil === 0) return;
    if (performance.now() > this.shoutUntil) this.hush();
    const { shoutBox } = this;
    const { clientWidth } = this.frame.root;
    const right = clientWidth - shoutBox.offsetWidth - 12,
      inX = Math.min(right, at.x);
    const x = Math.max(12, inX),
      above = at.y - shoutBox.offsetHeight,
      y = above > 96 ? above : 96;
    style(shoutBox, { left: `${x}px`, top: `${y}px` });
  }

  /** 끝 화면과 떠 있던 것을 거둔다(한 번 더, 계속 놀기) */
  clear() {
    this.frame.clear();
    this.hush();
    this.showHand(null, false);
    this.showSnore(null);
  }

  dispose() {
    this.frame.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private hush() {
    this.shoutUntil = 0;
    this.shoutBox.style.display = "none";
  }
}
