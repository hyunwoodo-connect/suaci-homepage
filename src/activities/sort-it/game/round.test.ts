import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import type { Dir } from "./items";
import { DIRS, HOME } from "./items";
import { GOAL, UP_FROM, buildQueue } from "./queue";
import type { Input, Round, RoundEvent } from "./round";
import { BUFFER_SECONDS, act, answerOf, gapOf, needsHint, openDirs, startRound } from "./round";
import { stepRound } from "./round";

const STEP = 1 / 60;

/** 손이 비는 순간마다 decide 가 고른 대로 해서 판을 끝까지 돈다 → 걸린 시간(초)과 일어난 일 */
function play(round: Round, decide: (round: Round) => Input | null, limit = 400) {
  const events: RoundEvent[] = [];
  while (!round.isDone && round.time < limit) {
    if (round.lock === 0) {
      const input = decide(round);
      if (input) events.push(...act(round, input));
    }
    events.push(...stepRound(round, STEP));
  }
  return { seconds: round.time, events };
}

/** 맞게만 해서 sorted 개를 넣고 다음 물건이 손에 올 때까지 */
function reach(round: Round, sorted: number) {
  while (round.sorted < sorted || round.lock > 0) {
    if (round.lock === 0) act(round, right(round));
    stepRound(round, STEP);
  }
}

function right(round: Round): Input {
  const answer = answerOf(round);
  return answer === "tap" ? { type: "tap" } : { type: "swipe", dir: answer };
}

/** 사람 흉내: 물건이 온 뒤 react 초쯤에 손을 쓰고, slip 의 확률로 다른 통에 넣고, 톡 눌러야 하는 것을 forget 의 확률로 그냥 민다 */
function human(seed: number, react: number, slip: number, forget: number, isReadingAhead: boolean) {
  const rand = seeded(seed + 77);
  let readyAt = -1;
  let wait = 0;
  let wasTap = false;
  return (round: Round): Input | null => {
    if (readyAt < 0) {
      readyAt = round.time;
      const spread = 0.6 + rand() * 0.8;
      // 방금 톡 누른 손은 이어서 할 일을 이미 안다
      wait = react * spread * (wasTap ? 0.4 : 1);
    }
    // 다음 것을 미리 읽는 사람은 물건이 오는 동안 이미 정했다
    const seen = isReadingAhead && !wasTap ? gapOf(round.combo) : 0;
    if (round.time - readyAt < wait - seen) return null;
    readyAt = -1;
    wasTap = answerOf(round) === "tap";
    const answer = answerOf(round);
    const dirs = openDirs(round);
    // 손 그림이 떠 있으면 그대로 따라 한다
    if (needsHint(round)) return right(round);
    if (answer === "tap") {
      if (rand() >= forget) return { type: "tap" };
      return { type: "swipe", dir: HOME[round.kind] };
    }
    if (rand() >= slip) return { type: "swipe", dir: answer };
    const others = dirs.filter((dir) => dir !== answer);
    const pick = Math.floor(rand() * others.length);
    return { type: "swipe", dir: others[pick] };
  };
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function p90(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length * 0.9)];
}

describe("queue", () => {
  it("차례는 GOAL 개이고 판마다 같은 물건이 같은 수만큼 나온다", () => {
    const tally = (seed: number) => {
      const kinds = buildQueue(seeded(seed)).map((slot) => slot.kind);
      return kinds.sort().join(",");
    };
    expect(buildQueue(seeded(1))).toHaveLength(GOAL);
    expect(tally(1)).toBe(tally(987654));
  });

  it("통이 없는 쪽으로 갈 물건은 그 통이 열리기 전에 나오지 않는다", () => {
    for (let seed = 0; seed < 50; seed += 1) {
      const round = startRound(seed);
      play(round, (now) => {
        const answer = answerOf(now);
        if (answer !== "tap") expect(openDirs(now)).toContain(answer);
        return right(now);
      });
    }
  });

  it("처음 셋과 처음 나온 물건은 손 그림으로 알려 준다", () => {
    const slots = buildQueue(seeded(3));
    const guided = slots.filter((slot) => slot.isGuided).map((slot) => slot.kind);
    expect(guided).toEqual([
      "pet",
      "can",
      "pet",
      "box",
      "petLabel",
      "pizza",
      "catBox",
      "cup",
      "bigBox",
    ]);
  });
});

