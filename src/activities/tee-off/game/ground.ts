import { clamp } from "@/lib/game-kit/maths";

import type { Course, Spot } from "./course";

// 홀 하나의 바닥: 단단한 것이 어디 있고, 움직이는 것이 지금 어디쯤인가. 규칙(roll)과 그림(island)이 같이 읽는다

/** 공의 반지름 · 구멍의 반지름(그림) · 난간의 굵기 */
export const BALL = 0.68,
  CUP = 0.95,
  RAIL = 0.13;
/** 도장이 다 들린 높이(m). 그림도 이 값을 쓴다 */
export const LIFT = 1.45;
/** 돌아온 공이 움직이는 것에서 떨어져 있을 거리(m) */
export const CALM = BALL + 0.08;
/** 서랍의 반 두께(m) */
export const DEEP = 0.24;
/** 머그컵의 손잡이가 컵 밖으로 나온 길이(m) */
const GRIP = 0.08;
/** 머그컵 손잡이의 끝. 벽 쪽을 본다: 공이 지날 길을 막지 않고, 뒤집은 판도 거울처럼 같다 */
export function gripOf([x, y]: Spot, r: number): Spot {
  const side = x > 0 ? 1 : -1;
  return [x + side * (r + GRIP), y];
}
/** 물에 뜬 공의 가운데와 섬 가장자리 사이(m): 난간과 나무판의 두께까지 비킨다 */
const SHORE = BALL + 0.3;
/** 도장의 한 번: 들려 있는 몫 · 내려찍는 몫 · 눌러 있는 몫(나머지는 들리는 시간) */
const PRESS = { up: 0.6, drop: 0.07, hold: 0.14 } as const;
/** 움직이는 것들의 꼭대기(m): 넘어가는 공이 이 위로 간다 */
const TALL = { drawer: 0.95, chair: 1.95, stamp: 3.1 } as const;
/** 이만큼 가까우면 움직이는 것에 닿을 수 있다(m) */
const BRUSH = BALL * 0.7;
/** 구멍 앞에 내려 줄 때 구멍까지의 거리(m) */
const FRONT = 1.8;
/** 물에서 돌아오는 공이 내릴 자리를 찾는 걸음(m)·번수·방향의 수 */
const SEEK = { step: 0.2, rings: 16, ways: 24 } as const;

/** 부딪힌 것 */
export type What = "rail" | "book" | "mug" | "drawer" | "chair" | "stamp";

/** 굵기 있는 선분 — 벽·책·컵·의자 다리가 모두 이것이다 */
export interface Bar {
  a: Spot;
  b: Spot;
  r: number;
  what: What;
}

/** 코스 하나의 단단한 것: 서 있는 것은 한 번만 셈한다 */
export class Ground {
  readonly still: readonly Bar[];

  constructor(
    readonly course: Course,
    /** 움직이는 것이 시작하는 때(초) */
    readonly shift = 0,
  ) {
    const bars: Bar[] = [],
      { floor, open = [], books = [], mugs = [] } = course;
    for (const [i, a] of floor.entries()) {
      if (open.includes(i)) continue;
      const b = floor[(i + 1) % floor.length];
      bars.push({ a, b, r: RAIL, what: "rail" });
    }
    for (const { at, size, turn = 0 } of books) {
      const round = 0.08,
        w = size[0] / 2 - round,
        h = size[1] / 2 - round,
        cos = Math.cos(turn),
        sin = Math.sin(turn),
        corner = (x: number, y: number): Spot => [
          at[0] + x * cos - y * sin,
          at[1] + x * sin + y * cos,
        ],
        corners = [corner(-w, -h), corner(w, -h), corner(w, h), corner(-w, h)];
      for (const [i, a] of corners.entries()) {
        const b = corners[(i + 1) % 4];
        bars.push({ a, b, r: round, what: "book" });
      }
    }
    for (const { at, r } of mugs) {
      const grip = gripOf(at, r);
      bars.push({ a: at, b: at, r, what: "mug" }, { a: at, b: grip, r: 0.08, what: "mug" });
    }
    this.still = bars;
  }

  /** 서랍의 가운데 x 와 빠르기 */
  drawer(i: number, time: number): { x: number; v: number } {
    const { at, sway, period } = this.course.drawers![i],
      rate = (Math.PI * 2) / period,
      phase = (time + this.shift) * rate + i * 1.9;
    return { x: at[0] + Math.sin(phase) * sway, v: Math.cos(phase) * sway * rate };
  }

