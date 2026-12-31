import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { TRAINS } from "../goal";
import { Commute, ELBOW, ME, ROOM } from "./rules";

const DT = 1 / 60;
type Hand = (ride: Commute, time: number) => readonly [number, number];

/** 손 하나로 한 판을 논다. 걸린 초(limit 안에 못 깨면 Infinity) */
function play(seed: number, hand: Hand, limit = 180): number {
  const ride = new Commute(seeded(seed));
  let time = 0;
  while (time < limit) {
    const [x, z] = hand(ride, time);
    const events = ride.advance(DT, x, z);
    time += DT;
    if (ride.isHome) return time;
    if (events.some((e) => e.type === "off")) {
      ride.next();
      time += 0.9;
    }
  }
  return Infinity;
}

const unit = (x: number, z: number) => {
  const long = Math.max(0.001, Math.hypot(x, z));
  return [x / long, z / long] as const;
};

const CELL = 0.14;

/** 큰 사람을 돌아 문까지 가는 길의 첫 몇 걸음 앞. 길이 없으면 null */
function wayAround(ride: Commute): readonly [number, number] | null {
  const wide = Math.floor((ROOM.x - ELBOW) / CELL),
    long = Math.floor((ROOM.z - ME) / CELL),
    key = (i: number, j: number) => i * 1000 + j,
    walls = ride.riders.filter((r) => r.kind === "sleeper" && r.bonks < 2),
    isOpen = (i: number, j: number) =>
      Math.abs(i) <= wide &&
      Math.abs(j) <= long &&
      walls.every((r) => Math.hypot(r.x - i * CELL, r.z - j * CELL) > r.r + ME - 0.02);
  const goal = [Math.round(ride.doorX / CELL), ride.side * long] as const,
    clip = (v: number, end: number) => Math.min(end, Math.max(-end, Math.round(v / CELL))),
    here = [clip(ride.x, wide), clip(ride.z, long)] as const;
  // 문에서부터 거꾸로 퍼져 나간다
  const from = new Map<number, readonly [number, number]>([[key(...goal), goal]]),
    line: (readonly [number, number])[] = [goal];
  for (const at of line) {
    if (Math.abs(at[0] - here[0]) + Math.abs(at[1] - here[1]) <= 1) {
      let step = at;
      for (let n = 0; n < 3; n += 1) step = from.get(key(...step)) ?? step;
      return [step[0] * CELL, step[1] * CELL];
    }
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const to = [at[0] + di, at[1] + dj] as const;
      if (from.has(key(...to)) || !isOpen(...to)) continue;
      from.set(key(...to), at);
      line.push(to);
    }
  }
  return null;
}

/** 바로 앞의 사람을 비켜 가는 손: 가려는 쪽에서 가장 덜 부딪히는 쪽을 고른다 */
function weave(ride: Commute, way: readonly [number, number]): readonly [number, number] {
  let best = way,
    least = Infinity;
  for (const turn of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05]) {
    const x = way[0] * Math.cos(turn) - way[1] * Math.sin(turn),
      z = way[0] * Math.sin(turn) + way[1] * Math.cos(turn);
    let cost = Math.abs(turn) * 0.5;
    for (const r of ride.riders) {
      const dx = r.x - ride.x,
        dz = r.z - ride.z,
        ahead = dx * x + dz * z,
        aside = Math.abs(dx * z - dz * x);
      if (r.isOut || ahead < 0 || ahead > 1.1 || aside > r.r + ME) continue;
      cost += (r.r + ME - aside) * r.weight * (1.3 - ahead);
    }
    if (cost < least) {
      least = cost;
      best = [x, z];
    }
  }
  return best;
}

