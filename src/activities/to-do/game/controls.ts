import { isOnTop } from "@/lib/game-kit/input";

// 손: 손가락·마우스·키보드를 '처음 닿았다·이만큼 밀었다·여기를 가리킨다'로 바꾼다.
// 손가락은 화면 어디를 끌어도 민 만큼만 옮긴다 — 쿠션을 손가락으로 덮지 않아도 된다

/** 손이 시키는 것 */
export interface ControlHandlers {
  /** 처음 닿았다(공을 쏜다) */
  onTouch(): void;
  /** 손가락이 가로로 이만큼(px) 밀었다 */
  onDrag(px: number): void;
  /** 마우스가 캔버스의 이 가로 자리(px)를 가리킨다 */
  onPoint(px: number): void;
}

const LEFT_KEYS: readonly string[] = ["ArrowLeft", "KeyA"],
  RIGHT_KEYS: readonly string[] = ["ArrowRight", "KeyD"];

/** 입력을 듣는 것 */
export class Controls {
  /** 끌고 있는 손가락(두 번째 손가락은 듣지 않는다)과 그 마지막 자리 */
  private finger: number | null = null;
  private lastX = 0;
  private readonly keys = new Set<string>();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly on: ControlHandlers,
  ) {
    // 끄는 동안 페이지가 밀리거나 글자가 골라지지 않게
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

  /** 화살표 키로 미는 쪽(-1, 0, 1) */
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
    if (e.button !== 0) return;
    this.on.onTouch();
    if (e.pointerType === "mouse") {
      this.point(e);
      return;
    }
    if (this.finger !== null) return;
    this.finger = e.pointerId;
    this.lastX = e.clientX;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {}
  };
  private readonly onMove = (e: PointerEvent) => {
    // 마우스는 누르지 않아도 그 자리를 따라온다 — 손가락은 닿아서 민 만큼만
    if (e.pointerType === "mouse") {
      this.point(e);
      return;
    }
    if (e.pointerId !== this.finger) return;
    const moved = e.clientX - this.lastX;
    this.lastX = e.clientX;
    this.on.onDrag(moved);
  };
  // 뗐거나, 알림이나 시스템 손짓이 가로챘다 — 어느 쪽이든 다음 손가락을 받는다
  private readonly onUp = (e: PointerEvent) => {
    if (e.pointerId === this.finger) this.finger = null;
  };
  private readonly onBlur = () => {
    this.finger = null;
    this.keys.clear();
  };
  // 길게 눌러 뜨는 메뉴는 끌던 손가락을 삼킨다
  private readonly onMenu = (e: Event) => e.preventDefault();

  private point(e: PointerEvent) {
    const { left } = this.canvas.getBoundingClientRect();
    const x = e.clientX - left;
    this.on.onPoint(x);
  }

  private readonly onKeyDown = (e: KeyboardEvent) => {
    const { code } = e;
    const isMove = LEFT_KEYS.includes(code) || RIGHT_KEYS.includes(code);
    if (!isMove) return;
    // 브라우저 단축키(뒤로 가기 등)와 덮인 화면의 키는 건드리지 않는다
    if (e.metaKey || e.ctrlKey || e.altKey || !isOnTop(this.canvas)) return;
    e.preventDefault();
    this.keys.add(code);
    if (!e.repeat) this.on.onTouch();
  };
  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };
}
