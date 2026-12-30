// 손가락의 끌기를 가려는 x 로 바꾼다(그림을 모른다).
// 첫 손짓은 이만큼 끌어야 센다. 그 전에는 몸도 움직이지 않는다 — 짧게 톡톡 끌어 시계 없이 오르지 못한다

/** 첫 손짓으로 치는 거리(px) */
const FIRST_PX = 6;

/** 끌기 */
export class Drag {
  /** 이번 판의 첫 손짓을 했나 */
  isOn = false;
  private finger: number | null = null;
  private fromPx = 0;
  private fromX = 0;

  /** half: 갈 수 있는 반폭(m) */
  constructor(private readonly half: number) {}

  /** 손가락이 닿았다. 첫 손가락만 센다. x: 지금 몸의 자리(m) */
  down(id: number, px: number, x: number) {
    if (this.finger !== null) return;
    this.finger = id;
    this.fromPx = px;
    this.fromX = x;
  }

  /** 끈 만큼 옮긴 x. 아직 첫 손짓이 아니면 null. perMeter: 1m 를 가는 px */
  move(id: number, px: number, perMeter: number): number | null {
    if (id !== this.finger) return null;
    if (!this.isOn) {
      const moved = px - this.fromPx,
        far = Math.abs(moved);
      if (far <= FIRST_PX) return null;
      this.isOn = true;
      this.fromPx = px;
    }
    const wanted = this.fromX + (px - this.fromPx) / perMeter,
      capped = Math.min(this.half, wanted),
      aim = Math.max(-this.half, capped);
    // 벽 끝에서 더 밀면 누른 자리가 따라온다 — 되돌릴 때 바로 먹게
    this.fromPx += (wanted - aim) * perMeter;
    return aim;
  }

  /** 바람이 dx(m) 만큼 밀었다: 끌고 있어도 밀린 자리에서 이어 끈다 */
  push(dx: number) {
    this.fromX += dx;
  }

  /** 손가락을 뗐다 */
  up(id: number) {
    if (id === this.finger) this.finger = null;
  }

  /** 새 판 */
  reset() {
    this.isOn = false;
    this.finger = null;
  }
}
