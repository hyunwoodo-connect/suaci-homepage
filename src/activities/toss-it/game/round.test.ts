import { describe, expect, it } from "vitest";

import type { Throw } from "./flick";
import type { Round, RoundEvent } from "./round";
import {
  FETCH_SECONDS,
  SCORE_SECONDS,
  SHIFT_SECONDS,
  aimed,
  beginRound,
  binAhead,
  catAct,
  startRound,
  stepRound,
} from "./round";
import { idealThrow } from "./flick";
import { SPOTS } from "./stages";
import { CASUAL, EXPERT, NOVICE, dice, play, solve } from "./testing/player";

const TICK = 1 / 60;
const GOAL = SPOTS.length;

/** 던지고 결과가 날 때까지 돌린다 */
function toss(round: Round, input: Throw): RoundEvent[] {
  const seen = stepRound(round, TICK, input);
  for (let i = 0; i < 900 && round.phase === "fly"; i += 1)
    seen.push(...stepRound(round, TICK, null));
  return seen;
}

function run(round: Round, seconds: number, input: Throw | null = null): RoundEvent[] {
  const seen: RoundEvent[] = [];
  let pending = input;
  for (let t = 0; t < seconds; t += TICK) {
    seen.push(...stepRound(round, TICK, pending));
    pending = null;
  }
  return seen;
}

/** 다음 종이를 쥘 때까지 기다린다 */
function untilAim(round: Round) {
  for (let i = 0; i < 600 && round.phase !== "aim" && round.phase !== "done"; i += 1)
    stepRound(round, TICK, null);
}

const WILD: Throw = { yaw: 0.42, power: 0 };

