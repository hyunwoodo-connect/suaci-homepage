import { clamp } from "@/lib/game-kit/maths";

// 감는 손짓을 읽는다: 손가락이 가는 쪽이 돈 만큼 감긴다. 가운데가 따로 없어서 화면 어디서 돌려도, 작게 돌려도, 어느 쪽으로 돌려도 된다

/** 손가락이 이만큼 갈 때마다(px) 가는 쪽이 얼마나 돌았는지 잰다 */
const TURN_STEP = 9;
/** 한쪽으로 이만큼(라디안) 돈 뒤부터 감긴다 · 한 번에 이보다 크게 꺾인 것은 왔다 갔다 문지른 것이다 */
const TURN_COMMIT = 1.2,
  TURN_MOST = 2.3;
const FULL_TURN = Math.PI * 2;

/** 감는 손짓 */
export class Crank {
  /** 마지막으로 잰 자리 · 그때 가던 쪽(라디안) · 한쪽으로 돈 양(라디안, 부호가 방향) */
  private readonly trail = { x: 0, y: 0 };
  private heading: number | null = null;
  private swept = 0;

  /** 손가락을 (x, y) 에 댔다 */
  press(x: number, y: number) {
    this.trail.x = x;
    this.trail.y = y;
    this.heading = null;
    this.swept = 0;
  }

  /** 손가락이 (x, y) 로 갔다. 이번에 감긴 바퀴 수를 준다. 한쪽으로 꾸준히 돈 것만 친다(문지르면 좌우가 지워진다) */
  drag(x: number, y: number): number {
    const { trail } = this,
      dx = x - trail.x,
      dy = y - trail.y;
    if (Math.hypot(dx, dy) < TURN_STEP) return 0;
    trail.x = x;
    trail.y = y;
    const heading = Math.atan2(dy, dx),
      before = this.heading;
    this.heading = heading;
    if (before === null) return 0;
    const raw = heading - before,
      sin = Math.sin(raw),
      cos = Math.cos(raw),
      turned = Math.atan2(sin, cos),
      size = Math.abs(turned);
    if (size > TURN_MOST) return 0;
    const isSameWay = turned * this.swept > 0,
      most = TURN_COMMIT + 0.4,
      sum = this.swept + turned;
    this.swept = clamp(sum, -most, most);
    const isCommitted = isSameWay && Math.abs(this.swept) >= TURN_COMMIT;
    return isCommitted ? size / FULL_TURN : 0;
  }
}
