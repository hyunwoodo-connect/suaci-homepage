import { isForButton, isOnTop } from "@/lib/game-kit/input";

import type { Swipe, Throw } from "./flick";
import { YAW_LIMIT, fullSwipe, throwOf } from "./flick";

// 손짓 받기: 화면 어디든 누른 자리가 기준이고, 거기서 민 만큼이 던지기다(종이를 직접 잡지 않으니 손가락이 가리지 않는다).
// 키보드는 화살표로 겨누고 스페이스로 던진다

/** 화살표 한 번에 바뀌는 각(라디안)과 세기 */
const KEY_YAW = 0.02,
  KEY_POWER = 0.02;
const AIM_KEYS: readonly string[] = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
const THROW_KEYS: readonly string[] = ["Space", "Enter"];

/** 손짓이 알리는 것 */
export interface ControlHandlers {
  /** 누르거나 키를 건드렸다(첫 손길) */
  onTouch(): void;
  /** 던졌다 */
  onThrow(input: Throw): void;
}

/** 손짓 */
export class Controls {
  /** 누르고 있는 자리와 지금 손가락의 자리(px, 캔버스 기준). 안 누르고 있으면 null */
  from: { x: number; y: number } | null = null;
  to = { x: 0, y: 0 };
  /** 키보드로 겨누는 중인 던지기(키를 한 번이라도 쓴 뒤) */
  private keyAim: Throw | null = null;
  private pointer = -1;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly on: ControlHandlers,
  ) {
    // 밀어도 페이지가 스크롤·확대되지 않게
    canvas.style.touchAction = "none";
    canvas.style.userSelect = "none";
    canvas.style.setProperty("-webkit-user-select", "none");
    canvas.style.setProperty("-webkit-touch-callout", "none");
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("contextmenu", this.onMenu);
    addEventListener("pointermove", this.onMove);
    addEventListener("pointerup", this.onUp);
    addEventListener("pointercancel", this.onCancel);
    addEventListener("keydown", this.onKey);
    addEventListener("blur", this.onBlur);
  }

  /** 지금 겨누고 있는 던지기(미리 그릴 것). 겨누고 있지 않으면 null */
  get aim(): Throw | null {
    if (!this.from) return this.keyAim;
    const full = this.full(),
      swipe = this.swipe();
    return throwOf(swipe, full);
  }

  /** 누르고 있나(아직 밀지 않았어도) */
  get isHeld(): boolean {
    return this.from !== null;
  }

  /** 키보드 겨눔을 그 던지기에서 시작하게 한다(통이 옮겨 가면 그쪽을 보게) */
  suggest(input: Throw) {
    if (this.keyAim) this.keyAim = { ...input };
  }

  /** 듣기를 그친다 */
  dispose() {
    this.canvas.removeEventListener("pointerdown", this.onDown);
    this.canvas.removeEventListener("contextmenu", this.onMenu);
    removeEventListener("pointermove", this.onMove);
    removeEventListener("pointerup", this.onUp);
    removeEventListener("pointercancel", this.onCancel);
    removeEventListener("keydown", this.onKey);
    removeEventListener("blur", this.onBlur);
  }

  /* ─── 내부 ─────────────────────────── */

  private full(): number {
    return fullSwipe(this.canvas.clientWidth, this.canvas.clientHeight);
  }

  private swipe(): Swipe {
    const from = this.from ?? this.to;
    return { right: this.to.x - from.x, up: from.y - this.to.y };
  }

  private spot(e: PointerEvent) {
    const box = this.canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  }

  private readonly onDown = (e: PointerEvent) => {
    // 두 번째 손가락은 첫 손가락의 손짓을 흩뜨리지 않는다
    if (e.button !== 0 || this.from) return;
    this.pointer = e.pointerId;
    this.from = this.spot(e);
    this.to = { ...this.from };
    this.keyAim = null;
    this.on.onTouch();
  };

  private readonly onMove = (e: PointerEvent) => {
    if (e.pointerId !== this.pointer || !this.from) return;
    this.to = this.spot(e);
  };

  private readonly onUp = (e: PointerEvent) => {
    if (e.pointerId !== this.pointer || !this.from) return;
    this.to = this.spot(e);
    const input = this.aim;
    this.from = null;
    this.pointer = -1;
    if (input) this.on.onThrow(input);
  };

  // 전화가 오거나 손짓을 브라우저가 가져가면 던지지 않고 놓는다
  private readonly onCancel = (e: PointerEvent) => {
    if (e.pointerId !== this.pointer) return;
    this.from = null;
    this.pointer = -1;
  };

  private readonly onBlur = () => {
    this.from = null;
    this.pointer = -1;
  };

  // 길게 눌러 뜨는 메뉴는 손을 뗀 것을 삼킨다
  private readonly onMenu = (e: Event) => e.preventDefault();

  private readonly onKey = (e: KeyboardEvent) => {
    // 브라우저 단축키(⌘←, Ctrl+Enter …)는 건드리지 않는다
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const isAim = AIM_KEYS.includes(e.code),
      isThrow = THROW_KEYS.includes(e.code);
    if ((!isAim && !isThrow) || !isOnTop(this.canvas) || isForButton(e)) return;
    e.preventDefault();
    this.on.onTouch();
    const aim = this.keyAim ?? { yaw: 0, power: 0.3 };
    if (e.code === "ArrowLeft") aim.yaw -= KEY_YAW;
    if (e.code === "ArrowRight") aim.yaw += KEY_YAW;
    if (e.code === "ArrowUp") aim.power += KEY_POWER;
    if (e.code === "ArrowDown") aim.power -= KEY_POWER;
    aim.power = clamp(aim.power, 0, 1);
    aim.yaw = clamp(aim.yaw, -YAW_LIMIT, YAW_LIMIT);
    this.keyAim = aim;
    if (isThrow && !e.repeat) this.on.onThrow({ ...aim });
  };
}

/* ─── 내부 ─────────────────────────── */

function clamp(value: number, low: number, high: number): number {
  const capped = Math.min(high, value);
  return Math.max(low, capped);
}