describe("stepRound", () => {
  it("첫 손짓 전에는 → 아무 일도 없다", () => {
    const round = startRound(GOAL);
    expect(run(round, 3)).toEqual([]);
    expect(round.phase).toBe("ready");
  });

  it("첫 장은 위쪽으로만 밀면 → 어떤 세기든 들어간다(첫 손짓이 첫 골)", () => {
    for (const power of [0, 0.1, 0.3, 0.6, 1])
      for (const yaw of [-0.2, 0, 0.2]) {
        const round = startRound(GOAL);
        toss(round, { yaw, power });
        expect(round.made, `세기 ${power} 각 ${yaw}`).toBe(1);
      }
  });

  it("첫 장이라도 옆으로 밀면 → 도와주지 않는다", () => {
    const round = startRound(GOAL);
    toss(round, WILD);
    expect(round.made).toBe(0);
  });

  it("첫 골 뒤에는 → 민 그대로 날아간다", () => {
    const round = startRound(GOAL);
    toss(round, { yaw: 0, power: 0.5 });
    untilAim(round);
    const input = { yaw: 0, power: 1 };
    expect(aimed(round, input)).toBe(input);
  });

  it("첫 장이라도 손을 더 밀면 → 더 멀리 간다(길이가 거리라는 것은 숨기지 않는다)", () => {
    const round = startRound(GOAL);
    const weak = aimed(round, { yaw: 0, power: 0.15 }),
      mid = aimed(round, { yaw: 0, power: 0.45 }),
      strong = aimed(round, { yaw: 0, power: 0.9 });
    expect(mid.power - weak.power).toBeGreaterThan(0.04);
    expect(strong.power).toBeGreaterThan(mid.power);
  });

  it("같은 자리에서 두 번 흘리면 → 통이 넓어지고, 넣으면 제 너비로 돌아간다", () => {
    const round = startRound(GOAL);
    toss(round, { yaw: 0, power: 0.5 });
    for (let i = 0; i < 2; i += 1) {
      untilAim(round);
      expect(round.target.wide).toBe(1);
      toss(round, WILD);
    }
    untilAim(round);
    expect(round.target.wide).toBeGreaterThan(1.3);
    toss(round, solve(round));
    untilAim(round);
    expect(round.at).toBe(2);
    expect(round.target.wide).toBe(1);
  });

  it("들어가면 → 통이 다음 자리로 가고 연속이 쌓인다", () => {
    const round = startRound(GOAL);
    toss(round, solve(round));
    untilAim(round);
    expect(round.at).toBe(1);
    toss(round, solve(round));
    expect(round.combo).toBe(2);
    expect(round.bestCombo).toBe(2);
  });

  it("빗나가면 → 자리는 그대로, 연속만 끊기고 곧 다음 종이", () => {
    const round = startRound(GOAL);
    toss(round, solve(round));
    untilAim(round);
    const seen = toss(round, WILD);
    expect(seen.some((e) => e.type === "miss")).toBe(true);
    expect(round.at).toBe(1);
    expect(round.made).toBe(1);
    expect(round.combo).toBe(0);
    expect(round.phase).toBe("fetch");
    run(round, FETCH_SECONDS + 0.05);
    expect(round.phase).toBe("aim");
  });

  it("살짝 빗나가면 → '아깝다'로 알린다", () => {
    const round = startRound(GOAL);
    toss(round, solve(round));
    untilAim(round);
    const good = solve(round);
    const seen = toss(round, { yaw: good.yaw + 0.12, power: good.power });
    const miss = seen.find((e) => e.type === "miss");
    expect(miss?.type === "miss" && miss.isNear).toBe(true);
  });

  it("종이를 구기는 동안 한 손짓은 → 쥐자마자 나간다", () => {
    const round = startRound(GOAL);
    toss(round, WILD);
    expect(round.phase).toBe("fetch");
    const seen = run(round, FETCH_SECONDS + 0.05, { yaw: 0, power: 0.3 });
    expect(seen.some((e) => e.type === "throw")).toBe(true);
    expect(round.throws).toBe(2);
  });

  it("날아가는 동안에는 → 다음 종이를 던질 수 없다", () => {
    const round = startRound(GOAL);
    stepRound(round, TICK, WILD);
    run(round, 0.3, WILD);
    expect(round.throws).toBe(1);
  });

  it("통이 옮겨 가기 전에 한 손짓은 → 버린다(옛 자리를 본 것)", () => {
    const round = startRound(GOAL);
    toss(round, solve(round));
    expect(round.phase).toBe("score");
    run(round, SCORE_SECONDS + FETCH_SECONDS + 0.1, WILD);
    expect(round.throws).toBe(1);
    expect(round.phase).toBe("aim");
  });

  it("보고서가 바뀌면 → 변주가 들어올 틈이 있다", () => {
    const round = startRound(GOAL);
    for (let i = 0; i < 2; i += 1) {
      untilAim(round);
      toss(round, solve(round));
    }
    const seen = run(round, SCORE_SECONDS + 0.05);
    const move = seen.find((e) => e.type === "move");
    expect(move?.type === "move" && move.isNewReport).toBe(true);
    expect(round.phase).toBe("shift");
    run(round, SHIFT_SECONDS);
    expect(round.phase).toBe("fetch");
  });

  it("목표를 채우면 → 그 자리에서 한 번만 끝난다", () => {
    const round = startRound(1);
    const seen = toss(round, solve(round));
    expect(seen.filter((e) => e.type === "clear")).toHaveLength(1);
    expect(seen.at(-1)?.type).toBe("clear");
    expect(round.phase).toBe("done");
    expect(run(round, 2, WILD)).toEqual([]);
  });

  it("끝없이 놀 때는 → 목표를 넘어도 이어진다", () => {
    const round = startRound(null, GOAL);
    for (let i = 0; i < 4; i += 1) {
      untilAim(round);
      for (let tries = 0; tries < 30 && round.made === i; tries += 1) {
        toss(round, solve(round));
        untilAim(round);
      }
    }
    expect(round.made).toBe(4);
    expect(round.phase).not.toBe("done");
  });

  it("모든 자리는 → 넣을 수 있다", () => {
    for (let at = 0; at < GOAL + 30; at += 1) {
      const round = startRound(null, at);
      beginRound(round);
      let isMade = false;
      for (let tries = 0; tries < 40 && !isMade; tries += 1) {
        toss(round, solve(round));
        isMade = round.made > 0;
        if (!isMade) untilAim(round);
      }
      expect(isMade, `자리 ${at}`).toBe(true);
    }
  });
});

