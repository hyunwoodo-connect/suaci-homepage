import { describe, expect, it } from "vitest";

import type { Item, Round, RoundEvent } from "./round";
import { isNice } from "./kinds";
import {
  OOPS_LOSS,
  beginStroke,
  capAt,
  rateAt,
  slashRound,
  startRound,
  stepRound,
  waveAt,
} from "./round";
import { seeded } from "./seeded";
import {
  GOOD,
  MACHINE,
  MASTER,
  NEWBIE,
  SLOWEST,
  TAPPER,
  USUAL,
  WILD,
  median,
  play,
  times,
} from "./testing/players";

const DT = 1 / 60;
const GOAL = 120;

function begin(seed = 1, goal: number | null = GOAL): Round {
  return startRound(goal, seeded(seed));
}

function poke(round: Round, item: Item): RoundEvent[] {
  return slashRound(round, item.x - 0.01, item.y, item.x + 0.01, item.y);
}

function flyUntil(round: Round, isDone: (round: Round) => boolean, events: RoundEvent[] = []) {
  while (!isDone(round) && round.time < 60) events.push(...stepRound(round, DT));
}

/** 폰 바로 위에서 손가락을 좌우로 비비기만 한다(lift 초마다 뗐다 댄다). 걸린 시간을 돌려준다 */
function rub(seed: number, lift: number): number {
  const round = begin(seed);
  beginStroke(round);
  slashRound(round, -0.3, 1.9, 0.3, 2.0);
  let phase = 0,
    held = 0,
    lastX = 0;
  while (!round.isCleared && round.time < 240) {
    stepRound(round, DT);
    phase += DT * 4 * Math.PI * 2;
    held += DT;
    if (held > lift && round.time - round.strokeAt > 0.5) {
      beginStroke(round);
      held = 0;
    }
    const x = Math.sin(phase) * 0.3;
    slashRound(round, lastX, 1.4, x, 1.4);
    lastX = x;
  }
  return round.time;
}