  /** 공에 막힌 서랍이 물러나 기다리는 자리 x — 그림이 쓴다 */
  drawerBy(i: number, time: number, [x, y]: Spot): number {
    const { at, half } = this.course.drawers![i],
      middle = this.drawer(i, time).x,
      dy = y - at[1],
      clear = BALL + DEEP,
      dx = middle - x;
    if (Math.abs(dy) >= clear) return middle;
    const squared = clear * clear - dy * dy,
      least = half + Math.sqrt(squared);
    // 공의 가운데가 서랍의 옆면에 있으면 물러날 데가 없다
    if (Math.abs(dx) >= least || Math.abs(dx) < half) return middle;
    return x + Math.sign(dx) * least;
  }

  /** 의자가 돌아간 각 */
  chair(i: number, time: number): number {
    return (time + this.shift) * this.course.chairs![i].rate + i * 0.8;
  }

  /** 이 홀의 도장이 지쳤다: 들린 채 쉰다 */
  isWeary = false;

  /** 도장이 들린 높이(0 = 바닥, 1 = 다 들림)와 내려찍기 전에 떠는 정도 */
  stamp(i: number, time: number): { lift: number; warn: number } {
    if (this.isWeary) return { lift: 1, warn: 0 };
    const { period, late = 0 } = this.course.stamps![i],
      along = ((time + this.shift) / period + late) % 1,
      { up, drop, hold } = PRESS,
      down = up + drop;
    if (along < up) {
      const shaking = (along - up + 0.22) / 0.22;
      return { lift: 1, warn: Math.max(0, shaking) };
    }
    if (along < down) return { lift: 1 - ((along - up) / drop) ** 2, warn: 1 };
    if (along < down + hold) return { lift: 0, warn: 0 };
    return { lift: (along - down - hold) / (1 - down - hold), warn: 0 };
  }

