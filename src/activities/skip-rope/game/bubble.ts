import { add, isLyingPhone, isPcScreen, style } from "@/lib/game-kit/dom";
import { INK, LIME } from "@/lib/game-kit/theme";

/** 화면의 한 자리(px) */
export interface Spot {
  x: number;
  y: number;
}

/** 말풍선이 가리면 안 되는 것: 얼굴이나 손(px) */
export interface Keep extends Spot {
  r: number;
}

/** 꼬리의 길이와 가릴 것에서 떨어지는 틈(px) */
const TAIL = 9,
  GAP = 5;

/** 말풍선의 크기: 세운 폰 · 눕힌 폰 · PC */
const PHONE = { padding: "9px 15px", fontSize: "17px" },
  LYING = { padding: "6px 11px", fontSize: "14px" },
  PC = { padding: "11px 20px", fontSize: "24px" };

/** 말을 읽을 틈(초) */
const READ = 0.8;

/** 말풍선의 왼쪽 위 자리: 말하는 이의 머리 위에서, 얼굴과 손을 덮지 않을 때까지 올린다. 맨 위(top) 위로는 가지 않는다 */
export function bubbleAt(
  mouth: Spot,
  size: { w: number; h: number },
  keep: readonly Keep[],
  screen: { w: number; top: number },
): Spot {
  const half = size.w / 2,
    most = screen.w - half - 10,
    capped = Math.min(most, mouth.x),
    least = half + 10,
    middle = Math.max(least, capped),
    tall = size.h + TAIL;
  let y = mouth.y - tall - GAP;
  // 아래 것부터 차례로 비켜 올라간다
  const lowFirst = keep.toSorted((a, b) => b.y - a.y);
  for (const one of lowFirst) {
    const off = one.x - middle,
      isAside = Math.abs(off) > half + one.r + GAP,
      isUnder = one.y - one.r > y + tall,
      isOver = one.y + one.r < y;
    if (isAside || isUnder || isOver) continue;
    y = one.y - one.r - tall - GAP;
  }
  const top = Math.max(screen.top, y);
  return { x: middle - half, y: top };
}

/** 인물의 말풍선 하나. 말하는 이의 머리 위를 따라다닌다 */
export class Bubble {
  /** 화면에서 위쪽 끝(px) */
  top = 0;
  private readonly box: HTMLElement;
  private readonly text: HTMLElement;
  private left = 0;
  /** 말한 지 지난 시간(초) */
  private said = 0;
  /** 화면에서의 가운데(px) */
  private middle = 0;

  constructor(private readonly root: HTMLElement) {
    this.box = add(root, "div", {
      position: "absolute",
      left: "0",
      top: "0",
      opacity: "0",
      transition: "opacity .15s",
    });
    this.text = add(this.box, "div", {
      padding: "9px 15px",
      borderRadius: "18px",
      background: LIME,
      color: INK,
      fontSize: "17px",
      fontWeight: "700",
      whiteSpace: "nowrap",
    });
    add(this.box, "div", {
      position: "absolute",
      left: "50%",
      bottom: "-7px",
      width: "16px",
      height: "16px",
      marginLeft: "-8px",
      background: LIME,
      transform: "rotate(45deg)",
      borderRadius: "3px",
    });
  }

  /** 막 말을 꺼냈다 — 읽을 틈을 준다 */
  get isFresh(): boolean {
    return this.left > 0 && this.said < READ;
  }

  get isOpen(): boolean {
    return this.left > 0;
  }

  /** x 에 뜰 것(반 너비 half)이 말풍선과 겹치면 옆으로 비킨 자리를 준다 */
  besides(x: number, half: number): number {
    const reach = this.box.offsetWidth / 2 + half + 8,
      isLeft = x < this.middle,
      edge = isLeft ? this.middle - reach : this.middle + reach;
    return isLeft ? Math.min(x, edge) : Math.max(x, edge);
  }

  /** 말한다. 눕힌 폰에서는 작게, PC 에서는 크게 */
  say(text: string, seconds = 1.3) {
    this.text.textContent = text;
    const look = isLyingPhone(this.root) ? LYING : isPcScreen(this.root) ? PC : PHONE;
    style(this.text, look);
    this.left = seconds;
    this.said = 0;
    this.top = Infinity;
  }

  clear() {
    this.left = 0;
    this.box.style.opacity = "0";
  }

  /** mouth: 말하는 이의 머리 꼭대기(px). keep: 덮으면 안 되는 얼굴과 손. top: 이보다(px) 위로는 가지 않는다 */
  update(dt: number, mouth: Spot, keep: readonly Keep[], top: number) {
    if (this.left <= 0) return;
    this.left -= dt;
    this.said += dt;
    const size = { w: this.box.offsetWidth, h: this.box.offsetHeight },
      screen = { w: this.root.clientWidth, top },
      at = bubbleAt(mouth, size, keep, screen);
    // 한 번 비켜 오른 말풍선은 다시 내려오지 않는다 — 뛰는 머리를 따라 까딱이지 않게
    this.top = Math.min(this.top, at.y);
    this.middle = at.x + size.w / 2;
    const transform = `translate(${at.x}px, ${this.top}px)`,
      opacity = this.left > 0 ? "1" : "0";
    style(this.box, { transform, opacity });
  }
}
