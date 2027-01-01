import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { TURNS } from "../goal";
import { CALM, Spin, Stirrer } from "./rules";

const DT = 1 / 60;
type Hand = (spin: Spin, time: number) => number;

function play(hand: Hand, limit = 180, seed = 3): number {
  const spin = new Spin(seeded(seed));
  while (spin.time < limit) {
    spin.advance(DT, hand(spin, spin.time));
    if (spin.isClear) return spin.time;
  }
  return Infinity;
}

/** 후프를 보고 조금씩 당기는 손. late: 방향이 바뀐 것을 알아채는 시간, best: 낼 수 있는 가장 빠른 손 */
function looker(best: number, lead: number, late: number): Hand {
  let way = 1,
    seen = 0,
    slow = 0;
  return (spin) => {
    if (spin.way !== way) {
      seen += DT;
      if (seen >= late) {
        way = spin.way;
        seen = 0;
      }
    }
    slow = spin.tempo === "slow" ? slow + DT : 0;
    const most = slow >= late ? Math.min(best, CALM - 0.15) : best;
    return way * Math.min(most, spin.speed + lead);
  };
}

describe("Spin", () => {
  it("잘하는 손과 서툰 손 → 기록이 갈리고 서툰 손도 2분 안에 깬다", () => {
    const good = play(looker(2.8, 0.7, 0.2)),
      poor = play(looker(1.35, 0.4, 0.8));
    expect(good).toBeLessThan(60);
    expect(poor).toBeLessThan(120);
    expect(poor - good).toBeGreaterThan(20);
  });

  it("한쪽으로만 도는 손 → 얼마나 빠르든 못 깬다", () => {
    for (const rate of [0.8, 1.2, 1.6, 2, 2.6, 4])
      for (const way of [1, -1]) expect(play(() => rate * way)).toBe(Infinity);
  });

  it("보지 않고 이쪽저쪽 번갈아 도는 손 → 서툰 손의 가장 늦은 판보다도 한참 늦다", () => {
    for (const every of [1, 2, 3, 5, 7])
      for (const rate of [1.4, 2])
        for (let seed = 1; seed <= 10; seed += 1) {
          const blind: Hand = (_, t) => (Math.floor(t / every) % 2 === 0 ? rate : -rate);
          expect(play(blind, 110, seed)).toBe(Infinity);
        }
  });

  it("느린 박자에 1초 0.6바퀴까지 늦추는 손 → 그 박자에서 떨어지지 않는다", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const spin = new Spin(seeded(seed));
      let lost = 0;
      while (!spin.isClear && spin.time < 200) {
        const way = spin.isWarned ? -spin.way : spin.way,
          rate = spin.tempo === "slow" ? 0.6 : spin.speed + 0.6,
          wasSlow = spin.tempo === "slow",
          news = spin.advance(1 / 60, way * rate);
        if (wasSlow && news.some(({ type }) => type === "drop")) lost += 1;
      }
      expect(lost).toBe(0);
    }
  });

  it("아주 천천히 시작한 손 → 처음 5초 동안 떨어지지 않는다", () => {
    for (const rate of [0.3, 0.36, 0.42, 0.48]) {
      const spin = new Spin(seeded(1));
      while (spin.time < 5) spin.advance(1 / 60, rate);
      expect(spin.misses).toBe(0);
    }
  });

  it("마지막 판에서 손을 떼면 → 떨어지고 더 돌지 않는다", () => {
    const spin = new Spin(seeded(1));
    spin.turns = 90;
    spin.stage = 4;
    spin.speed = 2.5;
    spin.advance(DT, 2.5);
    for (let t = 0; t < 60; t += DT) spin.advance(DT, 0);
    expect(spin.isClear).toBe(false);
    expect(spin.turns).toBeLessThan(TURNS);
  });

  it("신나서 처음부터 아주 빨리 돌리면 → 놓치지 않고 바퀴가 쌓인다", () => {
    for (const rate of [2, 3, 4, 5]) {
      const spin = new Spin(seeded(1));
      while (spin.time < 10) spin.advance(DT, rate);
      expect(spin.misses).toBe(0);
      expect(spin.turns).toBeGreaterThan(10);
    }
  });

  it("방향은 보지만 세게만 돌리는 손 → 갇히지 않고 2분 안에 깬다", () => {
    for (const rate of [2.5, 3.2, 4]) {
      let way = 1,
        seen = 0;
      const seconds = play((spin) => {
        seen = spin.way === way ? 0 : seen + DT;
        if (seen > 0.4) way = spin.way;
        return way * rate;
      });
      expect(seconds).toBeLessThan(120);
    }
  });

  it("마지막 판에서 94바퀴에 손을 놓으면 → 저절로 도는 바퀴로 깨지지 않는다", () => {
    const spin = new Spin(seeded(1));
    spin.turns = 94;
    spin.stage = 4;
    spin.speed = 3.4;
    spin.advance(DT, 3.4);
    for (let t = 0; t < 30; t += DT) spin.advance(DT, 0);
    expect(spin.isClear).toBe(false);
  });

  it("다른 판 → 방향이 바뀌는 때가 다르다", () => {
    const flips = (seed: number) => {
      const spin = new Spin(seeded(seed)),
        hand = looker(2, 0.6, 0.2),
        at: number[] = [];
      while (!spin.isClear && spin.time < 120)
        for (const event of spin.advance(DT, hand(spin, spin.time)))
          if (event.type === "flip") at.push(Math.round(spin.turns));
      return at.join(" ");
    };
    expect(flips(1)).not.toBe(flips(2));
  });

  it("방향만 보고 늘 빠르게 돌리는 손 → 느린 박자에서 후프가 벗겨지고, 박자를 듣는 손보다 늦다", () => {
    const deaf = (seed: number) => {
      const spin = new Spin(seeded(seed));
      while (!spin.isClear && spin.time < 180) spin.advance(DT, spin.way * (spin.speed + 0.7));
      return spin;
    };
    for (const seed of [1, 2, 3, 4, 5]) {
      const spin = deaf(seed);
      expect(spin.misses).toBeGreaterThan(0);
      expect(spin.time).toBeGreaterThan(play(looker(9, 0.7, 0.3), 180, seed) + 3);
      expect(spin.time).toBeLessThan(120);
    }
  });

  it("처음에는 → 손을 대기 전까지 떨어지지 않는다", () => {
    const spin = new Spin(seeded(1));
    for (let t = 0; t < 10; t += DT) spin.advance(DT, 0);
    expect(spin.misses).toBe(0);
  });
});

