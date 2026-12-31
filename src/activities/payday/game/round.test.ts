import { describe, expect, it } from "vitest";

import type { Item, Round, RoundEvent } from "./round";
import { beginRound, keepGoing, startRound, stepRound, sweepBad, tempoLevel } from "./round";
import type { Kind } from "./rules";
import { CATCH_Y, KINDS } from "./rules";
import { FRAME, fumbling, greedy, human, perfect, play, shaker, still } from "./testing/bots";

const SEEDS = Array.from({ length: 40 }, (_, i) => i * 7919 + 3);

/** 길을 비우고 원하는 것 하나만 떨어뜨린 판 */
function roundWith(kind: Kind, x: number, count = 0): Round {
  const round = startRound(120, 1);
  beginRound(round);
  round.items.length = 0;
  round.course.drops.length = 0;
  round.course.at = 1e6;
  round.count = count;
  const item: Item = {
    id: 99,
    kind,
    x,
    y: CATCH_Y + 0.2,
    landX: x,
    landAt: round.time + 0.05,
    speed: 4,
    isSpill: false,
    vx: 0,
    vy: 0,
    isPast: false,
    isBait: false,
  };
  round.items.push(item);
  return round;
}

// 처음 10초(조금만 잃는 때)를 넘긴 판으로 만든다
function late(round: Round) {
  round.time = 20;
  round.comboAt = 20;
  for (const item of round.items) item.landAt = round.time + 0.05;
}

/** seconds 동안 가만히 서서 일어난 일을 모은다 */
function run(round: Round, seconds: number, wanted = 0): RoundEvent[] {
  const seen: RoundEvent[] = [];
  for (let t = 0; t < seconds; t += FRAME) seen.push(...stepRound(round, wanted, FRAME));
  return seen;
}