/** 문을 보고, 길을 막은 큰 사람은 돌아간다. late: 보고 나서 손이 가는 데 걸리는 시간 */
function looker(late: number, isWary = false): Hand {
  let next = 0,
    way: readonly [number, number] = [0, 0],
    spotX = 0,
    spotZ = 0,
    since = 0;
  return (ride, time) => {
    // 3초 넘게 제자리면 사람처럼 문 쪽으로 그냥 민다
    if (Math.hypot(ride.x - spotX, ride.z - spotZ) > 0.4) {
      spotX = ride.x;
      spotZ = ride.z;
      since = time;
    }
    if (time - since > 3) return unit(ride.doorX - ride.x, ride.side * (ROOM.z + 1) - ride.z);
    if (time < next) return way;
    next = time + late;
    const isNear = Math.hypot(ride.z - ride.side * ROOM.z, ride.x - ride.doorX) < 0.5,
      spot = isNear ? ([ride.doorX, ride.side * (ROOM.z + 1)] as const) : wayAround(ride);
    if (spot) {
      way = unit(spot[0] - ride.x, spot[1] - ride.z);
      if (isWary) way = weave(ride, way);
    } else {
      // 큰 사람에게 붙어 버렸다: 한 걸음 물러선다
      const walls = ride.riders.filter((r) => r.kind === "sleeper" && r.bonks < 2),
        far = (r: { x: number; z: number }) => Math.hypot(r.x - ride.x, r.z - ride.z),
        [near] = walls.sort((a, b) => far(a) - far(b));
      // 벽에 몰렸으면 앞뒤로 빠진다
      if (near) way = unit(ride.x - near.x, ride.z - near.z + Math.sign(ride.z - near.z) * 0.9);
    }
    // 문이 가까우면 살살 끈다(손이 늦어도 지나치지 않게)
    const away = Math.hypot(ride.doorX - ride.x, ride.side * (ROOM.z + 0.5) - ride.z),
      most = late > 0.3 ? 0.6 : 1,
      gentle = Math.min(most, 0.35 + away * 0.3);
    return (way = [way[0] * gentle, way[1] * gentle]);
  };
}

describe("Commute", () => {
  it("문을 보고 비켜 가는 손 → 어느 판이든 2분 안에 깬다", () => {
    const quick = Array.from({ length: 12 }, (_, i) => play(i, looker(0.08, true)));
    const slow = Array.from({ length: 12 }, (_, i) => play(i, looker(0.45)));
    const push = Array.from({ length: 12 }, (_, i) =>
      play(i, (ride) => unit(ride.doorX - ride.x, ride.side * (ROOM.z + 1) - ride.z)),
    );
    const mean = (list: number[]) => list.reduce((sum, t) => sum + t, 0) / list.length;
    expect(mean(push) - mean(quick)).toBeGreaterThan(10);
    const sorted = [...slow].sort((a, b) => a - b);
    expect(Math.max(...quick)).toBeLessThan(120);
    expect(sorted[11]).toBeLessThan(120);
  }, 20_000);

  it("어느 열차든 → 큰 사람 사이로 지나갈 길이 있다", () => {
    for (let seed = 0; seed < 200; seed += 1) {
      const ride = new Commute(seeded(seed));
      for (let n = 0; n < TRAINS; n += 1) {
        for (const [x, side] of [
          [ride.doorX, -1],
          [-1.05, 1],
          [1.05, 1],
        ] as const) {
          ride.doorX = x;
          ride.side = side;
          expect(wayAround(ride), `${seed}-${n}`).not.toBeNull();
        }
        ride.train += 1;
        ride.next();
      }
    }
  });

  it("가만히 있는 손 → 못 깬다", () => {
    expect(play(1, () => [0, 0], 120)).toBe(Infinity);
  });

  it("앞으로만 미는 손 → 못 깬다", () => {
    const times = Array.from({ length: 12 }, (_, i) => play(i, () => [0, -1], 120));
    expect(times.filter(Number.isFinite)).toEqual([]);
  });

  it("좌우로 마구 비비며 앞으로 가는 손 → 2분 안에 못 깬다", () => {
    const hand: Hand = (_, time) => unit(Math.sin(time * 5) * 1.4, -1);
    const times = Array.from({ length: 12 }, (_, i) => play(i, hand, 120));
    expect(times.filter(Number.isFinite)).toEqual([]);
  });

  it("문이 닫히면 → 놓친 것으로 세고 다시 열린다", () => {
    const ride = new Commute(seeded(3));
    const seen: string[] = [];
    for (let t = 0; t < 14; t += DT) for (const e of ride.advance(DT, 0, 0)) seen.push(e.type);
    expect(seen.slice(0, 3)).toEqual(["closing", "miss", "opened"]);
    expect(ride.misses).toBe(1);
  });

  it("목표의 수와 열차의 수가 같다", () => expect(TRAINS).toBe(7));
});