  isOn(x: number, y: number): boolean {
    const { floor, open } = this.course;
    // 벽이 모두 둘러섰으면 나갈 데가 없다
    if (!open) return true;
    let isIn = false;
    for (let i = 0, j = floor.length - 1; i < floor.length; j = i, i += 1) {
      const [ax, ay] = floor[i],
        [bx, by] = floor[j];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) isIn = !isIn;
    }
    return isIn;
  }

  /** 물에 빠진 공이 가라앉을 자리: 공이 섬에 안 걸릴 만큼 가장자리에서 떨어진 물 위 */
  offshore(x: number, y: number): Spot {
    const { floor } = this.course;
    let px = x,
      py = y;
    for (let round = 0; round < 60; round += 1) {
      let nearest = Infinity,
        outX = 0,
        outY = 0;
      for (const [i, a] of floor.entries()) {
        const b = floor[(i + 1) % floor.length],
          lx = b[0] - a[0],
          ly = b[1] - a[1],
          long = Math.hypot(lx, ly),
          share = ((px - a[0]) * lx + (py - a[1]) * ly) / (long * long),
          on = clamp(share, 0, 1),
          dx = px - a[0] - lx * on,
          dy = py - a[1] - ly * on,
          away = Math.hypot(dx, dy);
        if (away >= nearest) continue;
        nearest = away;
        // 둘레는 시계 반대 방향이라 변의 오른쪽이 바깥이다. 막 넘은 공은 그쪽으로 나간다
        const isClose = away < 0.1;
        outX = isClose ? ly / long : dx / away;
        outY = isClose ? -lx / long : dy / away;
      }
      const lacking = SHORE - nearest;
      if (lacking < 0.01) break;
      px += outX * lacking * 0.6;
      py += outY * lacking * 0.6;
    }
    return [px, py];
  }

  /** 서 있는 것의 겉까지 얼마나 비었나(m) — 납작해진 공이 그 안에서만 퍼진다 */
  room(x: number, y: number, time?: number): number {
    const gaps = this.still.map(({ a, b, r }) => {
      const lx = b[0] - a[0],
        ly = b[1] - a[1],
        long = lx * lx + ly * ly || 1,
        share = ((x - a[0]) * lx + (y - a[1]) * ly) / long,
        on = clamp(share, 0, 1),
        dx = x - a[0] - lx * on,
        dy = y - a[1] - ly * on;
      return Math.hypot(dx, dy) - r;
    });
    // 옆에 내려와 있는 도장도 벽이다
    for (const [i, { at, r }] of (this.course.stamps ?? []).entries()) {
      const dx = x - at[0],
        dy = y - at[1],
        gap = Math.hypot(dx, dy) - r;
      if (time === undefined || gap <= 0) continue;
      if (this.stamp(i, time).lift * LIFT < BALL * 2) gaps.push(gap);
    }
    return Math.min(...gaps);
  }

  /** at 에서 가장 가까운, 움직이는 것도 서 있는 것도 안 닿는 자리. 구멍 쪽으로 옮겨 주는 것은 덜 고른다 */
  calmNear(at: Spot): Spot {
    const [x, y] = at;
    if (!this.isBusy(x, y, CALM)) return at;
    const [cupX, cupY] = this.course.cup,
      toCup = (px: number, py: number) => Math.hypot(px - cupX, py - cupY),
      away = toCup(x, y);
    let best = at,
      least = Infinity;
    for (let i = SEEK.ways; i < SEEK.ways * SEEK.rings; i += 1) {
      const ring = i / SEEK.ways,
        far = Math.floor(ring) * SEEK.step,
        angle = (i * Math.PI * 2) / SEEK.ways,
        px = x + Math.cos(angle) * far,
        py = y + Math.sin(angle) * far,
        left = toCup(px, py),
        nearer = away - left,
        helped = Math.max(0, nearer),
        cost = far + helped;
      if (cost >= least || left < CUP + BALL || this.isBusy(px, py, CALM)) continue;
      if (this.room(px, py) < BALL || !this.isInland(px, py)) continue;
      best = [px, py];
      least = cost;
    }
    return best;
  }

  /** 구멍 바로 앞의 빈 자리: 티를 보는 쪽부터 찾는다. 도장이 막아 없으면 at 가까이 */
  dropZone(at: Spot): Spot {
    const { cup, tee } = this.course,
      dx = tee[0] - cup[0],
      dy = tee[1] - cup[1],
      toTee = Math.atan2(dy, dx);
    for (let i = 0; i < SEEK.ways; i += 1) {
      const halves = i / 2,
        steps = Math.ceil(halves) * (i % 2 ? -1 : 1),
        angle = toTee + (steps * Math.PI * 2) / SEEK.ways,
        x = cup[0] + Math.cos(angle) * FRONT,
        y = cup[1] + Math.sin(angle) * FRONT,
        isFree = this.room(x, y) >= BALL && this.isInland(x, y);
      if (isFree && !this.isBusy(x, y, CALM)) return [x, y];
    }
    return this.calmNear(at);
  }

  // 공이 물가에 안 걸치는 자리인가
  private isInland(x: number, y: number): boolean {
    const d = BALL * 0.6;
    return [d, -d].every((off) => this.isOn(x + off, y) && this.isOn(x, y + off));
  }

  /** 그 자리에서 near 안에 있는 움직이는 것의 꼭대기(m, 없으면 0) */
  tallNear(x: number, y: number, near: number): number {
    const { drawers = [], chairs = [], stamps = [] } = this.course,
      isIn = (at: Spot, r: number) => Math.hypot(x - at[0], y - at[1]) < r + near;
    if (stamps.some(({ at, r }) => isIn(at, r))) return TALL.stamp;
    if (chairs.some(({ at, arm }) => isIn(at, arm))) return TALL.chair;
    return drawers.some(({ at }) => Math.abs(y - at[1]) < near + 0.25) ? TALL.drawer : 0;
  }

  /** 움직이는 것이 오가는 자리인가 — 점선이 여기부터는 흐려진다 */
  isBusy(x: number, y: number, near = BRUSH): boolean {
    const { drawers = [], chairs = [], stamps = [] } = this.course;
    return (
      drawers.some(({ at }) => Math.abs(y - at[1]) < near + 0.25) ||
      chairs.some(({ at, arm }) => Math.hypot(x - at[0], y - at[1]) < arm + near) ||
      stamps.some(({ at, r }) => Math.hypot(x - at[0], y - at[1]) < r + near)
    );
  }
}

/** 공의 겉면이 가운데에서 옆으로 off 만큼 떨어진 데서 얼마나 높은가(m). 도장의 테두리가 여기에 얹힌다 */
export function shoulder(off: number): number {
  if (off <= 0) return BALL * 2;
  if (off >= BALL) return 0;
  const squared = BALL * BALL - off * off;
  return BALL + Math.sqrt(squared);
}

/** 떨어질 난간이 다 떨어진 바닥 */
export function bareOf({ course, shift }: Ground): Ground | null {
  const { open = [], drops } = course;
  if (!drops) return null;
  return new Ground({ ...course, open: [...open, ...drops], drops: undefined }, shift);
}
