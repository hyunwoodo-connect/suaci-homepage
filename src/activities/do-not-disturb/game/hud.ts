import { add, isPcScreen, style } from "@/lib/game-kit/dom";
import type { FrameHandlers } from "@/lib/game-kit/frame";
import { GameFrame } from "@/lib/game-kit/frame";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say } from "@/lib/game-words";
import { DO_NOT_DISTURB_GOAL } from "../goal";

// 이 게임의 화면 표시: 공용 틀(GameFrame)에 끈 알림의 수, 첫 손길 전의 긋기 시연(움직이는 손),
// 한 획에 여럿을 껐을 때의 딱지, 반가운 것을 그었을 때의 말풍선, 다 껐을 때 탁 켜지는 '방해 금지' 스위치를 더한다

/** 화면 위의 자리(px) */
export interface Spot {
  x: number;
  y: number;
}

// 초승달(방해 금지)
const MOON_ICON =
  '<svg viewBox="0 0 24 24" width="SIZE" height="SIZE" aria-hidden="true"><path d="M20.5 14.6A8.8 8.8 0 019.4 3.5a8.9 8.9 0 1011.1 11.1z" fill="currentColor"/></svg>';
// 긋는 손: 검지를 편 손
/** 이보다 낮은 화면은 가로로 든 폰이다(px) */
const LOW_SCREEN = 480;
/** 공용 틀이 안내를 두는 높이 */
const TIP_BOTTOM = "calc(44px + env(safe-area-inset-bottom))";
/** 켜진 스위치가 머무는 높이(px, 화면 위에서)와 올라가기 전에 가운데 머무는 시간(ms) */
const SWITCH_REST = 82,
  SWITCH_REST_PC = 104,
  SWITCH_HOLD = 640;
/** 낮은 화면에서 켜진 스위치가 머무는 자리(px): 수 표시의 왼쪽 옆, 같은 줄 */
const SWITCH_BESIDE = { x: -128, y: 26 };
const HAND_ICON =
  '<svg viewBox="0 0 48 60" width="46" height="58" aria-hidden="true"><path d="M17 31V9a5 5 0 0110 0v15l11.200 2.600A6 6 0 0143 32.500V42c0 8-6 14-14 14h-3c-5 0-8.500-2-11.500-6L6.500 38.500a4.200 4.200 0 016.800-4.900z" fill="LIME" stroke="INK" stroke-width="3.2" stroke-linejoin="round"/></svg>'
    .replace("LIME", LIME)
    .replace("INK", INK);

/** 스위치가 켜져 있는 시간·딱지가 떠 있는 시간(ms) */
const SWITCH_MS = 1050,
  CHIP_MS = 720;

/** 화면 표시 */
export class Hud {
  readonly frame: GameFrame;
  private readonly root: HTMLElement;
  private readonly tally: HTMLElement;
  private readonly number: HTMLElement;
  private readonly hand: HTMLElement;
  private readonly bubble: HTMLElement;
  private readonly toggle: HTMLElement;
  private readonly knob: HTMLElement;
  private readonly chips = new Set<HTMLElement>();
  private handMove: Animation | null = null;
  private shown = -1;

  /** goal: 끌 알림의 수 */
  constructor(
    parent: HTMLElement,
    private readonly goal: number,
    isMuted: boolean,
    on: FrameHandlers,
  ) {
    this.frame = new GameFrame(
      parent,
      say({ ko: "쓱 그어서 꺼요", en: "Swipe to silence", ja: "スワイプで消す" }),
      isMuted,
      on,
    );
    this.root = this.frame.root;
    this.tally = document.createElement("div");
    style(this.tally, { display: "flex", alignItems: "center", gap: "5px" });
    this.tally.setAttribute("role", "status");
    this.tally.innerHTML = MOON_ICON.replaceAll("SIZE", "20");
    this.number = add(this.tally, "span", {
      display: "inline-block",
      minWidth: "50px",
      fontSize: "17px",
      fontWeight: "800",
      fontVariantNumeric: "tabular-nums",
      letterSpacing: "-0.02em",
    });
    this.frame.pill.prepend(this.tally);

    this.hand = add(this.root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      display: "none",
      margin: "-8px 0 0 -18px",
      willChange: "transform",
    });
    this.hand.innerHTML = HAND_ICON;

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

