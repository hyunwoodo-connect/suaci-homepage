import { isForButton, isOnTop } from "@/lib/game-kit/input";

// 손: 손가락·마우스는 닿은 자리를 그대로, 키보드는 화살표로 옮기는 손가락 하나를 스페이스로 눌렀다 뗀다

/** 손이 시키는 것 */
export interface ControlHandlers {
  /** 화면의 그 자리(px)에 닿아 있다(막 댔거나 댄 채로 옮겼다) */
  onRub(clientX: number, clientY: number): void;
  /** 뗐다 */
  onLift(): void;
  /** 키보드: 손가락을 칸만큼 옮긴다 · 눌렀다 뗐다 */
  onNudge(du: number, dv: number): void;
  onKeyPress(isDown: boolean): void;
}

const PRESS_KEYS: readonly string[] = ["Space", "Enter"];
const NUDGES: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** 입력을 듣는 것 */
export class Controls {
  /** 닿아 있는 손가락(두 번째 손가락은 듣지 않는다) */
  private finger: number | null = null;
  private isKeyDown = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly on: ControlHandlers,
  ) {
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("contextmenu", this.onMenu);
    addEventListener("pointerup", this.onUp);
    addEventListener("pointercancel", this.onUp);
    addEventListener("keydown", this.onKeyDown);
    addEventListener("keyup", this.onKeyUp);
    addEventListener("blur", this.onBlur);
  }

  dispose() {
    const { canvas } = this;
    canvas.removeEventListener("pointerdown", this.onDown);
    canvas.removeEventListener("pointermove", this.onMove);
    canvas.removeEventListener("contextmenu", this.onMenu);
    removeEventListener("pointerup", this.onUp);
    removeEventListener("pointercancel", this.onUp);
    removeEventListener("keydown", this.onKeyDown);
    removeEventListener("keyup", this.onKeyUp);
    removeEventListener("blur", this.onBlur);
  }

  /* ─── 내부 ─────────────────────────── */

  private readonly onDown = (e: PointerEvent) => {
    if (e.button !== 0 || this.finger !== null) return;
    this.finger = e.pointerId;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {}
    this.on.onRub(e.clientX, e.clientY);
  };
  private readonly onMove = (e: PointerEvent) => {
    if (e.pointerId !== this.finger) return;
    // 한 프레임 사이에 지나간 자리를 다 받는다 — 빨리 그어도 건너뛰지 않게
    const passed = e.getCoalescedEvents?.() ?? [];
    for (const step of passed) this.on.onRub(step.clientX, step.clientY);
    this.on.onRub(e.clientX, e.clientY);
  };
  // 알림이나 시스템 손짓이 가로챈 손가락도 뗀 것으로 친다(누르던 방울은 그냥 도로 부푼다)
  private readonly onUp = (e: PointerEvent) => {
    if (e.pointerId !== this.finger) return;
    this.finger = null;
    this.on.onLift();
  };
  private readonly onBlur = () => {
    if (this.finger === null && !this.isKeyDown) return;
    this.finger = null;
    this.isKeyDown = false;
    this.on.onLift();
  };
  // 길게 눌러 뜨는 메뉴는 큰 방울을 누르는 손을 가로챈다
  private readonly onMenu = (e: Event) => e.preventDefault();

  private readonly onKeyDown = (e: KeyboardEvent) => {
    const nudge = NUDGES[e.code],
      isPress = PRESS_KEYS.includes(e.code);
    if (!nudge && !isPress) return;
    if (e.metaKey || e.ctrlKey || e.altKey || !isOnTop(this.canvas)) return;
    // 단추에 초점이 있으면 스페이스와 엔터는 그 단추의 키다
    if (isPress && isForButton(e)) return;
    e.preventDefault();
    if (nudge) this.on.onNudge(nudge[0], nudge[1]);
    if (!isPress || e.repeat) return;
    this.isKeyDown = true;
    this.on.onKeyPress(true);
  };
  private readonly onKeyUp = (e: KeyboardEvent) => {
    if (!PRESS_KEYS.includes(e.code) || !this.isKeyDown) return;
    this.isKeyDown = false;
    this.on.onKeyPress(false);
  };
}
