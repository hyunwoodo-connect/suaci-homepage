import { isForButton, isOnTop } from "@/lib/game-kit/input";

// 손: 손가락·마우스·키보드를 '누른다·끈다·뗀다'로 바꾼다. 키보드는 스페이스로 구슬을 집고 놓으며 화살표로 옮긴다

/** 손이 시키는 것 */
export interface ControlHandlers {
  /** 캔버스의 (x, y)px 를 눌렀다. isTouch 면 손가락이다(구슬을 손가락 위로 띄워 보인다) */
  onPress(x: number, y: number, isTouch: boolean): void;
  onDrag(x: number, y: number): void;
  onLift(): void;
  /** 스페이스·엔터: 다음 구슬을 집거나, 든 구슬을 놓는다 */
  onPick(): void;
}

const PICK_KEYS: readonly string[] = ["Space", "Enter"];
const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** 입력을 듣는 것 */
export class Controls {
  /** 누르고 있는 손가락(두 번째 손가락은 듣지 않는다) */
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
    addEventListener("pointercancel", this.onUp);
    addEventListener("keydown", this.onKeyDown);
    addEventListener("keyup", this.onKeyUp);
    addEventListener("blur", this.onBlur);
  }

  /** 화살표 키가 미는 쪽: 옆(-1..1)과 앞뒤(-1..1, +가 내 쪽) */
  get pushX(): number {
    return this.axis(0);
  }

  get pushY(): number {
    return this.axis(1);
  }

  /** 키를 하나라도 누르고 있나(이어폰을 감는다) */
  get isKeyHeld(): boolean {
    return this.keys.size > 0;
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

  private axis(at: 0 | 1): number {
    let sum = 0;
    for (const key of this.keys) sum += ARROWS[key]?.[at] ?? 0;
    return sum;
  }

  private readonly onDown = (e: PointerEvent) => {
    if (e.button !== 0 || this.finger !== null) return;
    this.finger = e.pointerId;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {}
    const { left, top } = this.canvas.getBoundingClientRect();
    const x = e.clientX - left,
      y = e.clientY - top;
    this.on.onPress(x, y, e.pointerType !== "mouse");
  };
  private readonly onMove = (e: PointerEvent) => {
    if (e.pointerId !== this.finger) return;
    const { left, top } = this.canvas.getBoundingClientRect();
    const x = e.clientX - left,
      y = e.clientY - top;
    this.on.onDrag(x, y);
  };
  // 알림이나 시스템 손짓이 손가락을 가로채도(pointercancel) 구슬은 그 자리에 내려놓는다
  private readonly onUp = (e: PointerEvent) => {
    if (e.pointerId !== this.finger) return;
    this.finger = null;
    this.on.onLift();
  };
  private readonly onBlur = () => {
    this.keys.clear();
    if (this.finger === null) return;
    this.finger = null;
    this.on.onLift();
  };
  // 길게 눌러 뜨는 메뉴는 손을 뗀 것을 삼킨다
  private readonly onMenu = (e: Event) => e.preventDefault();

  private readonly onKeyDown = (e: KeyboardEvent) => {
    const { code } = e;
    const isPick = PICK_KEYS.includes(code),
      isArrow = code in ARROWS;
    if (!isPick && !isArrow) return;
    // 브라우저 단축키(⌘←, Alt+← …)는 건드리지 않는다
    if (e.metaKey || e.ctrlKey || e.altKey || !isOnTop(this.canvas)) return;
    // 단추에 초점이 있으면 스페이스와 엔터는 그 단추의 키다
    if (isPick && isForButton(e)) return;
    e.preventDefault();
    this.keys.add(code);
    if (isPick && !e.repeat) this.on.onPick();
  };
  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };
}
