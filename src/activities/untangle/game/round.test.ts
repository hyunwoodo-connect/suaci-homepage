import { describe, expect, it } from "vitest";

import { UNTANGLE_GOAL } from "../goal";
import { countCrossings } from "./geometry";
import { KNOTS } from "./knots";
import type { Round, RoundEvent } from "./round";
import { dragTo, grabAt, release, resetClock, shooCat, spin, startRound, stepRound } from "./round";
import {
  CAT_SWAT_AT,
  CAT_TELL_AT,
  DEAL_GRAB,
  DEAL_SECONDS,
  HINT_FIRST,
  HINT_LOST,
  LOST_FROM,
  SNAP_SECONDS,
  SPOT_FIRST,
  SPOT_LOST,
  STRAY_MIN,
  WIND_INTRO,
  WIND_RATE,
  WIND_TURNS,
} from "./rules";
import { fewestToRestore } from "./shuffle";

const DT = 1 / 30;

// 일어난 일을 모으며 seconds 초를 흘린다
function pass(round: Round, seconds: number, seen: RoundEvent[] = []): RoundEvent[] {
  for (let t = 0; t < seconds; t += DT) {
    stepRound(round, DT);
    seen.push(...round.events);
    round.events.length = 0;
  }
  return seen;
}

// 구슬 하나를 집어 (x, y) 에 놓고, 내려앉을 때까지 기다린다
function move(round: Round, bead: number, x: number, y: number, seen: RoundEvent[] = []) {
  grabAt(round, round.beads[bead].x, round.beads[bead].y);
  dragTo(round, x, y);
  release(round);
  return pass(round, 0.4, seen);
}

// 지금 줄을 가장 적게 옮겨 푼다
function solve(round: Round, seen: RoundEvent[] = []) {
  if (round.phase === "deal") pass(round, DEAL_SECONDS + 0.1, seen);
  for (const bead of fewestToRestore(round.knot, round.homes, round.beads)) {
    const home = round.homes[bead];
    move(round, bead, home.x, home.y, seen);
  }
  return seen;
}

// 다음 줄이 놓일 때까지 기다린다
function untilNext(round: Round, seen: RoundEvent[] = []) {
  for (let guard = 0; guard < 400 && round.phase === "snap"; guard += 1) pass(round, DT, seen);
  return seen;
}

const types = (seen: readonly RoundEvent[]) => seen.map((event) => event.type);

