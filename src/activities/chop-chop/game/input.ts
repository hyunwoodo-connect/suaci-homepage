import { isOnTop } from "@/lib/game-kit/input";

import type { Side } from "./rules";

// 손: 화면의 왼쪽 반·오른쪽 반을 누르는 것과 ←/→ 키를 '그쪽에서 친다'로 바꾼다.
// 두 엄지로 번갈아 치므로 손가락마다 따로 듣는다(먼저 닿은 손가락이 남아 있어도 다음 손가락은 친 것이다)

const LEFT_KEYS: readonly string[] = ["ArrowLeft", "KeyA"],
  RIGHT_KEYS: readonly string[] = ["ArrowRight", "KeyD"];

/** 입력을 듣는 것 */
export class Taps {
  constructor(
    private readonly canvas: HTMLCanvasElement,
    /** side 쪽을 눌렀다. at: 누른 자리(캔버스 안 px, 키보드는 null) */
    private readonly onTap: (side: Side, at: { x: number; y: number } | null) => void,
  ) {
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("contextmenu", this.onMenu);
    addEventListener("keydown", this.onKey);
  }

  dispose() {
    this.canvas.removeEventListener("pointerdown", this.onDown);
    this.canvas.removeEventListener("contextmenu", this.onMenu);
    removeEventListener("keydown", this.onKey);
  }

  /* ─── 내부 ─────────────────────────── */

  private readonly onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const box = this.canvas.getBoundingClientRect();
    const x = e.clientX - box.left,
      y = e.clientY - box.top;
    const side: Side = x < box.width / 2 ? -1 : 1;
    this.onTap(side, { x, y });
  };
  // 길게 눌러 뜨는 메뉴가 다음 손길을 삼키지 않게
  private readonly onMenu = (e: Event) => e.preventDefault();

  private readonly onKey = (e: KeyboardEvent) => {
    const isLeft = LEFT_KEYS.includes(e.code),
      isRight = RIGHT_KEYS.includes(e.code);
    if (!isLeft && !isRight) return;
    if (e.metaKey || e.ctrlKey || e.altKey || !isOnTop(this.canvas)) return;
    e.preventDefault();
    // 누르고 있어 되풀이되는 키는 친 것이 아니다
    if (e.repeat) return;
    const side: Side = isLeft ? -1 : 1;
    this.onTap(side, null);
  };
}
