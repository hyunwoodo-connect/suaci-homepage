import { describe, expect, it } from "vitest";

import { type Rng, seeded } from "@/lib/game-kit/random";

import { TARGET } from "../goal";
import { type Course, DESIGNS, layRound, mirrored } from "./course";
import { BALL, CUP, Ground } from "./ground";
import { TICK } from "./roll";
import { type Happening, Links, TIMES } from "./rules";
import { HANDS, mash, play, shotsFrom } from "./testing";

/** 벽만 있는 빈 바닥: 규칙 하나씩을 따로 본다 */
const PLAIN: Course = {
  par: 1,
  tee: [0, 0],
  cup: [0, 30],
  floor: [
    [-3, -2],
    [3, -2],
    [3, 40],
    [-3, 40],
  ],
};
const SEEDS = Array.from({ length: 3 }, (_, i) => i + 1);

describe("코스", () => {
  const all = Object.entries(DESIGNS).flatMap(([name, designs]) =>
    designs.flatMap((course, i) => [
      { name: `${name} ${i}`, course },
      { name: `${name} ${i} 뒤집음`, course: mirrored(course) },
    ]),
  );

  it.each(all.filter(({ course }) => course.par === 1))(
    "$name: 파 1 → 한 번에 들어가는 길이 있다",
    ({ course }) => {
      const mercy = new Links(seeded(1), [course, course]).mercy;
      expect(shotsFrom(new Ground(course), ...course.tee, mercy).length).toBeGreaterThan(2);
    },
  );

  it("뒤집기 → 물가인 변도 같이 뒤집힌다", () => {
    for (const { course } of all) {
      const { floor, open = [] } = course,
        flipped = mirrored(course);
      const edges = (c: Course, sign: number) =>
        (c.open ?? [])
          .map((i) => [c.floor[i], c.floor[(i + 1) % c.floor.length]])
          .map((edge) =>
            edge
              .map(([x, y]) => `${(x * sign).toFixed(2)},${y}`)
              .sort()
              .join(" "),
          )
          .sort();
      expect(open.every((i) => i < floor.length)).toBe(true);
      expect(edges(flipped, -1)).toEqual(edges(course, 1));
    }
  });

  it("한 판 → 아홉 홀이고, 판마다 다르다", () => {
    const rounds = SEEDS.map((seed) => layRound(seeded(seed)));
    for (const round of rounds) expect(round).toHaveLength(TARGET);
    expect(new Set(rounds.map((round) => JSON.stringify(round))).size).toBe(SEEDS.length);
  });
});

describe("샷", () => {
  it("점선 → 진짜 공이 그 점들을 지나간다", () => {
    for (const course of [DESIGNS.bank[0], DESIGNS.belt[1], DESIGNS.paper[1]]) {
      const links = rest(course),
        dots = links.preview(0.35, 0.7);
      links.shoot(0.35, 0.7);
      const path = [{ ...links.ball }];
      while (links.phase === "roll") {
        links.advance(TICK);
        path.push({ ...links.ball });
      }
      expect(dots.length).toBeGreaterThan(5);
      for (const dot of dots)
        expect(Math.min(...path.map((p) => Math.hypot(p.x - dot.x, p.y - dot.y)))).toBeLessThan(
          0.02,
        );
    }
  });

  it("더 세게 당김 → 더 멀리 간다", () => {
    const reach = [0, 0.3, 0.6, 0.9].map((power) => {
      const links = rest(PLAIN);
      links.shoot(0, power);
      run(links, 6);
      return links.ball.y;
    });
    expect([...reach].sort((a, b) => a - b)).toEqual(reach);
    expect(reach[3]).toBeGreaterThan(reach[0] * 3);
  });

  it("구르는 동안 친 샷 → 서자마자 나간다", () => {
    const links = rest(PLAIN);
    links.shoot(0, 0.2);
    links.advance(TICK);
    expect(links.shoot(0, 0.5)).toEqual([]);
    const shots = run(links, 4).filter(({ type }) => type === "shot");
    expect(shots).toHaveLength(1);
    expect(links.strokes).toBe(2);
  });

  it("구멍을 너무 세게 지남 → 넘어가고, 알맞으면 들어간다", () => {
    const near: Course = { ...PLAIN, cup: [0, 4] };
    const hard = rest(near),
      soft = rest(near);
    hard.shoot(0, 1);
    soft.shoot(0, 0.35);
    const types = (links: Links) => run(links, 1.5).map(({ type }) => type);
    expect(types(hard)).toContain("lip");
    expect(types(soft)).toContain("sink");
  });
});

