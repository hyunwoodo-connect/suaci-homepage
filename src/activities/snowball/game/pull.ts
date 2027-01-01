import type { Stick } from "./hud";
import { PULL } from "./hud";

// 손이 끄는 쪽을 읽는다: 누른 데서 끈 만큼이 곧 굴리는 쪽과 세기다. 화살표 키도 같은 값을 낸다

/** 이보다(px) 짧게 끌면 안 끈 것 — 톡 누르기로는 구르지 않는다 */
const DEAD = 7;
const KEYS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** 끄는 손 */
export class Pull {
  private touch: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  private readonly held = new Set<string>();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly stick: Stick,
  ) {}

  /** 손이 닿아 있나 */
  get isDown(): boolean {
    return this.touch !== null;
  }

  /** 끄는 쪽(-1..1). 톡 누르거나 가만히 누르고만 있으면 0 이다 */
  get want(): { x: number; z: number } {
    if (this.touch) {
      const { dx, dy } = this.touch;
      if (Math.hypot(dx, dy) < DEAD) return { x: 0, z: 0 };
      return { x: dx / PULL, z: dy / PULL };
    }
    let x = 0,
      z = 0;
    for (const name of this.held) {
      x += KEYS[name][0];
      z += KEYS[name][1];
    }
    return { x, z };
  }

  /** 손이 닿았다 */
  press(e: PointerEvent) {
    if (this.touch) return;
    this.touch = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    this.show();
  }

  /** 손이 움직였다. 끌기 시작했으면 true */
  move(e: PointerEvent): boolean {
    const { touch } = this;
    if (!touch || touch.id !== e.pointerId) return false;
    touch.dx = e.clientX - touch.x;
    touch.dy = e.clientY - touch.y;
    const long = Math.hypot(touch.dx, touch.dy);
    // 멀리 끌면 고리가 따라온다 — 어느 쪽으로든 바로 꺾을 수 있게
    if (long > PULL) {
      const share = PULL / long;
      touch.dx *= share;
      touch.dy *= share;
      touch.x = e.clientX - touch.dx;
      touch.y = e.clientY - touch.dy;
    }
    this.show();
    return long > DEAD;
  }

  /** 손을 뗐다 */
  release(e: PointerEvent) {
    if (this.touch?.id === e.pointerId) this.drop();
  }

  /** 화살표 키. 이 게임이 쓰는 키면 true */
  key(name: string, isDown: boolean): boolean {
    if (!KEYS[name]) return false;
    if (isDown) this.held.add(name);
    else this.held.delete(name);
    return true;
  }

  /** 손을 놓은 것으로 친다 */
  drop() {
    this.touch = null;
    this.held.clear();
    this.stick.hide();
  }

  /* ─── 내부 ─────────────────────────── */

  private show() {
    const { touch } = this;
    if (!touch) return;
    const box = this.canvas.getBoundingClientRect(),
      at = { x: touch.x - box.left, y: touch.y - box.top };
    this.stick.show(at, touch.dx, touch.dy);
  }
}
