import { isForButton, isOnTop } from "@/lib/game-kit/input";

/** 오르는 키 */
const KEYS: readonly string[] = ["Space", "ArrowUp", "KeyW"];

/** 손과 키를 읽어 알린다: 하나라도 누르고 있으면 누른 것이다(두 손가락·키와 손을 섞어도 된다) */
export class Controls {
  private readonly fingers = new Set<number>();
  private readonly keys = new Set<string>();
  /** 캔버스의 원래 touch-action — 치울 때 돌려놓는다 */
  private readonly touchAction: string;

  /** onHold: 누르기 시작했다(true)·모두 뗐다(false) */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly onHold: (isHolding: boolean) => void,
  ) {
    this.touchAction = canvas.style.touchAction;
    // 꾹 누른 손가락이 화면을 끌거나 확대하지 않게
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("contextmenu", this.onMenu);
    for (const type of ["pointerup", "pointercancel"] as const) addEventListener(type, this.onUp);
    addEventListener("keydown", this.onKeyDown);
    addEventListener("keyup", this.onKeyUp);
    addEventListener("blur", this.onBlur);
    document.addEventListener("visibilitychange", this.onBlur);
  }

  /** 듣기를 그친다 */
  dispose() {
    this.canvas.style.touchAction = this.touchAction;
    this.canvas.removeEventListener("pointerdown", this.onDown);
    this.canvas.removeEventListener("contextmenu", this.onMenu);
    for (const type of ["pointerup", "pointercancel"] as const)
      removeEventListener(type, this.onUp);
    removeEventListener("keydown", this.onKeyDown);
    removeEventListener("keyup", this.onKeyUp);
    removeEventListener("blur", this.onBlur);
    document.removeEventListener("visibilitychange", this.onBlur);
  }

  /* ─── 내부 ─────────────────────────── */

  private get isHolding(): boolean {
    return this.fingers.size + this.keys.size > 0;
  }

  private change(apply: () => void) {
    const before = this.isHolding;
    apply();
    if (this.isHolding !== before) this.onHold(this.isHolding);
  }

  private readonly onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    this.change(() => this.fingers.add(e.pointerId));
  };

  private readonly onUp = (e: PointerEvent) => {
    this.change(() => this.fingers.delete(e.pointerId));
  };

  private readonly onKeyDown = (e: KeyboardEvent) => {
    if (!KEYS.includes(e.code) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (!isOnTop(this.canvas)) return;
    // 나가기·소리 단추에 초점이 있으면 스페이스는 그 단추의 키다
    if (e.code === "Space" && isForButton(e)) return;
    e.preventDefault();
    if (!e.repeat) this.change(() => this.keys.add(e.code));
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.change(() => this.keys.delete(e.code));
  };

  // 창을 떠나면 뗀 것으로 친다 — 돌아왔을 때 혼자 오르고 있지 않게
  private readonly onBlur = () => {
    this.change(() => {
      this.fingers.clear();
      this.keys.clear();
    });
  };

  // 길게 눌러 뜨는 메뉴는 손을 뗀 것을 삼킨다
  private readonly onMenu = (e: Event) => e.preventDefault();
}