describe("실수", () => {
  it("물에 빠짐 → 친 자리로 돌아오고 콤보가 끊긴다", () => {
    const links = rest({ ...PLAIN, open: [1] });
    links.combo = 3;
    links.shoot(Math.PI / 2, 0.8);
    const types = run(links, 1 + TIMES.splash).map(({ type }) => type);
    expect(types).toContain("splash");
    expect(types).toContain("back");
    expect(links.phase).toBe("rest");
    expect([links.ball.x, links.ball.y]).toEqual([0, 0]);
    expect([links.misses, links.combo]).toEqual([1, 0]);
  });

  it("아무리 오래 돌고 많이 놓쳐도 → 구멍 밖을 지나는 공은 들어가지 않는다", () => {
    const links = rest(PLAIN);
    links.slips = 20;
    links.time = 300;
    expect(links.mercy.near).toBeLessThan(CUP);
  });

  it("한 홀에서 아홉 번 놓치고 물에 빠짐 → 구멍 바로 앞의 빈 자리에 내려 준다", () => {
    for (const course of Object.values(DESIGNS).flat()) {
      // 도장이 구멍 앞을 다 막은 홀은 친 자리 가까이로 돌아간다
      if (!course.open || course.stamps) continue;
      const { cup, tee } = course,
        ground = new Ground(course),
        [x, y] = ground.dropZone(tee);
      expect(Math.hypot(x - cup[0], y - cup[1])).toBeCloseTo(1.8);
      expect(ground.room(x, y)).toBeGreaterThanOrEqual(BALL);
      expect(ground.isOn(x, y)).toBe(true);
    }
    const links = rest({ ...PLAIN, open: [1] });
    links.slips = 8;
    links.shoot(Math.PI / 2, 0.8);
    run(links, 1 + TIMES.splash);
    expect(links.toCup()).toBeCloseTo(1.8);
  });

  it("도장이 내려올 때 그 밑 → 납작해졌다가 다시 구른다", () => {
    const course: Course = { ...PLAIN, stamps: [{ at: [0, 0], r: 0.95, period: 1.9 }] },
      links = new Links(() => 0, [course, course]);
    const types = run(links, 1.9 + TIMES.flat).map(({ type }) => type);
    expect(types).toContain("stamped");
    expect(links.ball.y).toBeLessThan(0);
  });

  it("도장에 두 번 찍힌 홀 → 도장이 들린 채 쉰다", () => {
    const course: Course = { ...PLAIN, stamps: [{ at: [0, 0], r: 8, period: 1.9 }] },
      links = rest(course);
    const stamped = run(links, 20).filter(({ type }) => type === "stamped");
    expect(stamped).toHaveLength(2);
  });

  it.each(
    Object.values(DESIGNS)
      .flat()
      .filter(({ open }) => open)
      .map((course) => [course]),
  )("물에 빠진 자리 → 공이 섬에서 다 벗어난 물 위다", (course) => {
    const ground = new Ground(course),
      { floor } = course;
    for (const i of course.open ?? [])
      for (const along of [0.25, 0.5, 0.75]) {
        const a = floor[i],
          b = floor[(i + 1) % floor.length],
          long = Math.hypot(b[0] - a[0], b[1] - a[1]),
          x = a[0] + (b[0] - a[0]) * along + ((b[1] - a[1]) / long) * 0.03,
          y = a[1] + (b[1] - a[1]) * along - ((b[0] - a[0]) / long) * 0.03,
          [seaX, seaY] = ground.offshore(x, y);
        expect(ground.isOn(seaX, seaY)).toBe(false);
        // 둘레를 촘촘히 밟아 가장 가까운 데를 잰다
        const near = floor.flatMap((from, k) => {
          const to = floor[(k + 1) % floor.length];
          return Array.from({ length: 41 }, (_, n) =>
            Math.hypot(
              from[0] + ((to[0] - from[0]) * n) / 40 - seaX,
              from[1] + ((to[1] - from[1]) * n) / 40 - seaY,
            ),
          );
        });
        expect(Math.min(...near)).toBeGreaterThan(BALL + 0.15);
        expect(Math.hypot(seaX - x, seaY - y)).toBeLessThan(2.5);
      }
  });

  it("서자마자 마구 친 샷 → 여러 번 놓쳐도 구멍이 너그러워지지 않는다", () => {
    const links = rest(PLAIN);
    Object.assign(links, { slips: 4, strokes: 4 });
    links.since = 1;
    links.shoot(0, 0.2);
    const calm = links.mercy.near;
    const hasty = rest(PLAIN);
    Object.assign(hasty, { slips: 4, strokes: 4 });
    hasty.since = 0;
    hasty.shoot(0, 0.2);
    expect(hasty.mercy.near).toBeLessThan(calm);
  });

  it("벽 바로 옆에서 튕겨 침 → 점선이 셋보다 많다", () => {
    const links = rest({ ...PLAIN, tee: [-2, 0] });
    Object.assign(links.ball, { x: -2 });
    expect(links.preview(-1.2, 0.6).length).toBeGreaterThan(3);
  });

  it("같은 홀에서 여러 번 놓침 → 구멍이 너그러워지고 점선이 길어진다", () => {
    const links = rest(DESIGNS.bank[0]),
      before = { ...links.mercy },
      dots = links.preview(1, 1).length;
    links.slips = 4;
    expect(links.mercy.near).toBeGreaterThan(before.near);
    expect(links.preview(1, 1).length).toBeGreaterThan(dots);
  });
});