describe("round", () => {
  it("시작 전에는 시계가 돌지 않고 아무것도 떨어지지 않는다", () => {
    const round = startRound(120, 5);
    run(round, 3);
    expect(round.time).toBe(0);
    expect(round.count).toBe(0);
    expect(round.items).toHaveLength(1);
  });

  it("첫 손길 → 떠 있던 동전이 바로 들어온다(1초 안에 첫 보상)", () => {
    const round = startRound(120, 5);
    beginRound(round);
    const seen = run(round, 1);
    expect(seen.some((event) => event.type === "catch")).toBe(true);
    expect(round.count).toBeGreaterThanOrEqual(1);
  });

  it.each([
    ["coin", 1],
    ["note", 3],
    ["gold", 5],
  ] as const)("%s 를 받으면 %i 개가 모인다", (kind, value) => {
    const round = roundWith(kind, 0);
    run(round, 0.5);
    expect(round.count).toBe(value);
  });

  it("손이 닿지 않는 동전은 바닥에 떨어진다(모이지 않는다)", () => {
    const round = roundWith("coin", 1.2);
    const seen = run(round, 1);
    expect(round.count).toBe(0);
    expect(seen.some((event) => event.type === "floor")).toBe(true);
  });

  it("처음 10초 안에 맞으면 세 개만 잃는다", () => {
    const round = roundWith("bill", 0, 30);
    const seen = run(round, 0.3);
    expect(seen.find((event) => event.type === "hit")).toMatchObject({ lost: 3 });
    expect(round.count).toBe(27);
  });

  it("고지서를 맞으면 동전 열두 개가 튀어 나가고, 그 동전은 다시 떨어진다", () => {
    const round = roundWith("bill", 0, 30);
    late(round);
    const seen = run(round, 0.3);
    const hit = seen.find((event) => event.type === "hit");
    expect(hit).toMatchObject({ kind: "bill", lost: 12 });
    expect(round.count).toBe(18);
    expect(round.hits).toBe(1);
    expect(round.items.filter((item) => item.isSpill)).toHaveLength(12);
  });

  it("가진 것이 열두 개보다 적으면 가진 만큼만 잃는다", () => {
    const round = roundWith("bill", 0, 3);
    const seen = run(round, 0.3);
    expect(seen.find((event) => event.type === "hit")).toMatchObject({ lost: 3 });
    expect(round.count).toBe(0);
  });

  it("튀어 나간 동전은 쫓아가면 도로 받는다", () => {
    const round = roundWith("bill", 0, 30);
    late(round);
    for (let t = 0; t < 4; t += FRAME) stepRound(round, perfect(round), FRAME);
    expect(round.count).toBeGreaterThan(21);
  });

  it("빈 저금통으로 맞으면 잃는 것이 없다(0 아래로 내려가지 않는다)", () => {
    const round = roundWith("bill", 0, 0);
    const seen = run(round, 0.3);
    expect(seen.find((event) => event.type === "hit")).toMatchObject({ lost: 0 });
    expect(round.count).toBe(0);
    expect(round.items.filter((item) => item.isSpill)).toHaveLength(0);
  });

  it("고지서가 옆을 스치면 맞지 않고 '스쳤다'만 알린다", () => {
    const reach = KINDS.bill.reach;
    const round = roundWith("bill", reach + 0.15, 10);
    const seen = run(round, 0.5);
    expect(round.count).toBe(10);
    expect(seen.filter((event) => event.type === "graze")).toHaveLength(1);
    expect(seen.some((event) => event.type === "hit")).toBe(false);
  });

  it("맞은 직후에는 잠깐 다시 맞지 않는다", () => {
    const round = roundWith("bill", 0, 30);
    run(round, 0.1);
    const again = roundWith("bill", 0);
    round.items.push(...again.items);
    round.items[round.items.length - 1].landAt = round.time + 0.05;
    run(round, 0.3);
    expect(round.hits).toBe(1);
  });

  it("목표에 닿으면 깼다고 정확히 한 번만 알리고, 같은 걸음에 고지서를 맞지 않는다", () => {
    const round = roundWith("coin", 0, 119);
    const bill = roundWith("bill", 0).items[0];
    round.items.unshift(bill);
    const seen = run(round, 2);
    expect(seen.filter((event) => event.type === "clear")).toHaveLength(1);
    expect(seen.some((event) => event.type === "hit")).toBe(false);
    expect(round.mode).toBe("done");
    expect(round.count).toBe(120);
  });

  it("금화로 목표를 넘겨도 목표의 수에서 멈춘다", () => {
    const round = roundWith("gold", 0, 118);
    run(round, 0.5);
    expect(round.count).toBe(120);
  });

  it("자석을 받으면 얼마 동안 조금 떨어진 동전도 끌려온다", () => {
    const round = roundWith("magnet", 0);
    run(round, 0.3);
    expect(round.magnet).toBeGreaterThan(0);
    const coin = roundWith("coin", 0.62).items[0];
    coin.landAt = round.time + 0.6;
    coin.y = CATCH_Y + 2.4;
    round.items.push(coin);
    run(round, 1);
    expect(round.count).toBe(1);
  });

  it("계속 놀기 → 목표 없이 0 부터 다시 모으고, 다시는 깨지 않는다", () => {
    const { round } = play(11, perfect, 200);
    expect(round.mode).toBe("done");
    keepGoing(round);
    const seen: RoundEvent[] = [];
    for (let t = 0; t < 60; t += FRAME) seen.push(...stepRound(round, perfect(round), FRAME));
    expect(seen.some((event) => event.type === "clear")).toBe(false);
    expect(round.count).toBeGreaterThan(120);
  });

  it("새 판은 앞 판의 것을 하나도 물려받지 않는다", () => {
    const { round: played } = play(11, human(11, 0.2), 200);
    expect(played.time).toBeGreaterThan(0);
    const fresh = startRound(120, 11);
    expect(fresh).toMatchObject({ mode: "wait", time: 0, count: 0, combo: 0, hits: 0, best: 0 });
    expect(fresh.magnet + fresh.daze + fresh.shield).toBe(0);
    expect(fresh.items).toHaveLength(1);
  });
});

