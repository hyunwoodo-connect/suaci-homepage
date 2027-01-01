import { add, style } from "@/lib/game-kit/dom";
import { clamp } from "@/lib/game-kit/maths";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";
import { say } from "@/lib/game-words";

// 놀이 위에 얹는 글자 셋: 몸 옆에서 세는 바퀴 수(들어가면 목표 판으로 날아가고, 배치기면 깨진다), 들어간 결과, 배우는 뜀의 꾹·떼

/** 배치기의 빛깔 */
const RED = "#ff3d6e";
const SIZE = 58;
const HOLD = say({ ko: "꾹", en: "HOLD", ja: "長押し" }),
  LET_GO = say({ ko: "떼!", en: "LET GO!", ja: "はなす!" });

interface Spot {
  x: number;
  y: number;
}

/** 몸 옆에서 세는 바퀴 수 */
export class Count {
  private readonly badge: HTMLElement;
  private readonly flying = new Set<HTMLElement>();
  private at: Spot = { x: 0, y: 0 };

  constructor(private readonly root: HTMLElement) {
    this.badge = this.plate();
    this.hide();
  }

  /** (x, y)px 에 지금까지 돈 바퀴를 보인다. isLit: 지금 떼면 점수가 된다 */
  show(flips: number, { x, y }: Spot, isLit: boolean) {
    const { badge, root } = this,
      half = SIZE / 2,
      rightmost = root.clientWidth - SIZE - 8,
      wanted = x - half,
      left = clamp(wanted, 8, rightmost),
      centered = y - half,
      top = Math.max(68, centered),
      text = `${flips}`;
    this.at = { x: left, y: top };
    if (badge.textContent !== text) badge.textContent = text;
    style(badge, {
      opacity: flips > 0 ? "1" : "0.55",
      translate: `${left}px ${top}px`,
      background: isLit ? LIME : INK,
      color: isLit ? INK : LIME,
    });
  }

  hide() {
    this.badge.style.opacity = "0";
  }

  /** 날아가거나 깨지던 것까지 모두 거둔다 */
  clear() {
    this.hide();
    for (const each of this.flying) each.remove();
    this.flying.clear();
  }

  /** 한 바퀴 더 돌았다 */
  beat() {
    if (REDUCED_MOTION) return;
    this.badge.animate([{ scale: "1.55" }, { scale: "1" }], { duration: 200, easing: "ease-out" });
  }

  /** 세던 수가 목표 판으로 날아가 더해진다 */
  fly(flips: number, to: HTMLElement, onLand: () => void) {
    this.hide();
    if (REDUCED_MOTION) return onLand();
    const { x, y } = this.at,
      box = this.root.getBoundingClientRect(),
      aim = to.getBoundingClientRect(),
      endX = aim.left - box.left + aim.width / 2 - SIZE / 2,
      endY = aim.top - box.top + aim.height / 2 - SIZE / 2,
      above = y - 46,
      high = Math.max(72, above),
      plate = this.plate();
    plate.textContent = `+${flips}`;
    style(plate, { background: LIME, color: INK });
    this.move(
      plate,
      [
        { translate: `${x}px ${y}px`, scale: "1" },
        { translate: `${x}px ${high}px`, scale: "1.5", offset: 0.4 },
        { translate: `${endX}px ${endY}px`, scale: "0.5" },
      ],
      560,
      onLand,
    );
  }

  /** 세던 수가 반으로 깨져 떨어진다 */
  crack(flips: number) {
    this.hide();
    if (flips === 0) return;
    const { x, y } = this.at;
    for (const side of [-1, 1]) {
      const half = this.plate(),
        endX = x + side * 34,
        endY = y + 130,
        turn = side * 70;
      half.textContent = `${flips}`;
      style(half, {
        background: RED,
        color: "#ffffff",
        clipPath: side < 0 ? "inset(0 50% 0 0)" : "inset(0 0 0 50%)",
      });
      const from = { translate: `${x}px ${y}px`, rotate: "0deg", opacity: 1 },
        held = { ...from, translate: `${x + side * 5}px ${y}px`, offset: 0.3 },
        to = { translate: `${endX}px ${endY}px`, rotate: `${turn}deg`, opacity: 0 };
      const faded = { ...from, opacity: 0 },
        frames = REDUCED_MOTION ? [from, faded] : [from, held, to];
      this.move(half, frames, 900);
    }
  }

