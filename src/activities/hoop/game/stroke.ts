import type { Slot, Way } from "./rules";

// 손가락이 그은 것을 쓸기로 읽고, 어느 후프를 쓸었는지 가린다(화면의 px 만 안다)

/** 쓸기 하나: 지나온 가운데와 간 만큼(px), 휙 쓴 정도(0~1) */
export interface Flick {
  x: number;
  y: number;
  dx: number;
  dy: number;
  quick: number;
}

/** 화면에 보이는 후프의 자리 */
export interface Spot {
  slot: Slot;
  x: number;
  y: number;
  /** 가로·세로로 걸친 반(px) */
  halfX: number;
  halfY: number;
  /** 힘(0~1) — 비슷한 자리면 급한 것을 고른다 */
  vigor: number;
}

/** 이만큼(px) 움직이면 쓴 것이다 */
const LENGTH = 26;
/** 이만큼(px/ms) 빠르면 가장 세게 쓴 것이다 */
const BRISK = 0.7;
/** 쓸기가 후프가 도는 줄과 이만큼은 나란해야 한다(코사인) */
const ALONG = 0.5;
/** 비스듬한 만큼·힘이 남은 만큼 멀리 있는 것으로 친다(px) */
const SLANT = 60,
  CALM = 46;

/** 손가락 하나의 자취 */
export class Stroke {
  /** 누르고 나서 한 번이라도 쓸었나 */
  isUsed = false;
  private first: { dx: number; dy: number } | null = null;
  /** 되돌아왔다 — 다시 그으면 새 쓸기다 */
  private isTurned = false;

  constructor(
    private x: number,
    private y: number,
    private at: number,
  ) {}

  /** (x, y)로 옮겼다. 쓸기가 되면 준다 */
  move(x: number, y: number, now: number): Flick | null {
    const dx = x - this.x,
      dy = y - this.y,
      long = Math.hypot(dx, dy);
    if (long < LENGTH) return null;
    const since = now - this.at,
      spent = Math.max(8, since),
      brisk = long / spent / BRISK,
      flick = { x: this.x + dx / 2, y: this.y + dy / 2, dx, dy, quick: Math.min(1, brisk) };
    this.x = x;
    this.y = y;
    this.at = now;
    // 떼지 않고 되돌아오는 손은 다음 쓸기를 준비하는 것이다 — 거꾸로 쓴 것으로 보지 않는다
    const isBack = this.first !== null && this.first.dx * dx + this.first.dy * dy < 0;
    if (isBack) {
      this.isTurned = true;
      return null;
    }
    const isNew = !this.isUsed;
    this.first ??= { dx, dy };
    this.isUsed = true;
    // 길게 한 번 그은 것을 여러 번으로 세지 않는다
    if (!isNew && !this.isTurned) return null;
    this.isTurned = false;
    return flick;
  }
}

/** 그 후프가 화면에서 위아래로 도나(팔에 건 것) */
export function isUpright(slot: Slot): boolean {
  return slot === "left" || slot === "right";
}

/** 쓸기가 닿은 후프와 그 방향. 도는 줄과 나란한 것 가운데 가장 가까운 것 */
export function aimFlick(flick: Flick, spots: readonly Spot[]): { slot: Slot; way: Way } | null {
  const long = Math.hypot(flick.dx, flick.dy);
  let best: { slot: Slot; way: Way } | null = null,
    nearest = Infinity;
  for (const spot of spots) {
    const along = (isUpright(spot.slot) ? flick.dy : flick.dx) / long,
      straight = Math.abs(along);
    if (straight < ALONG) continue;
    const asideX = flick.x - spot.x,
      asideY = flick.y - spot.y,
      offX = Math.abs(asideX) - spot.halfX,
      offY = Math.abs(asideY) - spot.halfY,
      outX = Math.max(0, offX),
      outY = Math.max(0, offY),
      far = Math.hypot(outX, outY) + (1 - straight) * SLANT + spot.vigor * CALM;
    if (far >= nearest) continue;
    nearest = far;
    best = { slot: spot.slot, way: along > 0 ? 1 : -1 };
  }
  return best;
}