describe("round", () => {
  it("맞는 통으로 밀면 넣은 수와 이어 맞힌 수가 오르고 다음 것이 온다", () => {
    const round = startRound(1);
    const events = act(round, { type: "swipe", dir: "left" });
    expect(events.map((event) => event.type)).toEqual(["toss", "serve"]);
    expect(round.sorted).toBe(1);
    expect(round.combo).toBe(1);
    expect(round.lock).toBeGreaterThan(0);
  });

  it("처음 셋은 어느 통으로 밀어도 맞는 통에 들어간다", () => {
    const round = startRound(1);
    const [toss] = act(round, { type: "swipe", dir: "right" });
    expect(toss).toMatchObject({ type: "toss", dir: "left", isHelped: true });
    expect(round.mistakes).toBe(0);
  });

  it("통이 없는 쪽으로 밀거나 누를 것 없는 물건을 누르면 벌 없이 들썩인다", () => {
    const round = startRound(1);
    expect(act(round, { type: "swipe", dir: "up" })).toEqual([{ type: "nudge", dir: "up" }]);
    expect(act(round, { type: "tap" })).toEqual([{ type: "nudge", dir: null }]);
    expect(round.lock).toBe(0);
    expect(round.mistakes).toBe(0);
  });

  it("틀린 통으로 밀면 통이 뱉어 같은 물건이 돌아오고 이어 맞힌 수가 끊긴다", () => {
    const round = startRound(1);
    reach(round, 5);
    const { kind, sorted } = round;
    const wrong: Dir = HOME[kind] === "left" ? "right" : "left";
    const [spit] = act(round, { type: "swipe", dir: wrong });
    expect(spit).toMatchObject({ type: "spit", dir: wrong });
    expect(round.combo).toBe(0);
    expect(round.sorted).toBe(sorted);
    expect(round.kind).toBe(kind);
    expect(round.mistakes).toBe(1);
  });

  it("같은 물건을 한 번 틀리면 손 그림이 뜨고, 네 번 틀린 뒤에는 어디로 밀어도 들어간다", () => {
    const round = startRound(1);
    reach(round, 5);
    const wrong: Dir = HOME[round.kind] === "left" ? "right" : "left";
    const miss = () => {
      const events = act(round, { type: "swipe", dir: wrong });
      play(round, () => null, round.time + 1.2);
      return events[0];
    };
    expect(needsHint(round)).toBe(false);
    miss();
    expect(needsHint(round)).toBe(true);
    miss();
    miss();
    expect(miss()).toMatchObject({ type: "spit" });
    expect(miss()).toMatchObject({ type: "toss", isHelped: true });
  });

  it("라벨 붙은 페트병은 톡 눌러 떼야 들어간다 — 네 번 뱉기면 라벨이 떨어진다", () => {
    const round = startRound(1);
    play(round, (now) => (now.kind === "petLabel" && !now.isGuided ? null : right(now)), 60);
    expect(round.kind).toBe("petLabel");
    const first = act(round, { type: "swipe", dir: "left" });
    expect(first[0]).toMatchObject({ type: "spit", isKnocked: false });
    play(round, () => null, round.time + 1.2);
    const second = act(round, { type: "swipe", dir: "left" });
    expect(second[0]).toMatchObject({ type: "spit", isKnocked: false });
    play(round, () => null, round.time + 1.2);
    const third = act(round, { type: "swipe", dir: "left" });
    expect(third[0]).toMatchObject({ type: "spit", isKnocked: false });
    play(round, () => null, round.time + 1.2);
    const fourth = act(round, { type: "swipe", dir: "left" });
    expect(fourth[0]).toMatchObject({ type: "spit", isKnocked: true });
    expect(round.kind).toBe("pet");
  });

  it("고양이는 쓰다듬으면 나가고 빈 상자가 남는다. 고양이째 밀면 놀라 뛰쳐나간다", () => {
    const toSecondCat = (round: Round) =>
      play(round, (now) => (now.kind === "catBox" && !now.isGuided ? null : right(now)), 120);
    const petted = startRound(2);
    toSecondCat(petted);
    expect(act(petted, { type: "tap" })).toEqual([{ type: "pet", left: 2 }]);
    expect(petted.kind).toBe("catBox");
    play(petted, right, petted.time + 0.7);
    expect(petted.kind).toBe("box");
    const scared = startRound(2);
    toSecondCat(scared);
    const { sorted } = scared;
    expect(act(scared, { type: "swipe", dir: "up" })).toEqual([{ type: "scare", dir: "up" }]);
    expect(scared.kind).toBe("box");
    expect(scared.sorted).toBe(sorted);
    expect(scared.scares).toBe(1);
  });

  it("처음 보는 고양이를 밀면 벌 없이 고개만 젓는다", () => {
    const round = startRound(2);
    play(round, (now) => (now.kind === "catBox" ? null : right(now)), 120);
    expect(act(round, { type: "swipe", dir: "up" })).toEqual([{ type: "refuse" }]);
    expect(round.mistakes).toBe(0);
    expect(round.kind).toBe("catBox");
  });

  it("던지자마자 미리 민 손짓도 다음 물건이 오면 바로 먹힌다", () => {
    const round = startRound(1);
    act(round, { type: "swipe", dir: "left" });
    expect(round.lock).toBeLessThan(BUFFER_SECONDS);
    act(round, { type: "swipe", dir: "right" });
    play(round, () => null, 1);
    expect(round.sorted).toBe(2);
  });

  it.each([
    [0.1, 0],
    [0.4, 1],
  ])(
    "던지고 %s초 뒤 같은 쪽으로 또 밀었는데 다음 답이 아니면 → 틀린 수 %s (튕긴 손은 봐준다)",
    (after, mistakes) => {
      const round = startRound(3, true);
      round.kind = "can";
      round.next = "pet";
      const dir = HOME.can;
      expect(HOME.pet).not.toBe(dir);
      act(round, { type: "swipe", dir });
      for (let t = 0; t < after; t += STEP) stepRound(round, STEP);
      act(round, { type: "swipe", dir });
      while (round.lock > 0 && round.mistakes === 0) stepRound(round, STEP);
      expect(round.mistakes).toBe(mistakes);
    },
  );

  it("새 통이 내려앉는 동안 물건은 손에 와 있고, 그때 민 것은 통이 앉자마자 나간다", () => {
    const round = startRound(1);
    reach(round, UP_FROM - 1);
    act(round, right(round));
    play(round, () => null, round.time + round.lock + 0.1);
    expect(round.lock).toBe(0);
    expect(round.binLock).toBeGreaterThan(1);
    expect(act(round, { type: "swipe", dir: "up" })).toEqual([]);
    expect(round.sorted).toBe(UP_FROM);
    play(round, () => null, round.time + round.binLock + 0.1);
    expect(round.sorted).toBe(UP_FROM + 1);
  });

  it("무거운 마지막 상자가 한참 오는 동안의 이른 손짓은 버린다 — 오래된 손짓이 판을 끝내지 않게", () => {
    const round = startRound(1);
    reach(round, GOAL - 2);
    // 마지막 앞의 것을 넣은 바로 그 순간까지(손봐야 하는 물건이면 손본 뒤에)
    while (round.sorted < GOAL - 1) {
      if (round.lock === 0) act(round, right(round));
      if (round.sorted < GOAL - 1) stepRound(round, STEP);
    }
    expect(round.lock).toBeGreaterThan(BUFFER_SECONDS);
    act(round, { type: "swipe", dir: "up" });
    play(round, () => null, round.time + 3);
    expect(round.sorted).toBe(GOAL - 1);
    expect(round.isDone).toBe(false);
  });

  it("GOAL 개를 넣은 순간 한 번만 깬다 — 그 뒤의 손짓은 아무 일도 일으키지 않는다", () => {
    const round = startRound(5);
    const { events } = play(round, right);
    expect(events.filter((event) => event.type === "clear")).toHaveLength(1);
    expect(round.sorted).toBe(GOAL);
    expect(act(round, { type: "swipe", dir: "up" })).toEqual([]);
    expect(stepRound(round, 1)).toEqual([]);
  });

  it("완벽한 손 300판에 실수가 없고, 가장 빨라도 31초를 넘긴다", () => {
    let fastest = Infinity;
    for (let seed = 0; seed < 300; seed += 1) {
      const round = startRound(seed);
      const { seconds } = play(round, right);
      expect(round.mistakes).toBe(0);
      fastest = Math.min(fastest, seconds);
    }
    expect(fastest).toBeGreaterThan(31);
    expect(fastest).toBeLessThan(33);
  });

  it("마구 밀거나 누르기만 해서는 31초 안에 못 깬다", () => {
    const moves: Input[] = [
      { type: "swipe", dir: "left" },
      { type: "swipe", dir: "right" },
      { type: "swipe", dir: "up" },
      { type: "swipe", dir: "down" },
      { type: "tap" },
    ];
    for (let seed = 0; seed < 40; seed += 1) {
      const rand = seeded(seed);
      const round = startRound(seed);
      let turn = 0;
      const mash = (): Input => {
        turn += 1;
        return seed % 2 ? moves[turn % moves.length] : moves[Math.floor(rand() * moves.length)];
      };
      // 손이 빌 때도, 물건이 오는 동안에도 쉬지 않고
      while (!round.isDone && round.time < 31) {
        act(round, mash());
        stepRound(round, STEP);
      }
      expect(round.isDone).toBe(false);
    }
  });

  it("가만히 있거나 한 번 밀고 손을 떼면 깨지지 않는다", () => {
    const round = startRound(1);
    act(round, { type: "swipe", dir: "left" });
    play(round, () => null, 300);
    expect(round.isDone).toBe(false);
    expect(round.sorted).toBe(1);
  });

  it("끝없는 판은 통 넷으로 시작해 GOAL 을 넘겨도 끝나지 않는다", () => {
    const round = startRound(9, true);
    expect(openDirs(round)).toHaveLength(4);
    play(round, (now) => (now.sorted < GOAL + 5 ? right(now) : null), 200);
    expect(round.sorted).toBe(GOAL + 5);
    expect(round.isDone).toBe(false);
  });
});