  private move(plate: HTMLElement, frames: Keyframe[], duration: number, onLand?: () => void) {
    this.flying.add(plate);
    plate.style.opacity = "1";
    plate.animate(frames, { duration, easing: "ease-in", fill: "forwards" }).onfinish = () => {
      // 새 판이 먼저 거둔 것은 더하지 않는다
      if (!this.flying.delete(plate)) return;
      plate.remove();
      onLand?.();
    };
  }

  private plate(): HTMLElement {
    return add(this.root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      width: `${SIZE}px`,
      height: `${SIZE}px`,
      display: "grid",
      placeItems: "center",
      borderRadius: "999px",
      background: INK,
      color: LIME,
      fontSize: "32px",
      fontWeight: "800",
      fontVariantNumeric: "tabular-nums",
      opacity: "0",
    });
  }
}

/** 들어간 결과 */
export class Verdict {
  private readonly word: HTMLElement;
  private readonly why: HTMLElement;
  private readonly box: HTMLElement;

  constructor(root: HTMLElement) {
    this.box = add(root, "div", {
      position: "absolute",
      left: "0",
      right: "0",
      top: "24%",
      textAlign: "center",
      fontWeight: "800",
      lineHeight: "1",
      opacity: "0",
    });
    this.word = add(this.box, "div", {
      fontSize: "min(15vw, 76px)",
      letterSpacing: "-0.04em",
      paintOrder: "stroke fill",
      webkitTextStroke: `10px ${INK}`,
    });
    this.why = add(this.box, "div", {
      display: "inline-block",
      marginTop: "10px",
      padding: "7px 16px",
      borderRadius: "999px",
      background: INK,
      color: "#ffffff",
      fontSize: "22px",
    });
  }

  /** why: 왜 틀렸는지 한 마디 */
  show(word: string, isGood: boolean, why = "") {
    const { box } = this;
    this.word.textContent = word;
    this.word.style.color = isGood ? LIME : RED;
    this.why.textContent = why;
    this.why.style.visibility = why ? "visible" : "hidden";
    this.clear();
    const shown = { opacity: 1, scale: "1", rotate: isGood ? "0deg" : "-6deg" },
      small = { opacity: 0, scale: isGood ? "0.5" : "1.8", rotate: "0deg" },
      gone = { ...shown, opacity: 0 },
      frames = REDUCED_MOTION
        ? [shown, gone]
        : [small, { ...shown, offset: 0.14 }, { ...shown, offset: 0.75 }, gone];
    const duration = isGood ? 850 : 1250;
    box.animate(frames, { duration, easing: "ease-out" });
  }

  clear() {
    for (const each of this.box.getAnimations()) each.cancel();
  }
}

/** 배우는 뜀의 손: 누른 채 "꾹", 뗄 때 "떼!" */
export class Coach {
  private readonly label: HTMLElement;

  /** hand: 손 그림 */
  constructor(private readonly hand: HTMLElement) {
    this.label = add(hand, "div", {
      position: "absolute",
      left: "100%",
      top: "4px",
      marginLeft: "12px",
      padding: "9px 18px",
      borderRadius: "999px",
      fontSize: "min(28px, 6.6vw)",
      fontWeight: "800",
      lineHeight: "1.1",
      whiteSpace: "nowrap",
    });
  }

  /** press: 누르고 있다 · wait: 누르기를 기다린다 · release: 뗄 때다 · null: 감춘다 */
  show(step: "press" | "wait" | "release" | null, time = 0) {
    const { hand, label } = this;
    hand.style.display = step ? "block" : "none";
    if (!step) return;
    const isRelease = step === "release",
      // 기다리는 손은 스스로 눌렀다 뗐다 한다
      isDown = step === "press" || (step === "wait" && time % 0.9 > 0.45),
      text = isRelease ? LET_GO : HOLD;
    style(hand, {
      transition: "scale .12s, translate .12s",
      translate: isDown ? "0 0" : "0 -20px",
      scale: isDown ? "0.92" : "1.1",
    });
    if (label.textContent !== text) label.textContent = text;
    style(label, {
      background: isRelease ? LIME : INK,
      color: isRelease ? INK : LIME,
      boxShadow: isRelease ? `0 0 0 4px ${INK}` : "none",
    });
  }
}
