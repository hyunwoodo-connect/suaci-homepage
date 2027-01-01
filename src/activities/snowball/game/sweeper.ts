import type { Field } from "./field";
import { distance } from "./math";
import type { Spot, Town } from "./town";
import { APRON, EDGE } from "./town";

// 눈 치우는 사람: 넉가래를 밀며 마당을 한 줄씩 오간다. 지나간 줄의 눈은 못 쓴다.
// 마지막 눈사람 자리에 가까운 줄부터 치워서, 늦을수록 눈을 멀리서 굴려 와야 한다

/** 걷는 빠르기(m/s) · 넉가래의 반 너비(m) · 넉가래가 몸 앞으로 나간 거리(m) */
const PACE = 1.8,
  BLADE = 0.8,
  AHEAD = 0.7;
/** 줄 사이(m) · 마당 끝에서 돌아서는 자리(m) */
const LANE = 1.5,
  TURN = EDGE.x - 0.7;
/** 치우는 줄의 수 */
const LANES = 2;
/** 부딪히면 멈칫하는 시간(초) */
const STUN = 0.6;

/** 눈 치우는 사람 */
export class Sweeper implements Spot {
  x: number;
  z: number;
  /** 가는 쪽: 1 = 오른쪽 */
  way: 1 | -1;
  /** 아직 안 나옴 · 치우는 중 · 다 치우고 쉼 */
  state: "away" | "work" | "done" = "away";
  /** 멈칫한 남은 시간(초) */
  stun = 0;
  private readonly lanes: number[];
  private lane = 0;

  constructor(private readonly town: Town) {
    const { road, sites } = town,
      last = sites[sites.length - 1],
      from = road.z + road.half + 0.9,
      lanes: number[] = [];
    for (let z = from; z < EDGE.z - 0.8; z += LANE) lanes.push(z);
    const nearFirst = lanes.sort((a, b) => Math.abs(a - last.z) - Math.abs(b - last.z));
    // 마당의 눈을 다 치우지는 않는다: 길가와 마당 끝의 눈은 남는다
    this.lanes = nearFirst.slice(0, LANES);
    // 마지막 자리의 반대쪽 끝에서 나와 다가오는 것이 보인다
    this.way = last.x > 0 ? 1 : -1;
    this.x = -this.way * (EDGE.x + 1.5);
    this.z = this.lanes[0];
  }

  /** 넉가래가 있는 자리 */
  get blade(): Spot {
    return { x: this.x + this.way * AHEAD, z: this.z };
  }

  /** 한 걸음. 새 줄을 밀기 시작한 순간에 true */
  step(dt: number, isWorking: boolean, field: Field): boolean {
    if (this.state === "done") return false;
    if (this.state === "away") {
      if (!isWorking) return false;
      this.state = "work";
      return true;
    }
    const left = this.stun - dt,
      share = dt * 3;
    this.stun = Math.max(0, left);
    if (this.stun > 0) return false;
    this.x += this.way * PACE * dt;
    this.z += (this.lanes[this.lane] - this.z) * Math.min(1, share);
    this.skirt();
    const { blade } = this;
    field.clear(blade.x, blade.z, BLADE);
    if (this.x * this.way < TURN) return false;
    this.lane += 1;
    if (this.lane >= this.lanes.length) {
      this.state = "done";
      return false;
    }
    this.way = this.way > 0 ? -1 : 1;
    return true;
  }

  /** 눈덩이에 부딪혀 멈칫한다 */
  bump() {
    this.stun = STUN;
  }

  /* ─── 내부 ─────────────────────────── */

  // 눈사람 자리는 앞뒤로 비켜 돌아간다(옆으로 밀리면 제자리에서 막힌다)
  private skirt() {
    for (const site of this.town.sites) {
      if (distance(site, this) >= APRON) continue;
      const dx = this.x - site.x,
        room = APRON * APRON - dx * dx,
        aside = Math.sqrt(room),
        side = this.z < site.z ? -1 : 1;
      this.z = site.z + side * aside;
    }
  }
}
