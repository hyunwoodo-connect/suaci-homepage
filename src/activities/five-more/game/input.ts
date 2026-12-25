import { isForButton, isOnTop } from "@/lib/game-kit/input";

import type { Target } from "./pick";
import { pickToward } from "./pick";

// 손가락과 키보드. 손가락은 닿는 순간마다 하나의 누름이다(두 손가락이면 둘 다). 키보드는 방향키로 고르고 스페이스로 누른다

/** 손짓이 알리는 것 */
export interface InputHandlers {
  /** 캔버스의 그 자리(px)를 눌렀다 */
  onTap(x: number, y: number): void;
  /** 키보드로 고른 것을 눌렀다(고른 것이 없으면 null) */
  onPress(id: number | null): void;
  /** 지금 누를 수 있는 것들 */
  targets(): readonly Target[];
}

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
const PRESS_KEYS: readonly string[] = ["Space", "Enter"];

/** 손가락과 키보드 */
export class Input {
  /** 키보드로 고른 것 — 키보드를 쓰기 전에는 늘 null */
  chosen: number | null = null;
  private hasKeyboard = false;
  private newest: number | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly on: InputHandlers,
  ) {
    // 두 번 두드려 확대되거나 화면이 밀리지 않게
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("contextmenu", this.onMenu);
    addEventListener("keydown", this.onKeyDown);
  }

  /** 새로 솟은 것을 고른다 — 키보드로 놀 때 손이 덜 바쁘게. 고양이도 고른다(보고 비켜야 한다) */
  choose(id: number) {
    this.newest = id;
    if (this.hasKeyboard) this.chosen = id;
  }

  /** 고른 것이 사라졌으면 남은 것으로 옮긴다 */
  keepChosen() {
    if (!this.hasKeyboard) return;
    const targets = this.on.targets();
    if (targets.some((target) => target.id === this.chosen)) return;
    this.chosen = targets[0]?.id ?? null;
  }

  /** 듣기를 그친다 */
  dispose() {
    this.canvas.style.touchAction = "";
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("contextmenu", this.onMenu);
    removeEventListener("keydown", this.onKeyDown);
  }

  /* ─── 내부 ─────────────────────────── */

  private readonly onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    this.hasKeyboard = false;
    this.chosen = null;
    const { left, top } = this.canvas.getBoundingClientRect();
    const x = e.clientX - left,
      y = e.clientY - top;
    this.on.onTap(x, y);
  };
  private readonly onMenu = (e: Event) => e.preventDefault();
  private readonly onKeyDown = (e: KeyboardEvent) => {
    // 브라우저의 단축키(뒤로 가기 등)는 건드리지 않는다
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const arrow = ARROWS[e.code];
    const isPress = PRESS_KEYS.includes(e.code);
    if ((!arrow && !isPress) || !isOnTop(this.canvas) || isForButton(e)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (!this.hasKeyboard) {
      this.hasKeyboard = true;
      this.chosen = this.newest;
      this.keepChosen();
    }
    if (isPress) this.on.onPress(this.chosen);
    else this.move(arrow);
  };

  private move([dx, dy]: readonly [number, number]) {
    const targets = this.on.targets();
    const from = targets.find((target) => target.id === this.chosen);
    if (!from) return;
    const next = pickToward(targets, from, dx, dy);
    if (next) this.chosen = next.id;
  }
}