/** 사람 같은 손: 방향과 박자를 late 초 늦게 알아채고, 가끔(slip) 한참(slow) 늦는다 */
function person(
  seed: number,
  best: number,
  lead: number,
  late: number,
  slip: number,
  slow: number,
) {
  const rng = seeded(900 + seed);
  let way: 1 | -1 = 1,
    tempo = "free",
    unseen = 0,
    unheard = 0,
    patience = late,
    hearing = late;
  return (spin: Spin) => {
    // 알림을 들으면 곧 바뀔 쪽으로 돌리려 한다
    const other = spin.way === 1 ? -1 : 1,
      asked = spin.isWarned ? other : spin.way;
    unseen = asked === way ? 0 : unseen + DT;
    if (unseen >= patience) {
      way = asked;
      unseen = 0;
      patience = rng() < slip ? slow : late;
    }
    if (spin.tempo !== tempo) unheard += DT;
    if (unheard >= hearing) {
      tempo = spin.tempo;
      unheard = 0;
      hearing = rng() < slip ? slow + 0.6 : late;
    }
    const most = tempo === "slow" ? Math.min(best, CALM - 0.15) : best;
    return way * Math.min(most, spin.speed + lead);
  };
}

describe("난이도", () => {
  const rounds = (best: number, lead: number, late: number, slip: number, slow: number) => {
    const all = Array.from({ length: 30 }, (_, seed) => {
      const spin = new Spin(seeded(seed + 1)),
        hand = person(seed, best, lead, late, slip, slow);
      while (!spin.isClear && spin.time < 200) spin.advance(DT, hand(spin));
      return spin;
    });
    const times = all.map((spin) => spin.time).sort((a, b) => a - b),
      misses = all.reduce((sum, spin) => sum + spin.misses, 0) / all.length;
    return { middle: times[15], worst: times[29], misses };
  };

  it("잘하는 손 → 40~60초, 거의 안 놓친다", () => {
    const { middle, misses } = rounds(2.6, 0.7, 0.25, 0.05, 0.7);
    expect(middle).toBeGreaterThan(40);
    expect(middle).toBeLessThan(60);
    expect(misses).toBeLessThan(1);
  });

  it("보통 손 → 55~85초, 한 판에 여러 번 놓친다", () => {
    const { middle, misses } = rounds(1.7, 0.5, 0.5, 0.3, 1.1);
    expect(middle).toBeGreaterThan(55);
    expect(middle).toBeLessThan(85);
    expect(misses).toBeGreaterThan(1.5);
  });

  it("서툰 손 → 어느 판이든 130초 안에 깬다", () => {
    expect(rounds(1.4, 0.4, 0.7, 0.4, 1.4).worst).toBeLessThan(130);
  });

  it("1초에 한 바퀴로 느리고 고르게 도는 손 → 놓칠수록 봐줘서 2분 안에 깬다", () => {
    for (let seed = 1; seed <= 20; seed += 1)
      expect(play(looker(1, 1, 0.4), 180, seed)).toBeLessThan(120);
  });
});

