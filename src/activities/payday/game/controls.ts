import { isForButton, isOnTop } from "@/lib/game-kit/input";

// 손: 손가락·마우스·키보드를 '닿았다'와 '얼마나 밀었나'(마우스는 '어디를 가리키나')로 바꾼다.
// 손가락은 닿은 자리와 상관없이 민 만큼만 옮긴다 — 엄지가 받는 사람을 가리지 않게 화면 아래 어디를 끌어도 된다

/** 손이 시키는 것 */
export interface ControlHandlers {
  /** 닿았다(누른 순간) */
  onTouch(): void;
  /** 손가락이 가로로 민 만큼(px) */
  onDrag(px: number): void;
  /** 마우스가 가리키는 캔버스의 가로 자리(px) */
  onAim(px: number): void;
}

const LEFT_KEYS: readonly string[] = ["ArrowLeft", "KeyA"],
  RIGHT_KEYS: readonly string[] = ["ArrowRight", "KeyD"],
  START_KEYS: readonly string[] = ["Space", "Enter"];

/** 입력을 듣는 것 */
export class Controls {
  /** 끌고 있는 손가락(두 번째 손가락은 듣지 않는다)과 그 손가락의 마지막 자리 */
  private finger: number | null = null;
  private lastX = 0;
  private readonly keys = new Set<string>();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly on: ControlHandlers,
  ) {
    // 끄는 동안 화면이 스크롤되거나 당겨 새로고침되지 않게
    canvas.style.touchAction = "none";
    canvas.style.userSelect = "none";
    canvas.style.webkitUserSelect = "none";
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("contextmenu", this.onMenu);
    addEventListener("pointerup", this.onUp);
    addEventListener("pointercancel", this.onUp);
    addEventListener("keydown", this.onKeyDown);
    addEventListener("keyup", this.onKeyUp);
    addEventListener("blur", this.onBlur);
  }

  /** 키보드로 미는 쪽(-1, 0, 1) */
  get push(): number {
    const isRight = RIGHT_KEYS.some((key) => this.keys.has(key)),
      isLeft = LEFT_KEYS.some((key) => this.keys.has(key));
    return Number(isRight) - Number(isLeft);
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
    this.lastX = e.clientX;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {}
    this.on.onTouch();
  };
  private readonly onMove = (e: PointerEvent) => {
    // 마우스는 누르지 않아도 가리키는 자리로 따라온다 — 손가락은 닿아 있을 때 민 만큼만
    if (e.pointerType === "mouse") {
      const { left } = this.canvas.getBoundingClientRect();
      const inCanvas = e.clientX - left;
      this.on.onAim(inCanvas);
      return;
    }
    if (e.pointerId !== this.finger) return;
    const moved = e.clientX - this.lastX;
    this.lastX = e.clientX;
    if (moved !== 0) this.on.onDrag(moved);
  };
  // 알림이나 시스템 손짓이 가로챈 손가락도 뗀 것으로 친다 — 다음 손가락을 바로 듣는다
  private readonly onUp = (e: PointerEvent) => {
    if (e.pointerId === this.finger) this.finger = null;
  };
  private readonly onBlur = () => {
    this.finger = null;
    this.keys.clear();
  };
  // 길게 눌러 뜨는 메뉴는 손을 뗀 것을 삼킨다
  private readonly onMenu = (e: Event) => e.preventDefault();

  private readonly onKeyDown = (e: KeyboardEvent) => {
    const { code } = e;
    const isMove = LEFT_KEYS.includes(code) || RIGHT_KEYS.includes(code),
      isStart = START_KEYS.includes(code);
    if (!isMove && !isStart) return;
    // 브라우저 단축키(뒤로 가기 등)는 건드리지 않는다
    if (e.metaKey || e.ctrlKey || e.altKey || !isOnTop(this.canvas)) return;
    // 단추에 초점이 있으면 스페이스와 엔터는 그 단추의 키다
    if (isStart && isForButton(e)) return;
    e.preventDefault();
    if (isMove) this.keys.add(code);
    if (!e.repeat) this.on.onTouch();
  };
  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };
}