describe("이어 받기와 빠르기", () => {
  it("이어 받을수록 다음 동전들이 촘촘히 온다", () => {
    const round = startRound(null, 5);
    beginRound(round);
    round.combo = 30;
    round.comboAt = 1e6;
    run(round, 0.1);
    expect(round.course.tempo).toBeLessThan(0.7);
    expect(round.course.tempo).toBeGreaterThanOrEqual(0.5);
  });

  it("길 위의 동전을 놓치면 이어 받기가 끊기고 빠르기가 처음으로 돌아간다", () => {
    const round = roundWith("coin", 1.4);
    round.combo = 30;
    round.comboAt = round.time;
    run(round, 1);
    expect(round.combo).toBe(0);
    expect(round.course.tempo).toBe(1);
  });

  it("길 밖의 덤은 놓쳐도 이어 받기가 끊기지 않는다", () => {
    const round = roundWith("gold", 1.4);
    round.items[0].isBait = true;
    round.combo = 30;
    round.comboAt = round.time + 5;
    run(round, 1);
    expect(round.combo).toBe(30);
  });

  it("빠르기 단계는 여섯 개마다 하나씩, 일곱 단계까지 오른다", () => {
    expect([0, 5, 6, 12, 41, 42, 200].map(tempoLevel)).toEqual([0, 0, 1, 2, 6, 7, 7]);
  });

  it("맞으면 이어 받기가 끊긴다", () => {
    const round = roundWith("bill", 0, 30);
    round.combo = 30;
    round.comboAt = round.time;
    run(round, 0.3);
    expect(round.combo).toBe(0);
  });
});

describe("자석", () => {
  it("자석이 도는 동안에는 고지서가 저금통을 비켜 떨어진다", () => {
    const round = roundWith("bill", 0.05, 30);
    round.magnet = 3;
    round.items[0].y = CATCH_Y + 1.2;
    round.items[0].landAt = round.time + 0.3;
    const seen = run(round, 1);
    expect(seen.some((event) => event.type === "hit")).toBe(false);
    expect(round.count).toBe(30);
  });
});

describe("깬 뒤", () => {
  it("공중에 남은 피할 것은 걷어 가고, 남은 동전은 계속 떨어져 바닥에 닿는다", () => {
    const round = roundWith("coin", 0, 119);
    const bill = roundWith("bill", 1).items[0];
    const late = roundWith("coin", -1.2).items[0];
    bill.landAt = round.time + 1;
    late.landAt = round.time + 0.6;
    late.id = 7;
    round.items.unshift(bill, late);
    run(round, 0.2);
    expect(round.mode).toBe("done");
    const swept = sweepBad(round);
    expect(swept.map((item) => item.kind)).toEqual(["bill"]);
    const seen = run(round, 2);
    expect(seen.filter((event) => event.type === "floor")).toHaveLength(1);
    expect(round.items).toHaveLength(0);
    expect(round.count).toBe(120);
  });
});