describe("실력이 기록에 실린다", () => {
  const runs = (react: number, slip: number, forget: number, ahead: boolean) => {
    const times: number[] = [];
    for (let seed = 0; seed < 60; seed += 1) {
      const round = startRound(seed);
      times.push(play(round, human(seed, react, slip, forget, ahead)).seconds);
    }
    return times;
  };
  const good = runs(0.62, 0.03, 0.03, true),
    fair = runs(0.7, 0.1, 0.2, false),
    poor = runs(1.05, 0.22, 0.45, false);

  // 마구 밀기: 초당 다섯 번 아무 쪽이나 밀고 다섯에 한 번은 누른다
  const mashed: number[] = [];
  for (let seed = 0; seed < 30; seed += 1) {
    const rand = seeded(seed + 500);
    const round = startRound(seed);
    let nextAt = 0;
    const { seconds } = play(
      round,
      (now) => {
        if (now.time < nextAt) return null;
        nextAt = now.time + 0.2;
        if (rand() < 0.2) return { type: "tap" };
        return { type: "swipe", dir: DIRS[Math.floor(rand() * DIRS.length)] };
      },
      400,
    );
    mashed.push(seconds);
  }

  it("마구 미는 손은 보고 미는 보통 손보다 뚜렷이 느리다", () => {
    expect(median(mashed)).toBeGreaterThan(median(fair) * 1.25);
  });

  it("잘하는 사람은 보통 사람의 0.75배 안에 깬다", () => {
    expect(median(good)).toBeLessThan(median(fair) * 0.75);
    expect(median(good)).toBeLessThan(46);
  });

  it("보통 사람은 45초보다 길고 90초 안이다", () => {
    expect(median(fair)).toBeGreaterThan(45);
    expect(p90(fair)).toBeLessThan(90);
  });

  it("많이 서툰 사람도 열에 아홉은 110초 안에 깬다", () => {
    expect(p90(poor)).toBeLessThan(110);
  });
});