describe("round", () => {
  it("처음에는 알림 하나가 폰 위에 떠 있다", () => {
    const round = begin();
    expect(round.items).toHaveLength(1);
    expect(round.items[0].isNice).toBe(false);
  });

  it("일 알림을 그으면 꺼지고 수가 는다", () => {
    const round = begin();
    const events = poke(round, round.items[0]);
    expect(events[0].type).toBe("cut");
    expect(round.count).toBe(1);
    expect(round.items).toHaveLength(0);
  });

  it("닿지 않게 그으면 아무 일도 없다", () => {
    const round = begin();
    const events = slashRound(round, -0.6, 0.5, 0.6, 0.5);
    expect(events).toHaveLength(0);
    expect(round.count).toBe(0);
  });

  it("빠르게 그어 프레임 사이로 지나가도 선분에 닿으면 꺼진다", () => {
    const round = begin();
    const events = slashRound(round, -3, 1.95, 3, 1.95);
    expect(events.map((e) => e.type)).toEqual(["cut"]);
  });

  it("놓친 알림은 벌 없이 사라진다", () => {
    const round = begin();
    const events: RoundEvent[] = [];
    while (round.time < 3) events.push(...stepRound(round, DT));
    expect(events.some((e) => e.type === "miss")).toBe(true);
    expect(round.count).toBe(0);
  });

  it("반가운 알림은 처음에 혼자 나온다 — 그 전에는 긋는 것만 익힌다", () => {
    let seenAlone: boolean | null = null,
      cutsBefore = 0;
    const { round } = play(MACHINE, 3, GOAL, (now) => {
      const nice = now.items.find((item) => item.isNice);
      if (!nice || seenAlone !== null) return;
      seenAlone = now.items.length === 1 && now.queue.length === 0;
      cutsBefore = now.cuts;
    });
    expect(round.isCleared).toBe(true);
    expect(seenAlone).toBe(true);
    expect(cutsBefore).toBeGreaterThan(5);
  });

  it("한 획에 셋을 끄면 덤 하나, 다섯이면 하나 더", () => {
    const round = begin();
    round.items = [0, 1, 2, 3, 4].map((i) => ({
      ...round.items[0],
      id: 10 + i,
      x: -0.5 + i * 0.25,
    }));
    beginStroke(round);
    const events = slashRound(round, -1, 1.95, 1, 1.95);
    const bonuses = events.map((e) => (e.type === "cut" ? e.bonus : -1));
    expect(bonuses).toEqual([0, 0, 1, 0, 1]);
    expect(round.count).toBe(7);
    expect(round.bestCombo).toBe(5);
  });

  it("뜸을 들이면 이어 긋기가 끊긴다", () => {
    const round = begin();
    const first = round.items[0];
    round.items = [first, { ...first, id: 11, x: 0.5 }, { ...first, id: 12, x: -0.5 }];
    beginStroke(round);
    poke(round, round.items[0]);
    poke(round, round.items[0]);
    stepRound(round, 0.6);
    const events = poke(round, round.items[0]);
    expect(events[0]).toMatchObject({ type: "cut", hits: 1, bonus: 0 });
  });

  it("반가운 것을 그으면 꺼 둔 수가 되돌아가고 그 획은 끊긴다", () => {
    const round = begin();
    const first = round.items[0];
    round.count = 10;
    round.items = [
      { ...first, id: 11, x: -0.4, kind: "chicken", isNice: true },
      { ...first, id: 12, x: 0.4 },
    ];
    beginStroke(round);
    const events = slashRound(round, -1, 1.95, 1, 1.95);
    expect(events.map((e) => e.type)).toEqual(["oops"]);
    expect(round.count).toBe(10 - OOPS_LOSS);
    expect(slashRound(round, -1, 1.95, 1, 1.95)).toHaveLength(0);
    beginStroke(round);
    expect(slashRound(round, -1, 1.95, 1, 1.95)).toHaveLength(1);
  });

  it("끈 것이 없을 때 반가운 것을 그어도 0 아래로 내려가지 않는다", () => {
    const round = begin();
    round.items = [{ ...round.items[0], kind: "heart", isNice: true }];
    const events = poke(round, round.items[0]);
    expect(events[0]).toMatchObject({ type: "oops", lost: 0 });
    expect(round.count).toBe(0);
  });

  it("반가운 것은 그림보다 좁게 닿는다 — 스치기만 해서는 안 꺼진다", () => {
    const round = begin();
    round.items = [{ ...round.items[0], kind: "parcel", isNice: true }];
    const events = slashRound(round, -1, 1.95 + 0.18, 1, 1.95 + 0.18);
    expect(events).toHaveLength(0);
  });

  it("막 튀어나온 반가운 것은 폰 앞의 손가락에 걸리지 않는다", () => {
    const round = begin(5);
    flyUntil(round, (r) => r.items.some((item) => item.isNice));
    const fresh = round.items.find((item) => item.isNice);
    expect(fresh).toBeDefined();
    const types = fresh ? poke(round, fresh).map((e) => e.type) : [];
    expect(types).not.toContain("oops");
  });

  it("목표를 채우면 한 번만 깨고, 같은 획의 나머지는 건드리지 않는다", () => {
    const round = begin();
    const first = round.items[0];
    round.count = GOAL - 1;
    round.items = [
      { ...first, id: 11, x: -0.4 },
      { ...first, id: 12, x: 0, kind: "chicken", isNice: true },
      { ...first, id: 13, x: 0.4 },
    ];
    const events = slashRound(round, -1, 1.95, 1, 1.95);
    expect(events.map((e) => e.type)).toEqual(["cut", "clear"]);
    expect(round.count).toBe(GOAL);
    expect(slashRound(round, -1, 1.95, 1, 1.95)).toHaveLength(0);
    expect(stepRound(round, DT)).toHaveLength(0);
  });

  it("목표를 채우면 날던 알림도 나오려던 알림도 판에서 사라진다 — 방해 금지가 켜졌는데 다시 뜨지 않는다", () => {
    const round = begin();
    const first = round.items[0];
    round.count = GOAL - 1;
    round.items = [
      { ...first, id: 11, x: -0.4 },
      { ...first, id: 12, x: 0.4 },
      { ...first, id: 13, y: 1.2, kind: "parcel", isNice: true },
    ];
    round.queue = [{ kind: "mail", land: 0, lift: 0.5, drop: 0, after: 0.1 }];
    slashRound(round, -1, 1.95, 0, 1.95);
    expect(round.isCleared).toBe(true);
    expect(round.items).toHaveLength(0);
    expect(round.queue).toHaveLength(0);
  });

  it("덤으로 목표를 넘어도 수는 목표에서 멈춘다", () => {
    const round = begin();
    const first = round.items[0];
    round.count = GOAL - 1;
    round.strokeHits = 2;
    round.strokeAt = round.time;
    round.items = [first];
    poke(round, first);
    expect(round.count).toBe(GOAL);
  });

  it("끝없이 놀 때는 깨지 않는다", () => {
    const round = begin(2, null);
    while (round.time < 80) {
      stepRound(round, DT);
      beginStroke(round);
      for (const item of [...round.items]) if (!item.isNice && item.age > 0.3) poke(round, item);
    }
    expect(round.isCleared).toBe(false);
    expect(round.count).toBeGreaterThan(GOAL);
  });

  it("갈수록 빨리 나온다", () => {
    expect(rateAt(40)).toBeGreaterThan(rateAt(0) * 1.4);
    // 느린 손도 2분 안에 깨게, 뒤로 갈수록 더 가파르게 오른다
    expect(rateAt(70) - rateAt(50)).toBeGreaterThan((rateAt(40) - rateAt(20)) * 3);
    expect(rateAt(900)).toBe(rateAt(600));
  });

  it("묶음을 빨리 다 끄면 다음 묶음이 앞당겨 나온다", () => {
    const untilNext = (isCut: boolean) => {
      const round = begin();
      if (isCut) poke(round, round.items[0]);
      flyUntil(round, (now) => now.waves > 0);
      return round.time;
    };
    expect(untilNext(true)).toBeLessThan(untilNext(false) * 0.5);
  });

  it("놓쳐서 빈 판은 재촉하지 않는다", () => {
    const round = begin();
    flyUntil(round, (now) => now.waves > 0);
    const since = round.time;
    flyUntil(round, (now) => now.waves > 1);
    // 저절로 차는 빠르기로만: 알림 하나에 1초를 넘게 기다린다
    expect(round.time - since).toBeGreaterThan(1);
  });

  it("묶음의 차례는 판마다 같다 — 기록이 운에 달리지 않는다", () => {
    const order = (seed: number) => {
      const sizes: string[] = [];
      let waves = 0;
      play(MACHINE, seed, GOAL, (now) => {
        if (now.waves === waves) return;
        waves = now.waves;
        // 묶음의 첫 알림은 그 프레임에 이미 튀어나와 있다
        const fresh = now.items.filter((item) => item.age < DT * 1.5).map((item) => item.kind),
          kinds = [...fresh, ...now.queue.map((queued) => queued.kind)],
          nice = kinds.filter((kind) => isNice(kind)).length;
        sizes.push(`${kinds.length - nice}+${nice}`);
      });
      return sizes.slice(0, 20).join(" ");
    };
    expect(order(1)).toBe(order(2));
    expect(waveAt(4)).toEqual([0, 1]);
  });

  it("처음 나오는 반가운 알림은 나는 내내 혼자다 — 무엇인지 볼 틈이 있다", () => {
    for (let seed = 1; seed <= 8; seed += 1) {
      let first = -1,
        around = 0;
      play(USUAL, seed, GOAL, (now) => {
        const nice = now.items.find((item) => item.isNice);
        if (first < 0 && nice) first = nice.id;
        if (nice && nice.id === first) around = Math.max(around, now.items.length - 1);
      });
      expect(first).toBeGreaterThan(0);
      expect(around).toBe(0);
    }
  });

  it("같은 씨앗·같은 손이면 같은 판이 되풀이된다", () => {
    const flights = () => {
      const seen = new Map<number, string>();
      play(USUAL, 11, GOAL, (now) => {
        for (const item of now.items)
          if (!seen.has(item.id)) seen.set(item.id, `${item.kind}:${item.vx.toFixed(3)}`);
      });
      return [...seen.entries()];
    };
    expect(flights()).toEqual(flights());
  });

  it("30초 안에는 어떤 요령으로도 못 깬다 — 나온 수의 상한에 덤을 다 얹어도 목표에 못 미친다", () => {
    // 덤은 다섯에 둘이 가장 많다(그은 수의 0.4배)
    const most = Math.floor(capAt(30)) * 1.4;
    expect(most).toBeLessThan(GOAL);
    const over: number[] = [];
    let launched = 0;
    const seen = new Set<number>();
    play(MACHINE, 5, 999, (now) => {
      for (const item of now.items) {
        if (item.isNice || seen.has(item.id)) continue;
        seen.add(item.id);
        launched += 1;
      }
      if (now.time < 60 && launched > capAt(now.time) + 1) over.push(now.time);
    });
    expect(over).toHaveLength(0);
  });

  it("기계처럼 완벽한 손도 31초를 넘겨야 깬다", () => {
    for (const player of [MACHINE, MASTER]) expect(times(player)[0]).toBeGreaterThan(31);
  });

  it("실력이 기록에 실린다 — 잘하는 사람은 보통의 0.75배 안에 깬다", () => {
    const good = times(GOOD),
      usual = times(USUAL),
      newbie = times(NEWBIE);
    expect(usual[0]).toBeGreaterThan(42);
    expect(median(usual)).toBeLessThan(62);
    expect(median(good)).toBeLessThanOrEqual(median(usual) * 0.75);
    expect(median(newbie)).toBeGreaterThan(median(usual));
    expect(median(newbie)).toBeLessThan(85);
  });

  it("아주 느린 손도 2분 안에 깬다", () => {
    const slowest = times(SLOWEST);
    expect(slowest[slowest.length - 1]).toBeLessThan(110);
  });

  it("콕콕 누르기만 해서는 긋는 손을 못 따라간다 — 한 획에 여럿을 꿰어야 덤이 붙는다", () => {
    const taps = median(times(TAPPER)),
      good = median(times(GOOD));
    expect(taps).toBeGreaterThan(good + 3);
  });

  it("씨앗이 달라도 같은 손의 기록은 5초 넘게 벌어지지 않는다", () => {
    const good = times(GOOD);
    expect(good[good.length - 1] - good[0]).toBeLessThan(5);
  });

  it("마구 긋기는 보통 사람보다 훨씬 오래 걸리고, 폰 위 비비기도 보통 사람보다 빠르지 않다", () => {
    const usual = median(times(USUAL)),
      wild = times(WILD);
    expect(wild[0]).toBeGreaterThan(45);
    expect(median(wild)).toBeGreaterThan(usual * 1.15);
    const rubbed = (lift: number) => {
      const list: number[] = [];
      for (let seed = 1; seed <= 10; seed += 1) list.push(rub(seed, lift));
      return median(list.sort((x, y) => x - y));
    };
    // 0.4초마다 떼며 비비면 보통 손만큼, 손을 떼지 않으면 첫 반가운 알림에 획이 끊겨 훨씬 오래
    expect(rubbed(0.4)).toBeGreaterThan(usual);
    expect(rubbed(99)).toBeGreaterThan(usual * 1.15);
  });

  it("끌 것 없는 화면이 길게 이어지지 않는다 — 누구 손이든 빈 틈은 2.5초 안", () => {
    for (const player of [GOOD, USUAL, NEWBIE]) {
      let gap = 0,
        longest = 0;
      play(player, 21, GOAL, (now) => {
        // 처음 15초(하나씩 익히고 반가운 것을 혼자 보여 주는 동안)는 빼고 잰다
        const isBusy = now.time < 15 || now.items.some((item) => !item.isNice);
        gap = isBusy ? 0 : gap + DT;
        longest = Math.max(longest, gap);
      });
      expect(longest).toBeLessThan(2.5);
    }
  });

  it("묶음이 정해지면 튀어나오기 전에 폰이 먼저 울린다", () => {
    const round = begin();
    const events: RoundEvent[] = [];
    flyUntil(round, (now) => now.waves > 0, events);
    expect(events.some((event) => event.type === "buzz")).toBe(true);
    expect(round.queue.length).toBeGreaterThan(0);
    expect(round.queue[0].after).toBeGreaterThan(0.3);
  });

  it("한 획에 넷 이상을 꿰는 일이 흔하다", () => {
    const { round } = play(USUAL, 4);
    expect(round.bestCombo).toBeGreaterThanOrEqual(4);
  });

  it("반가운 것은 나는 내내 일 알림과 떨어져 있다 — 0.4m 안에 드는 순간이 100에 3도 안 된다", () => {
    let frames = 0,
      near = 0;
    for (let seed = 1; seed <= 6; seed += 1)
      play(USUAL, seed * 17, GOAL, (now) => {
        frames += 1;
        const live = now.items.filter((item) => item.age >= 0.26 && item.y > 1),
          nice = live.filter((item) => item.isNice),
          work = live.filter((item) => !item.isNice);
        const isNear = nice.some((a) => work.some((b) => Math.hypot(a.x - b.x, a.y - b.y) < 0.4));
        if (isNear) near += 1;
      });
    expect(near / frames).toBeLessThan(0.03);
  });

  it("반가운 것은 폰 높이로 내려오면 도착한다 — 다음 묶음의 길목에 남지 않는다", () => {
    const round = begin(5);
    const events: RoundEvent[] = [];
    flyUntil(round, () => events.some((event) => event.type === "safe"), events);
    const safe = events.find((event) => event.type === "safe");
    expect(safe && "item" in safe ? safe.item.y : 0).toBeGreaterThan(0.9);
  });

  it("꼭대기는 화면 위 단추 줄 밑으로 들어가지 않는다", () => {
    const round = begin(4);
    round.ceiling = 2.4;
    let top = 0;
    while (round.time < 40) {
      stepRound(round, DT);
      for (const item of round.items) top = Math.max(top, item.y);
    }
    expect(top).toBeLessThan(2.4 - 0.25);
    expect(top).toBeGreaterThan(1.7);
  });

  it("튀어나온 알림들은 뭉치지 않는다 — 닿을 수 있게 될 때 서로 떨어져 있다", () => {
    let closest = Infinity;
    play(USUAL, 9, GOAL, (now) => {
      const fresh = now.items.filter((item) => item.age > 0.26 && item.y > 1);
      for (const a of fresh)
        for (const b of fresh)
          if (a.id < b.id) closest = Math.min(closest, Math.hypot(a.x - b.x, a.y - b.y));
    });
    expect(closest).toBeGreaterThan(0.15);
  });

  it("한 묶음의 떨어질 자리는 서로 겹치지 않는다 — 반가운 것만 피해 그을 길이 늘 있다", () => {
    const round = begin(7, null);
    let closest = Infinity,
      crowds = 0;
    while (round.time < 60) {
      stepRound(round, DT);
      for (const item of [...round.items]) if (!item.isNice && item.age > 0.3) poke(round, item);
      const lands = round.queue.map((queued) => queued.land).sort((a, b) => a - b);
      if (lands.length >= 3) crowds += 1;
      for (let i = 1; i < lands.length; i += 1)
        closest = Math.min(closest, lands[i] - lands[i - 1]);
    }
    expect(crowds).toBeGreaterThan(10);
    // 가장 큰 묶음(일곱)에서도 칸의 절반은 떨어져 있다
    expect(closest).toBeGreaterThan(0.14);
  });
});