describe("움직이는 것에 밀린 공", () => {
  const moving = Object.entries(DESIGNS).flatMap(([name, designs]) =>
    designs
      .map((course, i) => ({ name: `${name} ${i}`, course }))
      .filter(({ course }) => course.stamps ?? course.chairs ?? course.drawers),
  );

  it.each(moving)(
    "$name: 아무렇게나 쳐도 → 한 장에 0.26m 넘게 안 튀고, 벽 속에 안 낀다",
    ({ course }) => {
      const rng = seeded(5),
        isOnTurf = (phase: string) => phase === "roll" || phase === "rest" || phase === "flat";
      let farthest = 0,
        deepest = 0;
      for (let k = 0; k < 12; k += 1) {
        const links = new Links(seeded(k), [course, course]);
        for (let frame = 0; frame < 500 && links.hole === 0; frame += 1) {
          const { x, y } = links.ball,
            before = links.phase;
          if (before === "rest" && frame % 60 === 0) links.shoot((rng() - 0.5) * 3, rng());
          links.advance(TICK);
          links.advance(TICK);
          if (!isOnTurf(before) || !isOnTurf(links.phase)) continue;
          farthest = Math.max(farthest, Math.hypot(links.ball.x - x, links.ball.y - y));
          deepest = Math.max(deepest, BALL - links.ground.room(links.ball.x, links.ball.y));
        }
      }
      expect(farthest).toBeLessThan(0.26);
      expect(deepest).toBeLessThan(0.03);
    },
  );
});

