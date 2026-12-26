import { isForButton, isOnTop } from "@/lib/game-kit/input";

// 누르고 있기: 손가락이든 마우스든 키든 하나라도 눌려 있으면 걷는다. 게임에 온 것이 아닌 누름(단추·덮인 화면)은 거른다

/** 걷는 키 */
const WALK_KEYS: readonly string[] = ["Space", "ArrowUp"];

/** 지금 누르고 있나 */
export class Hold {
  /** 지금 누르고 있는 손가락과 키 */
  private readonly held = new Set<number | string>();

  constructor(private readonly canvas: HTMLCanvasElement) {
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("contextmenu", this.onMenu);
    for (const type of ["pointerup", "pointercancel"] as const)
      addEventListener(type, this.onPointerUp);
    addEventListener("keydown", this.onKeyDown);
    addEventListener("keyup", this.onKeyUp);
    addEventListener("blur", this.onBlur);
  }

  get isOn(): boolean {
    return this.held.size > 0;
  }

  /** 듣기를 그친다 */
  dispose() {
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("contextmenu", this.onMenu);
    for (const type of ["pointerup", "pointercancel"] as const)
      removeEventListener(type, this.onPointerUp);
    removeEventListener("keydown", this.onKeyDown);
    removeEventListener("keyup", this.onKeyUp);
    removeEventListener("blur", this.onBlur);
  }

  /* ─── 내부 ─────────────────────────── */

  private readonly onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    this.held.add(e.pointerId);
  };
  private readonly onPointerUp = (e: PointerEvent) => {
    this.held.delete(e.pointerId);
  };
  private readonly onKeyDown = (e: KeyboardEvent) => {
    if (!WALK_KEYS.includes(e.code) || !isOnTop(this.canvas)) return;
    // 나가기·소리 단추나 시작 화면에 초점이 있으면 그 단추의 키다
    if (isForButton(e)) return;
    e.preventDefault();
    this.held.add(e.code);
  };
  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.held.delete(e.code);
  };
  private readonly onBlur = () => this.held.clear();
  // 길게 눌러 뜨는 메뉴는 손을 뗀 것을 삼킨다
  private readonly onMenu = (e: Event) => e.preventDefault();
}
