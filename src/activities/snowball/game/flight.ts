import * as THREE from "three";

import type { Hero } from "./hero";
import type { Round } from "./rules";
import { HOP, SMALLEST } from "./rules";
import type { Snowball } from "./snowball";
import { SUNK } from "./snowball";
import type { Snowmen } from "./snowmen";

// 자리에 닿은 눈덩이가 눈사람 위로 올라가는 동안: 굴려 온 눈덩이는 날고, 사람은 새 눈덩이로 건너뛴다

/** 작은 눈덩이 꼭대기의 높이(m) */
const STEP = SMALLEST * 2 - SUNK;

/** 올라가는 눈덩이 */
export class Flight {
  /** 날고 있는 눈덩이 */
  ball: Snowball | null = null;
  /** 크기가 꼭 맞았나 */
  isExact = false;
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();

  /** rolled 가 날기 시작한다 */
  start(round: Round, rolled: Snowball, isExact: boolean) {
    const { leap, ball } = round;
    if (!leap) return;
    const top = leap.r * 2 - SUNK;
    this.ball = rolled;
    this.isExact = isExact;
    this.from.set(leap.from.x, top, leap.from.z);
    this.to.set(ball.x, STEP, ball.z);
  }

  /** 한 장: 날던 눈덩이를 옮기고, 새 눈덩이(fresh)를 키우고, 사람을 건너뛰게 한다 */
  update(round: Round, men: Snowmen, fresh: Snowball, hero: Hero | null) {
    const { leap, town, ball } = round;
    if (!leap || !this.ball) return;
    const spent = leap.since / HOP,
      t = Math.min(1, spent),
      site = town.sites[leap.site],
      moved = THREE.MathUtils.smoothstep(t, 0.08, 0.85),
      high = men.seat(leap.site, leap.r),
      low = leap.r - SUNK,
      isHead = leap.wish.part === "head",
      swing = moved * Math.PI,
      arc = Math.sin(swing) * (isHead ? 0.9 : 0.25),
      x = leap.from.x + (site.x - leap.from.x) * moved,
      z = leap.from.z + (site.z - leap.from.z) * moved,
      // 머리는 몸통을 스치지 않게 먼저 솟고 나서 다가간다
      early = moved * 1.9,
      risen = isHead ? Math.min(1, early) : moved,
      y = low + (high - low) * risen + arc;
    this.ball.put(x, y, z, leap.r);
    const grown = THREE.MathUtils.smoothstep(t, 0.2, 0.75) * SMALLEST,
      r = Math.max(0.01, grown),
      rest = r - SUNK;
    fresh.put(ball.x, rest, ball.z, r);
    hero?.leap(this.from, this.to, t, this.isExact);
  }

  /** 다 올라갔다: 날던 눈덩이를 넘겨준다 */
  land(): Snowball | null {
    const { ball } = this;
    this.ball = null;
    return ball;
  }
}
