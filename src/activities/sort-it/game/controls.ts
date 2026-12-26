import { isForButton, isOnTop } from "@/lib/game-kit/input";

import type { Dir } from "./items";
import type { Press } from "./swipe";
import { dirOfKey, movePress, startPress } from "./swipe";

// 손: 손가락·마우스·키보드를 '닿았다·밀었다·톡 눌렀다' 셋으로 바꾼다. 손가락마다 따로 재서 두 엄지로 번갈아 밀어도 된다

/** 손이 시키는 것 */
export interface ControlHandlers {
  /** 손이 닿았다(판의 첫 손길이기도 하다) */
  onPress(): void;
  /** 지금 이만큼(px) 움직여야 민 것으로 친다 */
  reach(): number;
  onSwipe(dir: Dir): void;
  /** 밀지 않고 뗐다 */
  onTap(): void;
}

const TAP_KEYS: readonly string[] = ["Space", "Enter"];

/** 입력을 듣는 것 */
export class Controls {
  private readonly presses = new Map<number, Press>();
  /** 캔버스의 원래 touch-action — 치울 때 돌려놓는다 */
  private readonly touchAction: string;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly on: ControlHandlers,
  ) {
    this.touchAction = canvas.style.touchAction;
    // 밀기를 브라우저가 화면 넘기기·새로 고침으로 가져가지 않게
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("contextmenu", this.onMenu);
    addEventListener("pointermove", this.onMove);
    addEventListener("pointerup", this.onUp);
    addEventListener("pointercancel", this.onCancel);
    addEventListener("keydown", this.onKey);
    addEventListener("blur", this.onBlur);
  }

  /** 듣기를 그친다 */
  dispose() {
    const { canvas } = this;
    canvas.style.touchAction = this.touchAction;
    canvas.removeEventListener("pointerdown", this.onDown);
    canvas.removeEventListener("contextmenu", this.onMenu);
    removeEventListener("pointermove", this.onMove);
    removeEventListener("pointerup", this.onUp);
    removeEventListener("pointercancel", this.onCancel);
    removeEventListener("keydown", this.onKey);
    removeEventListener("blur", this.onBlur);
  }

  /* ─── 내부 ─────────────────────────── */

  private readonly onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const press = startPress(e.clientX, e.clientY);
    this.presses.set(e.pointerId, press);
    this.on.onPress();
  };

  private readonly onMove = (e: PointerEvent) => {
    const press = this.presses.get(e.pointerId);
    if (!press) return;
    const need = this.on.reach(),
      dir = movePress(press, e.clientX, e.clientY, need);
    if (dir) this.on.onSwipe(dir);
  };

  private readonly onUp = (e: PointerEvent) => {
    const press = this.presses.get(e.pointerId);
    if (!press) return;
    this.presses.delete(e.pointerId);
    // 빠르게 휙 민 손은 움직임이 한 번도 안 오고 떼어질 수 있다 — 뗀 자리로 한 번 더 읽는다
    const need = this.on.reach(),
      dir = movePress(press, e.clientX, e.clientY, need);
    if (dir) this.on.onSwipe(dir);
    else if (!press.hasSwiped) this.on.onTap();
  };

  // 알림이나 시스템 손짓이 가로챈 손가락은 톡 누른 것이 아니다
  private readonly onCancel = (e: PointerEvent) => {
    this.presses.delete(e.pointerId);
  };

  private readonly onKey = (e: KeyboardEvent) => {
    const dir = dirOfKey(e.code),
      isTap = TAP_KEYS.includes(e.code);
    if (!dir && !isTap) return;
    if (e.metaKey || e.ctrlKey || e.altKey || !isOnTop(this.canvas)) return;
    // 나가기·소리 단추에 초점이 있으면 스페이스와 엔터는 그 단추의 키다
    if (isTap && isForButton(e)) return;
    e.preventDefault();
    if (e.repeat) return;
    this.on.onPress();
    if (dir) this.on.onSwipe(dir);
    else this.on.onTap();
  };

  private readonly onBlur = () => this.presses.clear();
  // 길게 눌러 뜨는 메뉴는 손을 뗀 것을 삼킨다
  private readonly onMenu = (e: Event) => e.preventDefault();
}
