import { describe, expect, it } from "vitest";

import { isNice } from "./kinds";
import type { Item, Round } from "./round";
import { beginStroke, slashRound, startRound, stepRound } from "./round";
import { seeded } from "./seeded";
import { USUAL, median, times } from "./testing/players";

// 꼼수 막기: 알림을 보지 않고 화면을 비비기만 하는 손은 보고 긋는 보통 사람보다 느려야 한다

const DT = 1 / 60;
const GOAL = 120;

function begin(seed = 1, goal: number | null = GOAL): Round {
  return startRound(goal, seeded(seed));
}

function poke(round: Round, item: Item) {
  return slashRound(round, item.x - 0.01, item.y, item.x + 0.01, item.y);
}

/** 알림을 보지 않고 그 높이(m)에서 손가락을 좌우로 비비기만 한다(lift 초마다 뗐다 댄다). 걸린 시간을 돌려준다 */
function rub(seed: number, lift: number, height = 1.4): number {
  const round = begin(seed);
  beginStroke(round);
  slashRound(round, -0.3, 1.9, 0.3, 2.0);
  let phase = 0,
    held = 0,
    lastX = 0;
  while (!round.isCleared && round.time < 240) {
    stepRound(round, DT);
    phase += DT * 3 * Math.PI * 2;
    held += DT;
    if (held > lift) {
      beginStroke(round);
      held = 0;
    }
    const x = Math.sin(phase) * 0.28;
    slashRound(round, lastX, height, x, height);
    lastX = x;
  }
  return round.time;
}

describe("비비기", () => {
  it("보지 않고 비비기는 어느 높이에서도 보통 사람보다 오래 걸린다 — 가운데로 나오는 반가운 것에 걸린다", () => {
    const usual = median(times(USUAL));
    for (const height of [1.3, 1.5, 1.7, 1.9]) {
      const list: number[] = [];
      for (let seed = 1; seed <= 20; seed += 1) list.push(rub(seed * 31, 0.6, height));
      list.sort((x, y) => x - y);
      expect(median(list)).toBeGreaterThan(usual * 1.15);
      // 운 좋은 판을 빼면(넷에 셋은) 보통 사람보다 느리다
      expect(list[5]).toBeGreaterThan(usual);
    }
    // 손을 떼지 않으면 첫 반가운 알림에 획이 끊겨 못 깬다
    expect(rub(3, 99, 1.7)).toBeGreaterThan(usual * 2);
  });

  it("반가운 것은 자주 한가운데로 나온다 — 하나면 세 번에 두 번, 둘이면 하나는 늘", () => {
    const round = begin(8, null);
    let middle = 0,
      edge = 0;
    while (round.time < 90) {
      const events = stepRound(round, DT);
      for (const item of [...round.items]) if (!item.isNice && item.age > 0.5) poke(round, item);
      if (!events.some((event) => event.type === "buzz")) continue;
      const lands = round.queue
        .filter((queued) => isNice(queued.kind))
        .map((queued) => queued.land);
      if (round.queue.length < 3) continue;
      for (const land of lands) {
        if (Math.abs(land) < 0.05) middle += 1;
        else edge += 1;
      }
    }
    expect(middle).toBeGreaterThan(8);
    expect(middle).toBeGreaterThanOrEqual(edge);
    expect(edge).toBeGreaterThan(0);
  });
});