/** at 번째 자리에서 겨눌 수 있게 된 판 */
function roundAt(at: number): Round {
  const round = startRound(null, at - 1);
  beginRound(round);
  for (let tries = 0; tries < 40 && round.made === 0; tries += 1) {
    untilAim(round);
    toss(round, solve(round));
  }
  untilAim(round);
  return round;
}

describe("바람", () => {
  it("바람을 넣어 겨눈 던지기는 → 바람 부는 자리마다 들어간다(점선대로 던지면 들어간다)", () => {
    SPOTS.forEach((spot, at) => {
      if (spot.wind === 0 || spot.sway > 0 || spot.hasCat || at === 0) return;
      const round = roundAt(at);
      toss(round, idealThrow(round.target, spot.wind));
      expect(round.made, `자리 ${at}`).toBe(2);
    });
  });
});

describe("고양이", () => {
  const first = SPOTS.findIndex((s) => s.hasCat);

  it("박자는 → 통 안, 밖, 예고, 다시 통 안", () => {
    const round = roundAt(first);
    const acts: string[] = [];
    for (let t = 0; t < 9; t += TICK) {
      const { act } = catAct(round);
      if (acts.at(-1) !== act) acts.push(act);
      stepRound(round, TICK, null);
    }
    expect(acts.slice(0, 4)).toEqual(["away", "warn", "in", "away"]);
  });

  it("첫 고양이 자리는 → 겨눌 수 있게 된 순간 통이 비어 있고 예고도 아직이다", () => {
    const round = roundAt(first);
    expect(catAct(round).act).toBe("away");
  });

  it("예고가 보이기 전에 던진 종이는 → 언제 던졌든 막히지 않는다", () => {
    for (const at of [first, first + 1])
      for (let wait = 0; wait < 6; wait += 0.1) {
        const round = roundAt(at);
        run(round, wait);
        if (catAct(round).act !== "away") continue;
        const seen = toss(round, idealThrow(round.target, round.spot.wind));
        expect(
          seen.some((e) => e.type === "bump" && e.what === "cat"),
          `${at} ${wait}`,
        ).toBe(false);
        expect(round.made, `자리 ${at} 기다림 ${wait.toFixed(1)}`).toBe(2);
      }
  });

  it("새 고양이 자리의 첫 틈은 → 겨눌 수 있게 된 뒤 3초 가까이 조용하고, 둘째 바퀴부터는 짧다", () => {
    const round = roundAt(first);
    const quiet: number[] = [];
    let still = 0;
    for (let t = 0; t < 16; t += TICK) {
      const { act } = catAct(round);
      if (act === "away") still += TICK;
      else if (still > 0) {
        quiet.push(still);
        still = 0;
      }
      stepRound(round, TICK, null);
    }
    expect(quiet[0]).toBeGreaterThan(2.7);
    expect(quiet[1]).toBeLessThan(2);
  });

  it("예고가 막 시작됐을 때 던진 것은 → 봐준다, 예고를 한참 본 뒤라면 → 막힌다", () => {
    const tossAt = (seen: number) => {
      const round = roundAt(first);
      for (let i = 0; i < 900 && catAct(round).act !== "warn"; i += 1) stepRound(round, TICK, null);
      run(round, seen);
      toss(round, idealThrow(round.target, round.spot.wind));
      return round.made;
    };
    expect(tossAt(0.3)).toBe(2);
    expect(tossAt(0.6)).toBe(1);
  });

  it("통 안에 앉아 있을 때 던지면 → 막힌다(보고 던진 것)", () => {
    const round = roundAt(first);
    for (let i = 0; i < 900 && catAct(round).act !== "in"; i += 1) stepRound(round, TICK, null);
    const seen = toss(round, idealThrow(round.target, round.spot.wind));
    expect(seen.some((e) => e.type === "bump" && e.what === "cat")).toBe(true);
    expect(round.made).toBe(1);
  });
});

