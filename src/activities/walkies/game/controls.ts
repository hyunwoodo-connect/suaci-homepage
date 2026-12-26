import { isForButton, isOnTop } from "@/lib/game-kit/input";

import type { Move, Swipe } from "./swipe";
import { moveOfKey, moveSwipe, startSwipe } from "./swipe";

/** 손과 키를 읽어 알린다: 손가락마다 따로 재서 두 엄지로 번갈아 밀어도 된다 */
export class Controls {
  private readonly swipes = new Map<number, Swipe>();
  /** 캔버스의 원래 touch-action — 치울 때 돌려놓는다 */
  private readonly touchAction: string;

  /** onTouch: 손이 닿거나 놀이 키를 눌렀다(판의 첫 손길), onMove: 한 번 밀었다, onTap: 밀지 않고 뗐다 */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly onTouch: () => void,
    private readonly onMove: (move: Move) => void,
    private readonly onTap: () => void,
  ) {
    this.touchAction = canvas.style.touchAction;
    // 밀기를 브라우저가 화면 넘기기로 가져가지 않게
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("contextmenu", this.onMenu);
    addEventListener("pointermove", this.onDrag);
    addEventListener("pointerup", this.onUp);
    addEventListener("pointercancel", this.onCancel);
    addEventListener("keydown", this.onKey);
    addEventListener("blur", this.onBlur);
  }

  /** 듣기를 그친다 */
  dispose() {
    this.canvas.style.touchAction = this.touchAction;
    this.canvas.removeEventListener("pointerdown", this.onDown);
    this.canvas.removeEventListener("contextmenu", this.onMenu);
    removeEventListener("pointermove", this.onDrag);
    removeEventListener("pointerup", this.onUp);
    removeEventListener("pointercancel", this.onCancel);
    removeEventListener("keydown", this.onKey);
    removeEventListener("blur", this.onBlur);
  }

  /* ─── 내부 ─────────────────────────── */

  private readonly onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const swipe = startSwipe(e.clientX, e.clientY);
    this.swipes.set(e.pointerId, swipe);
    this.onTouch();
  };

  private readonly onDrag = (e: PointerEvent) => {
    const swipe = this.swipes.get(e.pointerId);
    if (!swipe) return;
    const move = moveSwipe(swipe, e.clientX, e.clientY);
    if (move) this.onMove(move);
  };

  private readonly onUp = (e: PointerEvent) => {
    const swipe = this.swipes.get(e.pointerId);
    this.swipes.delete(e.pointerId);
    if (swipe && swipe.last === null) this.onTap();
  };

  private readonly onCancel = (e: PointerEvent) => {
    this.swipes.delete(e.pointerId);
  };

  private readonly onKey = (e: KeyboardEvent) => {
    const move = moveOfKey(e.code);
    if (!move || e.metaKey || e.ctrlKey || e.altKey || !isOnTop(this.canvas)) return;
    // 나가기·소리 단추에 초점이 있으면 스페이스는 그 단추의 키다(방향키는 단추가 쓰지 않는다)
    if (e.code === "Space" && isForButton(e)) return;
    e.preventDefault();
    if (e.repeat) return;
    this.onTouch();
    this.onMove(move);
  };

  private readonly onBlur = () => this.swipes.clear();
  // 길게 눌러 뜨는 메뉴는 손을 뗀 것을 삼킨다
  private readonly onMenu = (e: Event) => e.preventDefault();
}