// 난이도: 같은 손은 판이 바뀌어도 비슷한 시간에 깬다
describe("난이도", () => {
  // 한 판 굴려 보는 데 오래 걸려 두 판만 본다. 가운데 값에 가까운 씨앗을 골랐다(40판의 가운데: 35·53·67초)
  it("기계 → 30초보다 빠를 수 없다", () => {
    const { times } = rounds("robot", [2, 20]);
    expect(Math.min(...times)).toBeGreaterThan(30);
  });

  it("잘하는 손 → 40~60초, 거의 안 놓친다", () => {
    const { times, misses } = rounds("good", [1, 26]);
    expect(Math.min(...times)).toBeGreaterThan(40);
    expect(Math.max(...times)).toBeLessThan(60);
    expect(Math.max(...misses)).toBeLessThanOrEqual(2);
  });

  it("보통 손 → 55~85초, 서너 번 놓치고, 물이나 도장을 만난다", () => {
    const { times, misses, mishaps } = rounds("fair", [4, 8]);
    expect(Math.min(...times)).toBeGreaterThan(55);
    expect(Math.max(...times)).toBeLessThan(85);
    expect(Math.min(...misses)).toBeGreaterThanOrEqual(3);
    expect(Math.max(...misses)).toBeLessThanOrEqual(5);
    expect(Math.min(...mishaps)).toBeGreaterThan(0);
  });

  // 오래 걸리던 씨앗들(200판에서 고른 것)을 나누어 본다
  it.each([[[118, 116, 42, 81]], [[29, 84, 16, 149]], [[18, 114, 185, 73]]])(
    "서툰 손(씨앗 %s) → 130초 안에 깬다",
    (seeds) => {
      const { times } = rounds("poor", seeds);
      expect(Math.max(...times)).toBeLessThan(130);
    },
  );

  const blind: [string, number, (rng: Rng) => { angle: number; power: number }][] = [
    ["앞으로만 세게", 0.3, () => ({ angle: 0, power: 1 })],
    ["앞으로 아무 세기", 0.5, (rng) => ({ angle: (rng() - 0.5) * 1.2, power: rng() })],
    ["아무 데나", 0.3, (rng) => ({ angle: rng() * Math.PI * 2, power: rng() })],
  ];
  it.each(blind)("마구 치기(%s) → 보통 손의 85초보다 느리다", (_, round, aim) => {
    const times = SEEDS.map((seed) => mash(new Links(seeded(seed)), aim, round, seeded(seed), 200));
    expect(Math.min(...times)).toBeGreaterThan(40);
    expect(middle(times)).toBeGreaterThan(85);
  });

  it("앞으로만 아무 세기로 치는 손 → 늦더라도 끝까지 깬다", () => {
    const forward = (rng: Rng) => ({ angle: (rng() - 0.5) * 1.2, power: rng() }),
      times = [2, 3, 5, 8].map((seed) =>
        mash(new Links(seeded(seed)), forward, 0.5, seeded(seed), 300),
      );
    expect(Math.max(...times)).toBeLessThan(200);
  });
});

/* ─── 내부 ─────────────────────────── */

/** 둘째 홀에 선 공: 첫 홀의 너그러운 구멍이 안 걸린다 */
function rest(course: Course): Links {
  const links = new Links(() => 0, [course, course]);
  links.hole = 1;
  return links;
}

/** 그 손이 씨앗마다 한 판씩 논 결과. mishaps: 물에 빠지고 도장에 찍힌 수 */
function rounds(hand: keyof typeof HANDS, seeds: readonly number[] = SEEDS) {
  const times: number[] = [],
    misses: number[] = [],
    mishaps: number[] = [];
  for (const seed of seeds) {
    const links = new Links(seeded(seed)),
      advance = links.advance.bind(links);
    let count = 0;
    links.advance = (dt) => {
      const events = advance(dt);
      count += events.filter(({ type }) => type === "splash" || type === "stamped").length;
      return events;
    };
    play(links, HANDS[hand], seeded(seed + 98), 300);
    times.push(links.time);
    misses.push(links.misses);
    mishaps.push(count);
  }
  return { times, misses, mishaps };
}

function run(links: Links, seconds: number): Happening[] {
  const out: Happening[] = [];
  for (let t = 0; t < seconds; t += TICK) out.push(...links.advance(TICK));
  return out;
}

function middle(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b),
    half = sorted.length / 2;
  return (sorted[Math.floor(half - 0.5)] + sorted[Math.floor(half)]) / 2;
}

describe("막판의 난간", () => {
  /** 마지막 홀에서 살짝 한 번 치고 설 때까지 보낸다 */
  const last = (seed: number) => {
    const { courses } = new Links(seeded(seed)),
      links = new Links(seeded(seed), courses.slice(-1)),
      heard: string[] = [];
    const pass = (seconds: number) => {
      for (let t = 0; t < seconds; t += TICK)
        for (const event of links.advance(TICK)) heard.push(event.type);
    };
    return { links, heard, pass };
  };

  it.each([1, 2, 3, 4, 5, 6])(
    "첫 공이 서면 한 번만 떨어지고, 그 변은 물가가 된다(씨앗 %i)",
    (seed) => {
      const { links, heard, pass } = last(seed),
        { drops = [], open = [] } = links.course;
      expect(drops.length).toBeGreaterThan(0);
      expect(heard).not.toContain("drop");
      links.shoot(0, 0.2);
      pass(4);
      links.shoot(0, 0.1);
      pass(4);
      expect(heard.filter((type) => type === "drop")).toHaveLength(1);
      expect(links.ground.course.open).toEqual([...open, ...drops]);
    },
  );

  it("다른 홀에는 없다", () => {
    const { courses } = new Links(seeded(3));
    expect(courses.slice(0, -1).filter((course) => course.drops)).toEqual([]);
  });
});