// 수백 판을 끝까지 돌린다 — 다른 테스트와 함께 돌 때도 시간에 쫓기지 않게 넉넉히 준다
describe("한 판의 길이", { timeout: 60_000 }, () => {
  const median = (values: number[]): number =>
    [...values].sort((a, b) => a - b)[values.length >> 1];
  const timesOf = (bot: (seed: number) => ReturnType<typeof human>): number[] =>
    SEEDS.map((seed) => play(seed, bot(seed), 240).clearedAt ?? Infinity);

  it("가장 빠른 길(덤까지 다 받는 빈틈없는 손)도 31초를 넘긴다 — 서버가 30초 아래를 받지 않는다", () => {
    const seeds = Array.from({ length: 300 }, (_, i) => i * 7919 + 3);
    const times = seeds.map((seed) => play(seed, greedy, 200).clearedAt ?? Infinity);
    expect(Math.min(...times)).toBeGreaterThan(31);
    expect(Math.max(...times)).toBeLessThan(40);
  });

  it("같은 솜씨면 어느 판이든 비슷한 때에 끝난다(길만 따라가는 빈틈없는 손: 열에 여덟 판이 2.5초 안)", () => {
    const times = timesOf(() => perfect).sort((a, b) => a - b),
      tenth = Math.floor(times.length / 10);
    expect(times[times.length - 1 - tenth] - times[tenth]).toBeLessThan(2.5);
    expect(times[times.length - 1] - times[0]).toBeLessThan(5);
  });

  it("솜씨가 기록을 가른다: 빈틈없는 손 < 익숙한 손 < 보통 손 < 서툰 손", () => {
    const best = median(timesOf(() => greedy)),
      clean = median(timesOf(() => perfect)),
      skilled = median(timesOf((seed) => human(seed, 0.8))),
      normal = median(timesOf((seed) => human(seed, 0.5))),
      clumsy = median(timesOf((seed) => human(seed, 0.2)));
    expect(best / normal).toBeLessThanOrEqual(0.75);
    expect(clean / clumsy).toBeLessThanOrEqual(0.7);
    expect(skilled - clean).toBeGreaterThan(2);
    expect(normal - skilled).toBeGreaterThan(2);
  });

  it("욕심내면 빨라진다: 빈틈없는 손도, 실수 섞인 사람 손도 덤을 노리는 쪽이 빠르다", () => {
    expect(median(timesOf(() => perfect)) - median(timesOf(() => greedy))).toBeGreaterThan(0.7);
    for (const skill of [0.5, 0.8]) {
      const plain = median(timesOf((seed) => human(seed, skill))),
        baited = median(timesOf((seed) => human(seed, skill, true)));
      expect(plain - baited).toBeGreaterThan(0.5);
    }
  });

  it("실수는 기록에 남는다: 두 번 맞으면 3초 넘게 늦는다", () => {
    const clean = median(timesOf(() => perfect)),
      twice = median(timesOf(() => fumbling([12, 22])));
    expect(twice - clean).toBeGreaterThan(3);
  });

  it.each([2011429, 2130214])(
    "기둥을 받느라 서 있던 자리로 고지서가 따라오지 않는다(씨앗 %i)",
    (seed) => {
      expect(play(seed, perfect, 100, null).round.hits).toBe(0);
    },
  );

  it("길을 따라가는 손은 300판 내내 한 번도 맞지 않는다 — 피할 수 없는 배치가 없다", () => {
    const seeds = Array.from({ length: 300 }, (_, i) => i * 7919 + 3);
    const hits = seeds.map((seed) => play(seed, perfect, 100, null).round.hits);
    const total = hits.reduce((sum, count) => sum + count, 0);
    expect(total).toBe(0);
  });

  it("덤을 다 받으러 다녀도 정확하면 맞지 않는다", () => {
    const seeds = Array.from({ length: 100 }, (_, i) => i * 7919 + 3);
    const hits = seeds.map((seed) => play(seed, greedy, 100, null).round.hits);
    expect(hits.reduce((sum, count) => sum + count, 0)).toBe(0);
  });

  it("가만히 서 있으면 2분이 지나도 못 깬다", () => {
    const seeds = Array.from({ length: 80 }, (_, i) => i * 104729 + 17);
    const cleared = [...SEEDS, ...seeds].filter(
      (seed) => play(seed, still, 120).clearedAt !== null,
    );
    expect(cleared).toHaveLength(0);
  });

  it("마구 흔들면 30초에 목표의 반도 못 모으고, 깨더라도 90초를 넘긴다", () => {
    const at30 = SEEDS.map((seed) => play(seed, shaker, 30).round.count);
    expect(Math.max(...at30)).toBeLessThan(60);
    const times = SEEDS.map((seed) => play(seed, shaker, 150).clearedAt ?? Infinity);
    expect(Math.min(...times)).toBeGreaterThan(90);
  });

  it("아주 서툰 손도 2분 반 안에는 깬다", () => {
    const times = timesOf((seed) => human(seed, 0));
    expect(Math.max(...times)).toBeLessThan(150);
    expect(Math.min(...times)).toBeGreaterThan(40);
  });
});
