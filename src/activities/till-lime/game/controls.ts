import { isForButton, isOnTop } from "@/lib/game-kit/input";

// 손: 손가락·마우스·키보드를 '겨눈다·놓는다·흔든다' 셋으로 바꾼다

/** 손이 시키는 것 */
export interface ControlHandlers {
  /** 처음 닿았다 */
  onTouch(): void;
  /** 캔버스의 가로 자리(px)를 겨눈다 */
  onAim(px: number): void;
  onDrop(): void;
  onShake(): void;
}

const DROP_KEYS: readonly string[] = ["Space", "ArrowDown", "Enter"];
const SHAKE_KEYS: readonly string[] = ["ArrowUp", "KeyS"];
const LEFT_KEY = "ArrowLeft",
  RIGHT_KEY = "ArrowRight";

/** 입력을 듣는 것 */
export class Controls {
  /** 겨누고 있는 손가락(두 번째 손가락은 듣지 않는다) */
  private finger: number | null = null;
  private readonly keys = new Set<string>();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly on: ControlHandlers,
  ) {
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("contextmenu", this.onMenu);
    addEventListener("pointerup", this.onUp);
    addEventListener("pointercancel", this.onCancel);
    addEventListener("keydown", this.onKeyDown);
    addEventListener("keyup", this.onKeyUp);
    addEventListener("blur", this.onBlur);
  }

  /** 화살표 키로 미는 쪽(-1, 0, 1) */
  get push(): number {
    const isRight = this.keys.has(RIGHT_KEY),
      isLeft = this.keys.has(LEFT_KEY);
    return Number(isRight) - Number(isLeft);
  }

  dispose() {
    const { canvas } = this;
    canvas.removeEventListener("pointerdown", this.onDown);
    canvas.removeEventListener("pointermove", this.onMove);
    canvas.removeEventListener("contextmenu", this.onMenu);
    removeEventListener("pointerup", this.onUp);
    removeEventListener("pointercancel", this.onCancel);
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
    this.on.onTouch();
    this.aim(e);
  };
  private readonly onMove = (e: PointerEvent) => {
    // 마우스는 누르지 않아도 따라온다 — 손가락은 닿아 있을 때만
    const isHovering = e.pointerType === "mouse" && this.finger === null;
    if (isHovering || e.pointerId === this.finger) this.aim(e);
  };
  private readonly onUp = (e: PointerEvent) => {
    if (e.pointerId !== this.finger) return;
    this.finger = null;
    this.aim(e);
    this.on.onDrop();
  };
  // 알림이나 시스템 손짓이 가로챈 손가락은 놓은 것이 아니다
  private readonly onCancel = (e: PointerEvent) => {
    if (e.pointerId === this.finger) this.finger = null;
  };
  private readonly onBlur = () => {
    this.finger = null;
    this.keys.clear();
  };
  // 길게 눌러 뜨는 메뉴는 손을 뗀 것을 삼킨다
  private readonly onMenu = (e: Event) => e.preventDefault();

  private aim(e: PointerEvent) {
    const { left } = this.canvas.getBoundingClientRect();
    const px = e.clientX - left;
    this.on.onAim(px);
  }

  private readonly onKeyDown = (e: KeyboardEvent) => {
    const { code } = e;
    const isDrop = DROP_KEYS.includes(code),
      isShake = SHAKE_KEYS.includes(code),
      isMove = code === LEFT_KEY || code === RIGHT_KEY;
    if (!isDrop && !isShake && !isMove) return;
    if (e.metaKey || e.ctrlKey || e.altKey || !isOnTop(this.canvas)) return;
    // 단추에 초점이 있으면 스페이스와 엔터는 그 단추의 키다
    if (isDrop && isForButton(e)) return;
    e.preventDefault();
    if (isMove) this.keys.add(code);
    if (e.repeat) return;
    this.on.onTouch();
    if (isDrop) this.on.onDrop();
    if (isShake) this.on.onShake();
  };
  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };
}
