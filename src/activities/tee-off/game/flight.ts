import * as THREE from "three";

import { clamp, smooth, swing } from "@/lib/game-kit/maths";

import type { Course } from "./course";
import { BALL, CALM } from "./ground";
import { share } from "./measure";
import type { Links } from "./rules";
import { TIMES } from "./rules";

// 공의 자리(세계): 구르고, 구멍에 빠지고, 다음 홀로 날아가고, 물에서 돌아온다. 규칙은 평면만 알고 높이는 여기서 정한다

/** 물에 빠지는 차례(초): 물 위로 튀어 나가 닿는 · 잠겼다 떠오른 때. SINK: 뜬 공의 가운데가 바닥 위에 선 공보다 낮은 만큼(m) */
export const PLUNGE = 0.26;
const AFLOAT = 0.82,
  SINK = 0.83;
/** 종이 더미를 타고 넘는 높이(m) */
const HEAP = 0.2;
/** 구멍 위를 넘는 공이 꺼지는 깊이(m) */
const DIP = 0.26;
/** 공이 지나는 구멍의 안쪽 반지름 · 구멍 바닥의 높이(m) · 다 빠진 공의 크기(멀어 보이게 줄어든다) */
const WELL = { r: 0.79, floor: -0.36, small: 0.05 } as const;
/** 물에서 돌아오는 공이 뛰는 높이(m) */
const HOP = 1.6;

/** 공이 지나는 길 */
export class Flight {
  /** 공의 크기: 구멍 속으로 멀어지면 작아진다 */
  small = 1;
  /** 물에서 떠나는 때(초): 멀리, 높이 돌아올수록 이르다 */
  leaving = AFLOAT;
  /** 떠난 자리: 지난 홀의 구멍, 또는 물가 */
  private readonly from = new THREE.Vector3();
  /** 빠진 공이 가라앉는 물 위의 자리 */
  readonly sea = new THREE.Vector3();
  /** 물에서 돌아올 때 넘어야 하는 높이(m, 길이 비었으면 0) */
  private hurdle = 0;

  /** 지난 홀의 구멍에서 솟아 나온다 */
  leave(cup: readonly [number, number, number]) {
    this.from.set(...cup);
  }

  /** 물로 나갔다: 가라앉을 자리와 돌아올 길을 잡는다 */
  fall(links: Links, offset: number) {
    const { x, y } = links.ball,
      [seaX, seaY] = links.ground.offshore(x, y),
      z = offset - y,
      seaZ = offset - seaY;
    this.from.set(x, 0, z);
    this.sea.set(seaX, 0, seaZ);
    this.hurdle = this.hurdleAhead(links, [seaX, seaY]);
  }

  /** 지금 공의 자리를 out 에 담는다. rested: 다 깬 뒤 지난 시간(초) */
  place(links: Links, offset: number, rested: number, out: THREE.Vector3): THREE.Vector3 {
    const { ball, phase, course } = links,
      z = offset - ball.y;
    this.small = 1;
    out.set(ball.x, BALL, z);
    if (phase === "roll" || phase === "rest")
      out.y = this.dipped(links) + heapAt(course, ball.x, ball.y);
    else if (phase === "sink" || phase === "done") this.sink(links, offset, rested, out);
    else if (phase === "fly") this.cross(links.since, out);
    else if (phase === "splash") this.swim(links, offset, out);
    return out;
  }

  /* ─── 내부 ─────────────────────────── */

  // 빨라서 구멍을 넘는 공도 그 위에서는 살짝 꺼진다
  private dipped(links: Links): number {
    const away = links.toCup(),
      lowest = BALL - DIP,
      edge = sill(away, BALL);
    return Math.max(lowest, edge);
  }

  private sink(links: Links, offset: number, rested: number, out: THREE.Vector3) {
    // 끝난 판은 규칙의 시계가 멈췄으므로 떨어지는 것을 쉬는 시간으로 센다
    const t = links.phase === "done" ? Math.max(0, rested) : links.since,
      [cupX, cupY] = links.course.cup,
      away = links.toCup(),
      // 너그러워진 구멍은 먼 공도 받는다: 먼 만큼 오래 끌려 온다
      pulled = away * 0.2,
      drawing = clamp(pulled, 0.16, 0.34),
      drawn = t / drawing,
      along = smooth(drawn),
      slipping = drawing * 0.6 - 0.066,
      falling = share(t, slipping, TIMES.sink),
      left = away * (1 - along),
      deep = falling * falling,
      start = this.dipped(links);
    out.x += (cupX - out.x) * along;
    out.z += (offset - cupY - out.z) * along;
    out.y = this.plumb(left, deep, start);
  }