describe("놓친 뒤", () => {
  it("느린 박자에 늦췄다가 FAST! 를 듣고 올린 손 → 바로 뒤에 놓치지 않는다", () => {
    for (const quick of [1.7, 1.9, 3]) {
      let early = 0;
      for (let seed = 1; seed <= 20; seed += 1) {
        const spin = new Spin(seeded(seed));
        let sinceFast = Infinity;
        while (!spin.isClear && spin.time < 200) {
          const isQuick = spin.tempo !== "slow" && sinceFast > 0.4,
            way = spin.isWarned ? -spin.way : spin.way,
            events = spin.advance(DT, way * (isQuick ? quick : 0.7));
          sinceFast += DT;
          if (events.some((e) => e.type === "tempo" && e.tempo === "fast")) sinceFast = 0;
          if (sinceFast < 2 && events.some((e) => e.type === "drop")) early += 1;
        }
      }
      expect(early).toBe(0);
    }
  });

  it("왼쪽으로 시작한 손 → 그쪽으로 바로 바퀴가 쌓인다", () => {
    const spin = new Spin(seeded(1), -1);
    while (spin.time < 3) spin.advance(DT, -1.3);
    expect(spin.turns).toBeGreaterThan(2);
  });

  it("거꾸로 도는 손 → 방향이 틀렸다고 알 수 있다", () => {
    const spin = new Spin(seeded(1));
    for (let t = 0; t < 0.5; t += DT) spin.advance(DT, -1.3);
    expect(spin.isWrongWay).toBe(true);
  });

  it("떨어졌다 올라오는 후프 → 한 장 사이에 튀지 않는다", () => {
    const spin = new Spin(seeded(1));
    for (let t = 0; t < 3; t += DT) spin.advance(DT, 1.3);
    let before = spin.height;
    while (spin.time < 20) {
      spin.advance(DT, 0);
      expect(Math.abs(spin.height - before)).toBeLessThan(0.15);
      before = spin.height;
    }
    expect(spin.misses).toBeGreaterThan(0);
  });

  it("놓쳐 바닥에 닿은 후프 → 바닥 아래로 내려가지 않는다", () => {
    const spin = new Spin(seeded(3));
    let lowest = 1;
    while (spin.time < 60) {
      const way = spin.time > 8 ? -spin.way : spin.way;
      spin.advance(DT, way);
      lowest = Math.min(lowest, spin.height);
    }
    expect([lowest, spin.misses > 3]).toEqual([0, true]);
  });

  it("박자가 바뀌면 → 그 말을 읽는 동안 방향 말이 덮지 않는다", () => {
    const gaps: number[] = [];
    for (let seed = 1; seed <= 20; seed++) {
      const spin = new Spin(seeded(seed)),
        hand = looker(1.5, 0.3, 0.3);
      let changed = -Infinity;
      while (!spin.isClear && spin.time < 150) {
        const speed = hand(spin, spin.time);
        for (const { type } of spin.advance(DT, speed)) {
          if (type === "tempo") changed = spin.time;
          if (type === "warn") gaps.push(spin.time - changed);
        }
      }
    }
    expect(Math.min(...gaps)).toBeGreaterThan(0.75);
  });

  it("첫 판에서 느려서 두 번 놓치고 손을 떼면 → 한 번 더 떨어진 뒤 기다리고, 흥도 바퀴도 안 오른다", () => {
    const spin = new Spin(seeded(1));
    // 3초 돌리고 7초 쉬기를 두 번, 그리고 다시 돌리다 손을 뗀다
    const hand = () => (spin.time < 22 && spin.time % 10 < 3 ? 1.2 : 0);
    while (spin.time < 30) spin.advance(DT, hand());
    expect(spin.isWaiting).toBe(true);
    const { turns, misses } = spin;
    while (spin.time < 60) spin.advance(DT, 0);
    expect(spin).toMatchObject({ turns, misses, groove: 0 });
    for (let t = 0; t < 4; t += DT) spin.advance(DT, spin.way * 1.2);
    expect(spin.isWaiting).toBe(false);
    expect(spin.turns).toBeGreaterThan(turns);
  });
});