describe("꼬인 하루의 한 판", () => {
  it("목표의 수는 풀 줄의 수에 마지막 이어폰 하나를 더한 것이다", () => {
    expect(UNTANGLE_GOAL.count).toBe(KNOTS.length + 1);
  });

  it("줄이 쏟아지는 중에도 구슬이 나오면 바로 집힌다 — 다시 시작하고 1초 안에 줄을 집는다", () => {
    const round = startRound(7);
    expect(grabAt(round, round.beads[0].x, round.beads[0].y)).toBe(-1);
    pass(round, DEAL_GRAB + DT);
    expect(round.phase).toBe("deal");
    expect(grabAt(round, round.beads[0].x, round.beads[0].y)).toBe(0);
    expect(round.phase).toBe("play");
    expect(DEAL_GRAB).toBeLessThan(0.5);

    const idle = startRound(7);
    pass(idle, DEAL_SECONDS + 0.1);
    expect(idle.phase).toBe("play");
  });

  it("줄이 풀리고 다음 줄을 집을 수 있기까지 1초가 안 걸린다", () => {
    const round = startRound(11);
    solve(round);
    expect(round.phase).toBe("snap");
    let waited = 0;
    while (grabAt(round, round.beads[0].x, round.beads[0].y) < 0 && waited < 5) {
      pass(round, DT);
      waited += DT;
    }
    expect(round.stageAt).toBe(1);
    expect(waited).toBeLessThan(1);
    expect(SNAP_SECONDS + DEAL_GRAB).toBeLessThan(1);
  });

  it("겹친 데를 다 없애고 손을 떼면 줄이 풀리고 다음 줄이 나온다", () => {
    const round = startRound(11),
      seen = solve(round);
    expect(types(seen)).toContain("solved");
    expect(round.phase).toBe("snap");
    untilNext(round);
    expect(round.stageAt).toBe(1);
    expect(round.knot).toBe(KNOTS[1]);
  });

  it("들고 있는 동안에는 풀리지 않는다 — 놓아야 풀린다", () => {
    const round = startRound(11);
    pass(round, DEAL_SECONDS + 0.1);
    const [bead] = fewestToRestore(round.knot, round.homes, round.beads),
      home = round.homes[bead];
    grabAt(round, round.beads[bead].x, round.beads[bead].y);
    dragTo(round, home.x, home.y);
    pass(round, 2);
    expect(round.crossings).toBe(0);
    expect(round.phase).toBe("play");
    release(round);
    pass(round, 0.5);
    expect(round.phase).toBe("snap");
  });

  it("못 박힌 구슬은 집히지 않고 꿈쩍도 않는다", () => {
    const round = startRound(3);
    for (let i = 0; i < 3; i += 1) {
      solve(round);
      untilNext(round);
    }
    pass(round, DEAL_SECONDS + 0.1);
    const [pin] = round.knot.pins,
      before = { ...round.beads[pin] },
      seen: RoundEvent[] = [];
    expect(grabAt(round, before.x, before.y)).toBe(-1);
    seen.push(...round.events);
    expect(types(seen)).toContain("stuck");
    dragTo(round, 0, 0);
    release(round);
    pass(round, 0.5);
    expect(round.beads[pin].x).toBe(before.x);
    expect(round.beads[pin].y).toBe(before.y);
  });

  it("가만히 있으면 먼저 옮기면 좋은 구슬만 반짝이고, 더 있어야 놓을 자리가 보인다", () => {
    const round = startRound(5);
    pass(round, DEAL_SECONDS + 0.1);
    pass(round, HINT_FIRST - 0.5);
    expect(round.hint).toBeNull();
    const seen = pass(round, 1);
    expect(types(seen)).toContain("hint");
    expect(types(seen)).not.toContain("spot");
    const { hint } = round;
    expect(hint).not.toBeNull();
    if (!hint) return;
    expect(hint.isPlaced).toBe(false);
    // 알려 준 한 수로 첫 줄이 풀린다
    const after = round.beads.map(({ x, y }) => ({ x, y }));
    after[hint.bead] = { x: hint.x, y: hint.y };
    expect(countCrossings(after, round.knot.cords)).toBe(0);
    const later = pass(round, SPOT_FIRST);
    expect(types(later)).toContain("spot");
    expect(hint.isPlaced).toBe(true);
  });

  it("자리가 보이기 전에는 그 근처에 놓아도 붙여 주지 않는다", () => {
    const round = startRound(5);
    pass(round, DEAL_SECONDS + 0.1);
    pass(round, HINT_FIRST + 0.5);
    const { hint } = round;
    if (!hint) throw new Error("반짝임이 없다");
    const near = hint.x + 0.06;
    move(round, hint.bead, near, hint.y);
    expect(round.beads[hint.bead].x).toBeCloseTo(near, 5);
  });

  it("한참 헤매는 손에게는 반짝임이 빨리, 자리까지 온다 — 제자리에서 흔들기만 한 손에게는 아니다", () => {
    const wander = (far: number) => {
      const round = startRound(5);
      pass(round, DEAL_SECONDS + 0.1);
      // 줄을 풀지 않는 헛손질: 풀 구슬을 옆으로 옮겼다 되돌린다
      const [bead] = fewestToRestore(round.knot, round.homes, round.beads),
        { x, y } = round.beads[bead],
        inward = x > 0 ? -far : far;
      for (let i = 0; i <= round.par + 2; i += 1) {
        const side = i % 2 === 0 ? inward : 0;
        move(round, bead, x + side, y);
      }
      round.stageTime = LOST_FROM;
      expect(round.phase).toBe("play");
      return types(pass(round, HINT_LOST + SPOT_LOST + 0.2));
    };
    expect(wander(STRAY_MIN + 0.02)).toContain("spot");
    expect(wander(STRAY_MIN - 0.04)).not.toContain("spot");
  });

  it("마지막 줄에서 꾸물대면 고양이가 예고하고 친다. 그 전에 풀면 그냥 간다", () => {
    const slow = startRound(9);
    for (let i = 0; i < KNOTS.length - 1; i += 1) {
      solve(slow);
      untilNext(slow);
    }
    pass(slow, DEAL_SECONDS + 0.1);
    const seen = pass(slow, CAT_SWAT_AT + 0.5),
      order = types(seen);
    expect(order).toContain("tell");
    expect(order.indexOf("swat")).toBeGreaterThan(order.indexOf("tell"));
    expect(slow.swats).toBeGreaterThan(0);

    // 내민 발을 쫓으면 치지 않는다. 발을 내밀기 전에는 쫓을 것이 없다
    const guard = startRound(9);
    for (let i = 0; i < KNOTS.length - 1; i += 1) {
      solve(guard);
      untilNext(guard);
    }
    pass(guard, DEAL_SECONDS + 0.1);
    expect(shooCat(guard)).toBe(false);
    pass(guard, CAT_TELL_AT + 0.2);
    expect(shooCat(guard)).toBe(true);
    const after = pass(guard, CAT_SWAT_AT);
    expect(types(after)).not.toContain("swat");
    expect(guard.swats).toBe(0);

    const quick = startRound(9);
    for (let i = 0; i < KNOTS.length - 1; i += 1) {
      solve(quick);
      untilNext(quick);
    }
    const rest = solve(quick);
    expect(types(rest)).not.toContain("swat");
    expect(quick.swats).toBe(0);
  });

  it("일곱 줄을 풀고 이어폰을 다 감으면 딱 한 번 깬다", () => {
    const round = startRound(21),
      seen: RoundEvent[] = [];
    for (let i = 0; i < KNOTS.length; i += 1) {
      solve(round, seen);
      untilNext(round, seen);
    }
    expect(round.phase).toBe("wind");
    for (let t = 0; t < 30 && round.phase === "wind"; t += DT) {
      spin(round, 1);
      pass(round, DT, seen);
    }
    pass(round, 5, seen);
    const clears = seen.filter((event) => event.type === "clear");
    expect(clears).toHaveLength(1);
    expect(round.phase).toBe("done");
  });

  it("아무리 빨리 돌려도 이어폰은 정해진 빠르기로만 감긴다", () => {
    const round = startRound(21);
    for (let i = 0; i < KNOTS.length; i += 1) {
      solve(round);
      untilNext(round);
    }
    const from = round.time;
    for (let t = 0; t < 30 && round.phase === "wind"; t += DT) {
      spin(round, 50);
      pass(round, DT);
    }
    const floor = WIND_TURNS / WIND_RATE;
    expect(round.time - from).toBeGreaterThanOrEqual(floor);
  });

  it("빨리 돌리면 빨리 감긴다", () => {
    const timeAt = (whirl: number) => {
      const round = startRound(21);
      for (let i = 0; i < KNOTS.length; i += 1) {
        solve(round);
        untilNext(round);
      }
      pass(round, WIND_INTRO);
      const from = round.time;
      for (let t = 0; t < 30 && round.phase === "wind"; t += DT) {
        spin(round, whirl * DT);
        pass(round, DT);
      }
      return round.time - from;
    };
    const slow = timeAt(1.2),
      quick = timeAt(3.6);
    expect(quick).toBeLessThan(slow * 0.4);
    expect(quick).toBeLessThan(2.5);
  });

  it("손대지 않으면, 한 번만 건드리고 말면 영영 깨지 못한다", () => {
    const idle = startRound(2),
      idleSeen = pass(idle, 300);
    expect(types(idleSeen)).not.toContain("clear");
    expect(idle.stageAt).toBe(0);

    const once = startRound(2);
    pass(once, DEAL_SECONDS + 0.1);
    resetClock(once);
    grabAt(once, once.beads[0].x, once.beads[0].y);
    release(once);
    const onceSeen = pass(once, 300);
    expect(types(onceSeen)).not.toContain("clear");
    expect(once.stageAt).toBe(0);
  });

  it("계속 놀 때는 줄이 끝없이 나오고, 감는 판도 깨는 일도 없다", () => {
    const round = startRound(4, true),
      seen: RoundEvent[] = [];
    for (let i = 0; i < 12; i += 1) {
      solve(round, seen);
      untilNext(round, seen);
      expect(round.phase).toBe("deal");
    }
    expect(round.stageAt).toBe(12);
    expect(types(seen)).not.toContain("clear");
    expect(types(seen)).not.toContain("wind");
  });
});
