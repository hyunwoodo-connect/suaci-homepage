import { clamp } from "@/lib/game-kit/maths";

import type { Lens } from "./camera";
import { share } from "./measure";
import type { Links } from "./rules";

// 새총처럼 뒤로 당기는 손: 화면 어디서 당겨도 되고, 손가락의 반대쪽으로 공이 간다. 방향키로도 겨눈다

/** 이만큼(px) 당겨야 친다 — 그 안에서 떼면 없던 일 · 이만큼 당기면 가장 세다 */
const LEAST = 22,
  MOST = 165;

/** 겨눈 샷: 앞(y)에서 오른쪽으로 잰 각(라디안) · 세기(0..1) */
export interface Shot {
  angle: number;
  power: number;
}

/** 당기는 손 */
export class Pull {
  private finger: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  /** 방향키로 겨눈 샷 */
  private keyed: Shot | null = null;

  constructor(private readonly lens: Lens) {}

  /** 손가락이 닿아 있다 */
  get isHeld(): boolean {
    return this.finger !== null;
  }
  /** 손가락으로든 키로든 겨누는 중이다 */
  get isAiming(): boolean {
    return this.isHeld || this.keyed !== null;
  }

  drop() {
    this.finger = null;
    this.keyed = null;
  }

  /** 손가락을 놓친다(키로 겨눈 것은 둔다) */
  lose() {
    this.finger = null;
  }

  press(e: PointerEvent) {
    this.finger = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
  }

  move(e: PointerEvent) {
    const { finger } = this;
    if (finger?.id !== e.pointerId) return;
    finger.dx = e.clientX - finger.x;
    finger.dy = e.clientY - finger.y;
  }

  /** 손을 뗐다: 친 샷, 너무 짧게 당겼으면 "tap", 이 손가락이 아니면 null */
  release(e: PointerEvent, links: Links): Shot | "tap" | null {
    if (this.finger?.id !== e.pointerId) return null;
    this.move(e);
    const shot = e.type === "pointercancel" ? null : this.pulled(links);
    this.finger = null;
    return shot ?? "tap";
  }

  /** 방향키로 돌리고 세기를 바꾼다 */
  steer(turn: number, more: number) {
    const { angle, power } = this.keyed ?? { angle: 0, power: 0.45 },
      wanted = power + more * 0.04;
    this.keyed = { angle: angle + turn * 0.05, power: clamp(wanted, 0, 1) };
  }

  /** 키로 겨눈 샷을 친다 */
  fireKeyed(): Shot | null {
    const { keyed } = this;
    this.keyed = null;
    return keyed;
  }

  /** 지금 겨눈 샷. 화면에서 손가락의 반대쪽이 바닥의 어느 쪽인지 비춰 본다 */
  pulled(links: Links): Shot | null {
    const { finger } = this;
    if (!finger) return this.keyed;
    const long = Math.hypot(finger.dx, finger.dy);
    if (long < LEAST) return null;
    const spot = links.restSpot() ?? links.ball,
      here = this.lens.onPage(spot.x, spot.y),
      px = here.x - (finger.dx / long) * 24,
      py = here.y - (finger.dy / long) * 24,
      there = this.lens.onGround(px, py),
      dx = there.x - spot.x,
      dy = there.y - spot.y;
    return { angle: Math.atan2(dx, dy), power: share(long, LEAST, MOST) };
  }

  /** 그 샷을 하려면 손가락을 어디로 끌어야 하나(px) */
  dragFor({ angle, power }: Shot, links: Links): { x: number; y: number } {
    const spot = links.restSpot() ?? links.ball,
      here = this.lens.onPage(spot.x, spot.y),
      x = spot.x + Math.sin(angle) * 0.3,
      y = spot.y + Math.cos(angle) * 0.3,
      there = this.lens.onPage(x, y),
      dx = here.x - there.x,
      dy = here.y - there.y,
      long = Math.hypot(dx, dy) || 1,
      far = LEAST + power * (MOST - LEAST);
    return { x: (dx / long) * far, y: (dy / long) * far };
  }
}