    this.toggle = add(this.root, "div", {
      position: "absolute",
      left: "50%",
      top: "30%",
      width: "196px",
      height: "104px",
      margin: "-52px 0 0 -98px",
      boxSizing: "border-box",
      display: "none",
      borderRadius: "52px",
      border: `7px solid ${INK}`,
      background: LIME,
    });
    this.knob = add(this.toggle, "div", {
      position: "absolute",
      top: "7px",
      left: "7px",
      width: "76px",
      height: "76px",
      borderRadius: "50%",
      display: "grid",
      placeItems: "center",
      background: INK,
      color: LIME,
    });
    this.knob.innerHTML = MOON_ICON.replaceAll("SIZE", "44");
  }

  /** 끈 알림의 수. isGoalOn 이 아니면 목표 없이 수만 적는다 */
  setCount(count: number, isGoalOn: boolean) {
    const text = isGoalOn ? `${count}/${this.goal}` : String(count);
    if (this.number.textContent === text) return;
    this.number.textContent = text;
    const total = isGoalOn ? `/${this.goal}` : "",
      spoken = `${say(DO_NOT_DISTURB_GOAL.name)} ${count}${total}`;
    this.tally.setAttribute("aria-label", spoken);
    const isUp = count > this.shown;
    const wasShown = this.shown >= 0;
    this.shown = count;
    if (REDUCED_MOTION || !wasShown) return;
    // 늘면 통 튀고, 줄면 좌우로 턴다
    const frames = isUp
      ? [
          { transform: "scale(1.45)" },
          { transform: "scale(.94)", offset: 0.6 },
          { transform: "none" },
        ]
      : [
          { transform: "translateX(-5px)" },
          { transform: "translateX(5px)" },
          { transform: "translateX(-3px)" },
          { transform: "none" },
        ];
    const duration = isUp ? 220 : 320;
    this.number.animate(frames, { duration, easing: "ease-out" });
  }

  /** 조작 안내의 글을 바꾼다 */
  setTip(text: string) {
    this.frame.tip.textContent = text;
  }

  /** 긋기 시연: 손이 from 에서 to 로 쓱 긋기를 되풀이한다. null 이면 거둔다 */
  showSwipe(path: { from: Spot; to: Spot } | null) {
    this.handMove?.cancel();
    this.handMove = null;
    this.hand.style.display = path ? "block" : "none";
    if (!path) return;
    const { from, to } = path;
    const start = `translate(${from.x}px, ${from.y}px)`,
      end = `translate(${to.x}px, ${to.y}px)`;
    if (REDUCED_MOTION) {
      this.hand.style.transform = end;
      return;
    }
    this.handMove = this.hand.animate(
      [
        { transform: `${start} scale(1.12)`, opacity: 0 },
        { transform: `${start} scale(1)`, opacity: 1, offset: 0.16 },
        { transform: `${end} scale(1)`, opacity: 1, offset: 0.52, easing: "ease-in" },
        { transform: `${end} scale(1.12)`, opacity: 0, offset: 0.72 },
        { transform: `${end} scale(1.12)`, opacity: 0 },
      ],
      { duration: 1500, iterations: Infinity, easing: "cubic-bezier(.5,0,.2,1)" },
    );
  }

  /** 그 자리에서 딱지가 떠올랐다 사라진다(예: "3개 한 번에 +1") */
  popChip(text: string, at: Spot) {
    const chip = add(this.root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      padding: "6px 12px",
      borderRadius: "999px",
      background: LIME,
      color: INK,
      border: `2px solid ${INK}`,
      fontSize: isPcScreen(this.root) ? "24px" : "16px",
      fontWeight: "800",
      whiteSpace: "nowrap",
    });
    chip.textContent = text;
    this.chips.add(chip);
    const { x, y } = this.keepInside(at, chip.offsetWidth, 40);
    const rest = `translate(${x}px, ${y - 34}px)`;
    chip.style.transform = rest;
    if (!REDUCED_MOTION)
      chip.animate(
        [
          { transform: `translate(${x}px, ${y}px) scale(.4)`, opacity: 0 },
          { transform: `${rest} scale(1.15)`, opacity: 1, offset: 0.25 },
          { transform: `${rest} scale(1)`, opacity: 1, offset: 0.7 },
          { transform: `translate(${x}px, ${y - 58}px) scale(1)`, opacity: 0 },
        ],
        { duration: CHIP_MS, easing: "ease-out" },
      );
    this.frame.after(CHIP_MS, () => {
      chip.remove();
      this.chips.delete(chip);
    });
  }

  /** 말풍선을 그 자리(px)에. null 이면 숨긴다 */
  say(text: string, at: Spot | null) {
    if (!at) {
      this.bubble.style.display = "none";
      return;
    }
    this.bubble.textContent = text;
    this.bubble.style.display = "block";
    const above = { x: at.x, y: at.y - 46 };
    const { x, y } = this.keepInside(above, this.bubble.offsetWidth, 44);
    this.bubble.style.transform = `translate(${x}px, ${y}px)`;
  }

  /** '방해 금지' 스위치가 탁 켜지고 onDone */
  switchOn(onDone: () => void) {
    this.toggle.style.display = "block";
    this.knob.style.transform = "translateX(92px)";
    if (!REDUCED_MOTION) {
      this.toggle.animate(
        [
          { transform: "scale(.3)", opacity: 0 },
          { transform: "scale(1.12)", opacity: 1, offset: 0.6 },
          { transform: "scale(1)", opacity: 1 },
        ],
        { duration: 240, easing: "cubic-bezier(.3,1.4,.6,1)" },
      );
      this.knob.animate(
        [
          { transform: "none" },
          { transform: "none", offset: 0.35 },
          { transform: "translateX(100px) scaleX(1.12)", offset: 0.7 },
          { transform: "translateX(92px)" },
        ],
        { duration: 520, easing: "cubic-bezier(.5,0,.2,1)" },
      );
    }
    this.settle();
    this.frame.after(SWITCH_MS, onDone);
  }

  /** 화면 크기에 맞춘다: 낮은 화면(가로로 든 폰)에서는 아래 안내를 왼쪽 구석으로 — 가운데의 아바타와 폰을 덮지 않게 */
  layout() {
    const isLow = this.root.clientHeight < LOW_SCREEN;
    style(this.frame.tip, {
      left: isLow ? "16px" : "50%",
      bottom: isLow ? "calc(14px + env(safe-area-inset-bottom))" : TIP_BOTTOM,
      transform: isLow ? "none" : "translateX(-50%)",
    });
    this.bubble.style.fontSize = isPcScreen(this.root) ? "26px" : "19px";
  }

  /** 끝 화면·스위치·말풍선·손을 모두 거둔다(한 번 더, 계속 놀기) */
  clear() {
    this.frame.clear();
    // 기다리던 일을 거두면 떠 있던 딱지를 지울 손이 없다
    for (const chip of this.chips) chip.remove();
    this.chips.clear();
    for (const move of this.toggle.getAnimations()) move.cancel();
    this.toggle.style.transform = "";
    this.toggle.style.display = "none";
    this.say("", null);
    this.showSwipe(null);
    this.shown = -1;
  }

  /** 치운다 */
  dispose() {
    this.handMove?.cancel();
    this.frame.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 켜진 스위치는 작아지며 위의 수 표시 아래로 올라간다 — 창밖의 달을 가리지 않게
  private settle() {
    const isLow = this.root.clientHeight < LOW_SCREEN,
      from = this.root.clientHeight * 0.3,
      // 가로로 든 폰은 창이 수 표시 바로 밑이라, 수 표시 옆으로 비킨다
      below = isPcScreen(this.root) ? SWITCH_REST_PC : SWITCH_REST,
      top = isLow ? SWITCH_BESIDE.y : below,
      aside = isLow ? SWITCH_BESIDE.x : 0,
      rise = top - from,
      rest = `translate(${aside}px, ${rise}px) scale(.4)`;
    if (REDUCED_MOTION) {
      this.toggle.style.transform = rest;
      return;
    }
    const frames = [{ transform: "none" }, { transform: rest }];
    this.toggle.animate(frames, {
      duration: 360,
      delay: SWITCH_HOLD,
      easing: "cubic-bezier(.5,0,.2,1)",
      fill: "forwards",
    });
  }

  // 화면 밖으로 잘리지 않게(위의 단추 줄 아래, 양옆 12px 안)
  private keepInside(at: Spot, width: number, height: number): Spot {
    const right = this.root.clientWidth - width - 12,
      low = this.root.clientHeight - height - 12;
    const centered = at.x - width / 2,
      inside = Math.max(12, centered),
      below = Math.max(72, at.y);
    return { x: Math.min(right, inside), y: Math.min(low, below) };
  }
}