describe("방향 알림", () => {
  /** 알림에 react 초 만에 답하는 손. 기다리는 손은 Infinity */
  const listener = (react: number): Hand => {
    let way = 1,
      heard = 0,
      slow = 0;
    return (spin) => {
      heard = spin.isWarned ? heard + DT : 0;
      if (heard >= react) way = spin.way === 1 ? -1 : 1;
      else if (!spin.isWarned) way = spin.way;
      slow = spin.tempo === "slow" ? slow + DT : 0;
      const most = slow >= 0.25 ? CALM - 0.15 : 2.6;
      return way * Math.min(most, spin.speed + 0.7);
    };
  };

  it("REVERSE! 를 듣고 바로 돌린 손 → 놓치지 않고, 고양이를 기다린 손보다 늦지 않다", () => {
    for (const react of [0.1, 0.15, 0.25, 0.45, 0.8]) {
      let prompt = 0,
        patient = 0;
      for (let seed = 1; seed <= 20; seed += 1) {
        prompt += play(listener(react), 180, seed);
        patient += play(listener(Infinity), 180, seed);
      }
      expect(prompt).toBeLessThanOrEqual(patient * 1.02);
    }
  });

  it("알림에 바로 답한 손 → 방향이 틀렸다는 꾸중을 듣지 않는다", () => {
    const spin = new Spin(seeded(2)),
      hand = listener(0.2);
    while (!spin.isClear && spin.time < 120) {
      spin.advance(DT, hand(spin, spin.time));
      expect(spin.isWrongWay).toBe(false);
    }
    expect(spin.misses).toBe(0);
  });

  it("계속 거꾸로 도는 손 → 놓칠 때마다 방향 탓이라고 알린다", () => {
    const spin = new Spin(seeded(1)),
      causes: boolean[] = [];
    while (spin.time < 1) spin.advance(DT, 1.5);
    while (spin.time < 20)
      for (const event of spin.advance(DT, spin.way * -1.5))
        if (event.type === "drop") causes.push(event.isStray);
    expect(causes.length).toBeGreaterThan(2);
    expect(causes.every(Boolean)).toBe(true);
  });
});

describe("Stirrer", () => {
  const draw = (path: (t: number) => readonly [number, number], seconds = 2) => {
    const stir = new Stirrer();
    stir.down(...path(0));
    for (let t = DT; t < seconds; t += DT) {
      stir.move(...path(t));
      stir.settle(DT);
    }
    return stir.rate;
  };

  it("1초에 한 바퀴 반 그리는 원 → 어느 쪽인지와 빠르기를 읽는다", () => {
    const circle = (way: number) => (t: number) =>
      [
        100 + 60 * Math.cos(t * 3 * Math.PI * way),
        100 + 60 * Math.sin(t * 3 * Math.PI * way),
      ] as const;
    expect(draw(circle(1))).toBeCloseTo(1.5, 0);
    expect(draw(circle(-1))).toBeCloseTo(-1.5, 0);
  });

  it("납작한 타원과 아주 작은 원 → 돌지 않은 것으로 읽는다", () => {
    const oval = (wide: number, tall: number) => (t: number) =>
      [100 + wide * Math.cos(t * 9), 100 + tall * Math.sin(t * 9)] as const;
    expect(Math.abs(draw(oval(70, 8)))).toBeLessThan(0.3);
    expect(Math.abs(draw(oval(5, 5)))).toBeLessThan(0.3);
    expect(draw(oval(60, 35))).toBeGreaterThan(1);
  });

  it("떼었다가 같은 쪽으로 되풀이해 긋는 손 → 원이 아니라고 안다", () => {
    const stir = new Stirrer();
    for (let i = 0; i < 8; i += 1) {
      stir.down(110, 620);
      for (let t = 0; t < 0.15; t += DT) {
        stir.move(110 + (t / 0.15) * 170, 620);
        stir.settle(DT);
      }
      stir.up();
    }
    expect(stir.isFlat).toBe(true);
  });

  it("좌우로 비비는 손 → 돌지 않은 것으로 읽는다", () => {
    const rate = draw((t) => [100 + 90 * Math.sin(t * 25), 100 + 2 * Math.sin(t * 13)]);
    expect(Math.abs(rate)).toBeLessThan(0.4);
  });
});