  // 구멍 속에서 커지며 솟은 뒤에 건너간다: 구멍의 테에 안 걸린다
  private cross(since: number, out: THREE.Vector3) {
    const along = share(since, 0, TIMES.fly),
      deep = 1 - share(along, 0, 0.14),
      going = share(along, 0.1, 1),
      arc = share(along, 0.04, 1),
      rise = swing(arc, Math.PI) * 2.3,
      dx = out.x - this.from.x,
      dz = out.z - this.from.z,
      gone = Math.hypot(dx, dz) * going;
    out.x = this.from.x + dx * going;
    out.z = this.from.z + dz * going;
    out.y = this.plumb(gone, deep, BALL) + rise;
  }

  // 물 위로 튀어 나가, 풍덩 잠겼다가 둥둥 떠서, 통 튀어 제자리로
  private swim(links: Links, offset: number, out: THREE.Vector3) {
    const { from, sea, hurdle } = this,
      { since, course } = links,
      gone = share(since, 0, PLUNGE),
      // 멀리, 높이 돌아올수록 일찍 떠난다: 확 날아가지 않는다
      home = links.restSpot() ?? links.ball,
      homeZ = offset - home.y,
      tripX = home.x - sea.x,
      tripZ = homeZ - sea.z,
      trip = Math.hypot(tripX, tripZ),
      sooner = share(trip, 3, 10) * 0.22 + share(hurdle, 1, 3) * 0.14,
      earliest = AFLOAT - sooner,
      afloat = Math.max(0.55, earliest),
      sunk = share(since, PLUNGE, afloat),
      coming = share(since, afloat, TIMES.splash),
      emerged = share(coming, 0, 0.3),
      // 먼저 솟고 나서 건너온다: 섬의 가장자리에 안 걸린다
      crossing = hurdle > 0 ? share(coming, 0.36, 0.78) : share(coming, 0.2, 1),
      back = smooth(crossing),
      low = SINK * gone * gone * (1 - emerged),
      dive = swing(sunk, Math.PI) * 0.8,
      up = share(coming, 0, 0.5),
      down = share(coming, 1, 0.72),
      cleared = hurdle + 0.15,
      peak = Math.max(HOP, cleared),
      over = smooth(up) * smooth(down) * peak,
      arc = hurdle > 0 ? over : swing(coming, Math.PI) * HOP,
      hop = swing(gone, Math.PI) * 0.4 + arc;
    this.leaving = afloat;
    out.x = from.x + (sea.x - from.x) * gone + tripX * back;
    out.z = from.z + (sea.z - from.z) * gone + tripZ * back;
    out.y = BALL - low - dive + hop + heapAt(course, home.x, home.y) * back;
  }

  // 구멍으로 deep(0..1) 만큼 빠진 공의 높이. 깊을수록 작아져 멀어 보인다. away: 구멍의 가운데에서 떨어진 거리, start: 빠지기 전의 높이
  private plumb(away: number, deep: number, start: number): number {
    this.small = 1 - (1 - WELL.small) * deep;
    const r = BALL * this.small,
      bottom = WELL.floor + r,
      low = start + (bottom - start) * deep,
      edge = sill(away, r);
    return Math.max(low, edge);
  }

  // 물에서 돌아오는 길에 있는 도장·의자·서랍의 꼭대기(m)
  private hurdleAhead(links: Links, [seaX, seaY]: readonly [number, number]): number {
    const spot = links.restSpot() ?? links.ball;
    const heights = Array.from({ length: 21 }, (_, i) => {
      const way = i / 20,
        x = seaX + (spot.x - seaX) * way,
        y = seaY + (spot.y - seaY) * way;
      return links.ground.tallNear(x, y, CALM);
    });
    return Math.max(...heights);
  }
}

/* ─── 내부 ─────────────────────────── */

// 종이 더미를 타고 넘는 높이
function heapAt({ shreds = [] }: Course, x: number, y: number): number {
  let high = 0;
  for (const { at, half } of shreds) {
    const across = (x - at[0]) / (half[0] + 0.45),
      along = (y - at[1]) / (half[1] + 0.45),
      far = Math.hypot(across, along),
      on = share(far, 1, 0.7),
      lifted = smooth(on) * HEAP;
    high = Math.max(high, lifted);
  }
  return high;
}

// 구멍의 테에 걸친 공의 가운데 높이. away: 구멍의 가운데에서 떨어진 거리, r: 공의 반지름
function sill(away: number, r: number): number {
  const gap = WELL.r - away;
  if (gap <= 0) return r;
  if (gap >= r) return -Infinity;
  const squared = r * r - gap * gap;
  return Math.sqrt(squared);
}
