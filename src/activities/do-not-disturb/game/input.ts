import { isForButton, isOnTop } from "@/lib/game-kit/input";

// 손가락과 키보드. 손가락은 닿은 순간부터 뗄 때까지가 한 획이다(먼저 닿은 손가락 하나만 따라간다).
// 키보드는 위·아래로 긋는 높이를 옮기고, 스페이스는 가로로 끝까지, 왼쪽·오른쪽은 그 절반만 긋는다

/** 키보드로 긋는 자리: 전체 · 왼쪽 절반 · 오른쪽 절반 */
export type KeySlash = "all" | "left" | "right";

/** 손짓이 알리는 것 */
export interface InputHandlers {
  /** 캔버스의 그 자리(px)에 닿았다 */
  onStart(x: number, y: number): void;
  /** 닿은 채로 그 자리(px)까지 그었다 */
  onMove(x: number, y: number): void;
  onEnd(): void;
  /** 키보드로 그었다 */
  onKeySlash(where: KeySlash): void;
}

const SLASH_KEYS: Readonly<Record<string, KeySlash>> = {
  Space: "all",
  Enter: "all",
  ArrowLeft: "left",
  ArrowRight: "right",
};
const AIM_KEYS: Readonly<Record<string, number>> = { ArrowUp: 1, ArrowDown: -1 };

/** 손가락과 키보드 */
export class Input {
  /** 키보드로 높이를 옮기는 방향(위 1, 아래 -1, 가만히 0) */
  aim = 0;
  /** 키보드를 쓴 적이 있나 — 그때부터 긋는 높이의 선을 보인다 */
  hasKeyboard = false;
  private finger: number | null = null;
  private readonly aiming = new Set<string>();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly on: InputHandlers,
  ) {
    // 긋는 동안 화면이 밀리거나 확대되거나 글자가 잡히지 않게
    canvas.style.touchAction = "none";
    canvas.style.userSelect = "none";
    canvas.style.setProperty("-webkit-user-select", "none");
    canvas.style.setProperty("-webkit-touch-callout", "none");
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("contextmenu", this.onMenu);
    for (const type of ["pointerup", "pointercancel"] as const)
      addEventListener(type, this.onPointerUp);
    addEventListener("keydown", this.onKeyDown);
    addEventListener("keyup", this.onKeyUp);
    addEventListener("blur", this.onBlur);
  }

  /** 듣기를 그친다 */
  dispose() {
    const { canvas } = this;
    canvas.style.touchAction = "";
    canvas.style.userSelect = "";
    canvas.style.removeProperty("-webkit-user-select");
    canvas.style.removeProperty("-webkit-touch-callout");
    canvas.removeEventListener("pointerdown", this.onPointerDown);
    canvas.removeEventListener("pointermove", this.onPointerMove);
    canvas.removeEventListener("contextmenu", this.onMenu);
    for (const type of ["pointerup", "pointercancel"] as const)
      removeEventListener(type, this.onPointerUp);
    removeEventListener("keydown", this.onKeyDown);
    removeEventListener("keyup", this.onKeyUp);
    removeEventListener("blur", this.onBlur);
  }

  /* ─── 내부 ─────────────────────────── */

  private readonly onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 || this.finger !== null) return;
    this.finger = e.pointerId;
    // 손가락이 캔버스 밖(단추 위)으로 나가도 획이 이어지게
    this.canvas.setPointerCapture?.(e.pointerId);
    const { left, top } = this.canvas.getBoundingClientRect();
    const x = e.clientX - left,
      y = e.clientY - top;
    this.on.onStart(x, y);
  };
  private readonly onPointerMove = (e: PointerEvent) => {
    if (e.pointerId !== this.finger) return;
    const { left, top } = this.canvas.getBoundingClientRect();
    // 한 프레임 사이에 온 움직임을 모두 이어 긋는다 — 빠른 손도 알림을 건너뛰지 않는다
    const merged = e.getCoalescedEvents?.() ?? [],
      steps = merged.length > 0 ? merged : [e];
    for (const step of steps) {
      const x = step.clientX - left,
        y = step.clientY - top;
      this.on.onMove(x, y);
    }
  };
  private readonly onPointerUp = (e: PointerEvent) => {
    if (e.pointerId !== this.finger) return;
    this.finger = null;
    this.on.onEnd();
  };
  private readonly onBlur = () => {
    this.aiming.clear();
    this.aim = 0;
    if (this.finger === null) return;
    this.finger = null;
    this.on.onEnd();
  };
  // 길게 눌러 뜨는 메뉴는 손을 뗀 것을 삼킨다
  private readonly onMenu = (e: Event) => e.preventDefault();
  private readonly onKeyDown = (e: KeyboardEvent) => {
    // 브라우저의 단축키(뒤로 가기 등)는 건드리지 않는다
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const slash = SLASH_KEYS[e.code],
      aim = AIM_KEYS[e.code];
    if ((!slash && !aim) || !isOnTop(this.canvas) || isForButton(e)) return;
    e.preventDefault();
    this.hasKeyboard = true;
    if (aim) {
      this.aiming.add(e.code);
      this.aim = aim;
    }
    if (slash && !e.repeat) this.on.onKeySlash(slash);
  };
  private readonly onKeyUp = (e: KeyboardEvent) => {
    if (!this.aiming.delete(e.code)) return;
    const [left] = this.aiming;
    this.aim = left ? AIM_KEYS[left] : 0;
  };
}
