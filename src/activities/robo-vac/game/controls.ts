import { isForButton, isOnTop } from "@/lib/game-kit/input";

import type { Dir } from "./room";
import type { Swipe } from "./swipe";
import { dirOfKey, moveSwipe, startSwipe } from "./swipe";

// 손가락과 키보드를 "그쪽으로 밀었다" 하나로 모은다. 손가락은 먼저 닿은 하나만 본다(두 손가락으로 두 배로 밀 수 없다)

/** 손이 한 일 */
export interface ControlHandlers {
  /** 화면에 닿았다(끝 장면 넘기기) */
  onPress(): void;
  /** 그쪽으로 밀었다 */
  onSwipe(dir: Dir): void;
}

/** 손짓 듣기 */
export class Controls {
  private swipe: Swipe | null = null;
  private finger: number | null = null;
  private readonly touchAction: string;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly on: ControlHandlers,
  ) {
    this.touchAction = canvas.style.touchAction;
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", this.onDown);
    addEventListener("pointermove", this.onMove);
    addEventListener("pointerup", this.onUp);
    addEventListener("pointercancel", this.onUp);
    addEventListener("keydown", this.onKey);
  }

  /** 듣기를 그만둔다 */
  dispose() {
    this.canvas.style.touchAction = this.touchAction;
    this.canvas.removeEventListener("pointerdown", this.onDown);
    removeEventListener("pointermove", this.onMove);
    removeEventListener("pointerup", this.onUp);
    removeEventListener("pointercancel", this.onUp);
    removeEventListener("keydown", this.onKey);
  }

  private readonly onDown = (e: PointerEvent) => {
    if (this.finger !== null) return;
    this.finger = e.pointerId;
    this.swipe = startSwipe(e.clientX, e.clientY);
    this.on.onPress();
  };

  private readonly onMove = (e: PointerEvent) => {
    if (e.pointerId !== this.finger || !this.swipe) return;
    const dir = moveSwipe(this.swipe, e.clientX, e.clientY);
    if (dir) this.on.onSwipe(dir);
  };

  private readonly onUp = (e: PointerEvent) => {
    if (e.pointerId !== this.finger) return;
    this.finger = null;
    this.swipe = null;
  };

  private readonly onKey = (e: KeyboardEvent) => {
    if (e.repeat || isForButton(e) || !isOnTop(this.canvas)) return;
    const dir = dirOfKey(e.code);
    if (!dir) return;
    e.preventDefault();
    this.on.onPress();
    this.on.onSwipe(dir);
  };
}