describe("로봇청소기", () => {
  const at = SPOTS.findIndex((s) => s.sway > 0);

  it("길의 양 끝에서 → 2초쯤 머문다(종이가 나는 시간보다 길다)", () => {
    const round = roundAt(at);
    let longest = 0,
      still = 0,
      was = round.target.x;
    for (let t = 0; t < 14; t += TICK) {
      stepRound(round, TICK, null);
      still = Math.abs(round.target.x - was) < 1e-6 ? still + TICK : 0;
      longest = Math.max(longest, still);
      was = round.target.x;
    }
    expect(longest).toBeGreaterThan(1.9);
    expect(longest).toBeLessThan(2.1);
  });

  it("binAhead 는 → 그만큼 뒤에 통이 있을 자리다", () => {
    const round = roundAt(at);
    const told = binAhead(round, 1.3);
    run(round, 1.3);
    expect(round.target.x).toBeCloseTo(told, 1);
  });
});

describe("한 판의 길이", () => {
  it("판정을 다 아는 봇이 쉬지 않고 던져도 → 30초 안에는 못 깬다", () => {
    const round = startRound(GOAL);
    beginRound(round);
    let time = 0;
    while (round.phase !== "done" && time < 200) {
      const input = round.phase === "aim" ? solve(round) : null;
      stepRound(round, TICK, input);
      time += TICK;
    }
    expect(round.phase).toBe("done");
    expect(time).toBeGreaterThan(31);
  });

  it("어떤 던지기도 → 가장 가까운 통까지 1초 넘게 난다(시간들의 합이 30초를 넘는 까닭)", () => {
    // 그 자리에서 골이 되는 가장 빠른 던지기의 나는 시간
    const fastestAt = (at: number) => {
      let fastest = 9;
      for (let power = 0; power <= 1; power += 0.01)
        for (const yaw of [-0.06, -0.03, 0, 0.03, 0.06, 0.09]) {
          const round = startRound(GOAL, at);
          const seen = stepRound(round, TICK, { yaw, power });
          let flown = 0;
          while (round.phase === "fly") {
            seen.push(...stepRound(round, TICK, null));
            flown += TICK;
          }
          if (seen.some((e) => e.type === "goal")) fastest = Math.min(fastest, flown);
        }
      return fastest;
    };
    // 첫 장은 통이 넓어 조금 덜 날아도 들어간다. 나머지 가운데 가장 가까운 것은 맨 끝 장이다
    const first = fastestAt(0),
      rest = fastestAt(SPOTS.length - 1);
    const fixed = (GOAL - 1) * (SCORE_SECONDS + FETCH_SECONDS) + 5 * SHIFT_SECONDS;
    expect(first).toBeGreaterThan(1);
    expect(rest).toBeGreaterThan(1.1);
    expect(fixed + first + (GOAL - 1) * rest).toBeGreaterThan(30);
  });

  it("아무렇게나 마구 던지면 → 30초에 반도 못 넣는다", () => {
    const roll = dice(7);
    const round = startRound(GOAL);
    for (let t = 0; t < 30; t += TICK) {
      const input = { yaw: roll() * 0.8 - 0.4, power: roll() };
      stepRound(round, TICK, input);
    }
    expect(round.made).toBeLessThan(GOAL / 2);
  });

  const timesOf = (skill: typeof CASUAL) => {
    const times: number[] = [];
    for (let seed = 1; seed <= 40; seed += 1) {
      const result = play(startRound(GOAL), skill, dice(seed));
      times.push(result.seconds);
    }
    return times.sort((a, b) => a - b);
  };

  it("보통 사람은 → 가운데 값이 55~70초다", () => {
    const times = timesOf(CASUAL);
    expect(times[20]).toBeGreaterThan(55);
    expect(times[20]).toBeLessThan(70);
  });

  it("처음인 사람도 → 열에 아홉은 110초 안에 깬다", () => {
    const times = timesOf(NOVICE);
    expect(times[35]).toBeLessThan(110);
  });

  it("잘하는 사람은 → 보통 사람의 4분의 3 안쪽으로 빨리 깬다(그래도 30초는 넘는다)", () => {
    const expert = timesOf(EXPERT),
      casual = timesOf(CASUAL);
    expect(expert[0]).toBeGreaterThan(31);
    expect(expert[20] / casual[20]).toBeLessThan(0.75);
  });
});
