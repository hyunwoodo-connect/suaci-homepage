import { describe, expect, it } from "vitest";

import { newBall } from "./ball";
import { makeLayout } from "./layout";
import { gap, stepFrom } from "./room";
import {
  BONK_MS,
  FIRST_BONK_MS,
  GENTLE_AT,
  GOAL,
  GRACE_MS,
  HOLD_CELLS,
  PREVIEW_AT,
  SOCK_MS,
  SPEEDS,
  WAVE_SIZE,
} from "./rules";
import type { RunEvent } from "./run";
import { advance, comingDust, newRun, speedOf, turn } from "./run";
import { play, skilled } from "./testing/player";

const CELL_MS = 1000 / SPEEDS[0];
const fresh = (seed = 1, isEndless = false) => newRun(makeLayout(seed), isEndless);
const types = (events: RunEvent[]) => events.map((event) => event.type);
// 벽을 이미 한 번 만나 본 판 — 첫 벽의 봐주기가 끝난 뒤를 본다
function seasoned() {
  const run = fresh();
  run.hasMetWall = true;
  return run;
}

describe("판정", () => {
  it("밀기 전에는 서 있다 — 시간이 흘러도 아무 일도 없다", () => {
    const run = fresh();
    expect(advance(run, 60_000)).toEqual([]);
    expect(run.at).toBe(run.layout.room.start);
    expect(run.eaten).toBe(0);
  });

  it("첫 손짓은 어느 쪽이든 성공한다: 한 칸 가면 바로 먼지를 먹는다", () => {
    for (const dir of ["up", "down", "left", "right"] as const) {
      const run = fresh();
      expect(types(turn(run, dir))).toEqual(["go"]);
      const events = advance(run, CELL_MS + 1);
      expect(types(events)).toEqual(["eat"]);
      expect(run.eaten).toBe(1);
    }
  });

  it("민 쪽은 다음 칸 한가운데에서 꺾인다", () => {
    const run = fresh();
    turn(run, "up");
    advance(run, CELL_MS * 0.5);
    expect(turn(run, "right")).toEqual([]);
    expect(run.dir).toBe("up");
    expect(run.queued).toBe("right");
    advance(run, CELL_MS * 0.6);
    expect(run.dir).toBe("right");
    expect(run.at).toBe(stepFrom(run.layout.room.start, "up"));
  });

  it("한가운데를 살짝 지나쳐 밀면 그 칸에서 꺾은 것으로 쳐 준다", () => {
    const run = fresh();
    turn(run, "up");
    advance(run, CELL_MS * 1.2);
    const corner = run.at;
    expect(types(turn(run, "left"))).toEqual(["go"]);
    expect(run.dir).toBe("left");
    advance(run, CELL_MS);
    expect(run.at).toBe(stepFrom(corner, "left"));
  });

  it("뒤로 밀면 다음 칸의 먼지까지 먹고 돌아 나온다(벽 앞 먼지를 박지 않고 먹을 수 있다)", () => {
    const run = fresh();
    turn(run, "left");
    advance(run, CELL_MS * 1.5);
    turn(run, "right");
    expect(run.dir).toBe("left");
    advance(run, CELL_MS * 0.6);
    expect(run.eaten).toBe(2);
    expect(run.dir).toBe("right");
    expect(run.bonks).toBe(0);
  });

  it("첫 묶음에서 처음 만난 벽은 박지 않는다 — 멈칫도 박은 횟수도 없이 서서 기다리고, 밀면 바로 간다", () => {
    const run = fresh();
    turn(run, "up");
    const events = advance(run, 10_000);
    expect(types(events)).toContain("wall");
    expect(types(events)).not.toContain("bonk");
    expect(run.bonks).toBe(0);
    expect(run.stunMs).toBe(0);
    expect(run.dir).toBeNull();
    expect(types(turn(run, "down"))).toEqual(["go"]);
  });

  it("봐주는 벽은 한 번뿐이다 — 두 번째 벽부터는 박는다", () => {
    const run = fresh();
    turn(run, "up");
    advance(run, 10_000);
    expect(types(turn(run, "up"))).toEqual(["bonk"]);
    expect(run.bonks).toBe(1);
  });

  it("벽에 박으면 멈칫하고, 풀려도 다시 밀 때까지 서 있다", () => {
    const run = seasoned();
    turn(run, "up");
    const events = advance(run, 10_000);
    expect(types(events).filter((type) => type === "bonk")).toHaveLength(1);
    expect(run.bonks).toBe(1);
    expect(run.dir).toBeNull();
    expect(run.stunMs).toBe(0);
    const before = run.at;
    advance(run, 10_000);
    expect(run.at).toBe(before);
  });

  it("벽 앞에 닿고 한 박자 안에 다른 쪽으로 밀면 박지 않는다", () => {
    const run = fresh();
    turn(run, "up");
    advance(run, 7 * CELL_MS + GRACE_MS - 20);
    expect(run.bonks).toBe(0);
    expect(types(turn(run, "right"))).toEqual(["go"]);
    advance(run, CELL_MS);
    expect(run.bonks).toBe(0);
    expect(run.dir).toBe("right");
  });

  it("벽 앞에서 한 박자를 넘기면 박는다 — 그 한 박자에 벽 쪽으로 또 밀어도 박는다", () => {
    const late = seasoned();
    turn(late, "up");
    const events = advance(late, 7 * CELL_MS + GRACE_MS + 1);
    expect(types(events)).toContain("bonk");
    const pushy = seasoned();
    turn(pushy, "up");
    advance(pushy, 7 * CELL_MS + 50);
    expect(types(turn(pushy, "up"))).toEqual(["bonk"]);
  });

  it("민 쪽이 가구로 막혀 있으면 세 칸까지는 가면서 기다렸다가, 열리는 칸에서 꺾는다", () => {
    const run = fresh();
    const { room } = run.layout;
    // 왼쪽으로 가는 길 위쪽을 두 칸 막는다: 한가운데에서 왼쪽으로 한 칸·두 칸 간 자리의 바로 위
    const first = stepFrom(run.at, "left") ?? 0,
      second = stepFrom(first, "left") ?? 0;
    const wall = [stepFrom(first, "up"), stepFrom(second, "up")];
    const blocked = [...room.blocked];
    for (const cell of wall) if (cell !== null) blocked[cell] = true;
    run.layout.room.blocked = blocked;
    turn(run, "left");
    advance(run, CELL_MS * 0.5);
    turn(run, "up");
    expect(HOLD_CELLS).toBe(3);
    advance(run, CELL_MS * 1.6);
    expect(run.dir).toBe("left");
    expect(run.bonks).toBe(0);
    advance(run, CELL_MS);
    expect(run.dir).toBe("up");
  });

  it("먼지 줄의 들머리를 막 지나쳐 밀면, 지나친 만큼 뒷걸음쳐 그 칸에서 꺾는다", () => {
    const run = fresh();
    // 한가운데에서 오른쪽으로 한 칸 간 자리의 위에만 먼지가 있다
    const corner = stepFrom(run.at, "right") ?? 0,
      crumb = stepFrom(corner, "up") ?? 0;
    run.dust = new Set([crumb, 0]);
    turn(run, "right");
    advance(run, CELL_MS * 1.6);
    expect(run.at).toBe(corner);
    expect(types(turn(run, "up"))).toEqual(["back"]);
    advance(run, CELL_MS * 0.7);
    expect(run.at).toBe(corner);
    expect(run.dir).toBe("up");
    advance(run, CELL_MS);
    expect(run.eaten).toBe(1);
  });

  it("뒷걸음쳐 돌아간 칸을 또 지나쳐 밀면 이번에는 다음 칸에서 꺾는다 — 같은 칸으로 두 번 끌려가지 않는다", () => {
    const run = fresh();
    const corner = stepFrom(run.at, "right") ?? 0,
      crumb = stepFrom(corner, "up") ?? 0,
      ahead = stepFrom(corner, "right") ?? 0;
    run.dust = new Set([crumb, 0]);
    turn(run, "right");
    advance(run, CELL_MS * 1.6);
    turn(run, "up");
    turn(run, "right");
    advance(run, CELL_MS * 1.2);
    expect(run.at).toBe(corner);
    expect(run.dir).toBe("right");
    expect(types(turn(run, "up"))).toEqual([]);
    advance(run, CELL_MS * 0.5);
    expect(run.at).toBe(ahead);
    expect(run.dir).toBe("up");
  });

  it("가던 앞에 먹을 것이 있으면 뒷걸음치지 않는다 — 민 쪽은 다음 칸에서 꺾인다", () => {
    const run = fresh();
    const corner = stepFrom(run.at, "right") ?? 0,
      crumb = stepFrom(corner, "up") ?? 0,
      ahead = stepFrom(corner, "right") ?? 0;
    run.dust = new Set([crumb, ahead, 0]);
    turn(run, "right");
    advance(run, CELL_MS * 1.6);
    expect(types(turn(run, "up"))).toEqual([]);
    advance(run, CELL_MS * 0.5);
    expect(run.at).toBe(ahead);
    expect(run.dir).toBe("up");
  });

  it("멈칫하는 동안 민 것은 풀리자마자 한다. 그쪽도 막혀 있으면 또 박는다", () => {
    const run = seasoned();
    turn(run, "up");
    advance(run, 7 * CELL_MS + GRACE_MS + 10);
    expect(run.stunMs).toBeGreaterThan(0);
    turn(run, "up");
    advance(run, FIRST_BONK_MS);
    expect(run.bonks).toBe(2);
    turn(run, "down");
    advance(run, FIRST_BONK_MS + 5);
    expect(run.dir).toBe("down");
  });

  it("첫 묶음에서는 살짝만 멈칫한다 — 배우는 동안은 값이 싸고, 그 뒤로는 제값이다", () => {
    const run = seasoned();
    turn(run, "up");
    advance(run, 7 * CELL_MS + GRACE_MS + 1);
    expect(run.stunMs).toBeGreaterThan(0);
    expect(run.stunMs).toBeLessThanOrEqual(FIRST_BONK_MS);
    advance(run, 1000);
    run.wave = 1;
    turn(run, "up");
    expect(run.stunMs).toBe(BONK_MS);
  });

  it("서 있을 때 막힌 쪽으로 밀면 박는다", () => {
    const run = seasoned();
    turn(run, "up");
    advance(run, 20_000);
    expect(types(turn(run, "up"))).toEqual(["bonk"]);
    expect(run.bonks).toBe(2);
  });

  it("한 묶음을 다 먹으면 다음 묶음이 떨어지고 빨라진다", () => {
    const run = fresh();
    const hand = skilled();
    while (run.wave === 0) {
      const dir = hand(run, 0);
      if (dir) turn(run, dir);
      advance(run, 16);
    }
    expect(run.eaten).toBe(WAVE_SIZE);
    expect(run.dust.size).toBe(WAVE_SIZE);
    expect(speedOf(run)).toBeGreaterThan(SPEEDS[0]);
  });

  it("먼지가 몇 개 안 남으면 다음 묶음의 자리를 미리 알려 준다", () => {
    const run = fresh();
    expect(comingDust(run)).toEqual([]);
    const hand = skilled();
    while (run.dust.size > PREVIEW_AT) {
      const dir = hand(run, 0);
      if (dir) turn(run, dir);
      advance(run, 16);
    }
    expect(comingDust(run)).toEqual(run.layout.waves[1]);
  });

  it("한 묶음에서 박은 손에게는 다음 묶음이 가까이, 한 줄로 이어져 깔린다 — 미리 알려 주는 자리도 그 자리다", () => {
    const run = fresh();
    run.fumbles = 1;
    play(run, skilled(), 60_000 * 5, () => run.dust.size <= GENTLE_AT && run.wave === 0);
    const coming = [...comingDust(run)],
      left = [...run.dust];
    expect(coming).not.toEqual(run.layout.waves[1]);
    expect(left.some((cell) => gap(cell, coming[0]) === 1)).toBe(true);
    for (let k = 1; k < coming.length; k += 1) expect(gap(coming[k - 1], coming[k])).toBe(1);
    play(run, skilled(), 60_000 * 5, () => run.wave === 1);
    expect([...run.dust].sort()).toEqual(coming.sort());
    expect(run.fumbles).toBe(0);
  });

  it("안 박은 손과, 보지 않고 미는 듯 너무 많이 박은 손에게는 배치대로 깔린다", () => {
    for (const fumbles of [0, 7]) {
      const run = fresh();
      run.fumbles = fumbles;
      play(run, skilled(), 60_000 * 5, () => run.wave === 1);
      expect([...run.dust].sort()).toEqual([...run.layout.waves[1]].sort());
    }
  });

  it("양말을 밟으면 켁 — 벽보다 오래 멈추고 양말은 사라진다", () => {
    const run = fresh();
    const ahead = stepFrom(run.at, "right");
    if (ahead === null) throw new Error("방이 좁다");
    run.dust.delete(ahead);
    run.socks.add(ahead);
    turn(run, "right");
    const events = advance(run, CELL_MS + 1);
    expect(types(events)).toEqual(["sock"]);
    expect(SOCK_MS).toBeGreaterThan(BONK_MS);
    expect(run.stunMs).toBeGreaterThan(BONK_MS);
    expect(run.stunMs).toBeLessThanOrEqual(SOCK_MS);
    expect(run.socks.size).toBe(0);
    expect(run.socksEaten).toBe(1);
  });

  it("양말은 청소기 코앞에는 놓이지 않는다 — 멀어진 뒤에 놓인다", () => {
    const run = fresh();
    const near = stepFrom(run.at, "right");
    if (near === null) throw new Error("방이 좁다");
    run.dust.delete(near);
    run.falling.add(near);
    turn(run, "left");
    advance(run, CELL_MS + 1);
    expect(run.socks.has(near)).toBe(false);
    advance(run, CELL_MS);
    expect(run.socks.has(near)).toBe(true);
    expect(run.falling.size).toBe(0);
  });

  it("30개를 먹으면 공이 굴러 들어온다 — 그 전에는 없다", () => {
    const run = fresh(3);
    const seen: RunEvent[] = [];
    const hand = skilled();
    for (let ms = 0; ms < 120_000 && run.eaten < 30; ms += 16) {
      expect(run.ball).toBeNull();
      const dir = hand(run, ms);
      if (dir) turn(run, dir);
      seen.push(...advance(run, 16));
    }
    expect(types(seen).filter((type) => type === "ball")).toHaveLength(1);
    expect(run.ball?.at).toBe(run.layout.ball.cell);
  });

  it("공이 있는 칸에 닿으면 멈칫하고, 공은 가던 쪽으로 차여 굴러간다", () => {
    const run = seasoned();
    const ahead = stepFrom(run.at, "right");
    if (ahead === null) throw new Error("방이 좁다");
    run.ball = newBall(ahead, "up");
    // 구르지 않게 세워 둔다 — 닿는 순간만 본다
    run.ball.speed = 0.001;
    turn(run, "right");
    const events = advance(run, CELL_MS + 1);
    expect(types(events)).toEqual(["eat", "bump"]);
    expect([run.stunMs > 0, run.dir, run.bumps, run.ball.dir]).toEqual([true, null, 1, "right"]);
    expect(run.ball.speed).toBeGreaterThan(speedOf(run));
  });

  it("공은 길을 막지 않는다: 구석에 갇힌 공 밑의 먼지도 먹는다(한 번만 부딪힌다)", () => {
    const run = seasoned();
    const ahead = stepFrom(run.at, "right");
    if (ahead === null) throw new Error("방이 좁다");
    run.ball = newBall(ahead, "up");
    for (const dir of ["up", "down", "right"] as const) {
      const wall = stepFrom(ahead, dir);
      if (wall !== null) run.socks.add(wall);
    }
    run.socks.add(run.at);
    turn(run, "right");
    const events = [...advance(run, CELL_MS + 1), ...advance(run, 3000)];
    expect(types(events)).toEqual(["eat", "bump"]);
    expect(run.dust.has(ahead)).toBe(false);
  });

  it("서 있는 청소기에 공이 굴러와 닿으면 멈칫하고 공은 되튄다", () => {
    const run = seasoned();
    const beside = stepFrom(run.at, "right");
    if (beside === null) throw new Error("방이 좁다");
    run.ball = newBall(beside, "left");
    const events = advance(run, 1000);
    expect(types(events)).toEqual(["bump"]);
    expect(run.ball.dir).toBe("right");
  });

  it("50개째를 먹은 순간 깬다. 한 번만 알리고, 그 뒤의 손짓은 먹지 않는다", () => {
    const run = fresh(3);
    const seen: RunEvent[] = [];
    const hand = skilled();
    for (let ms = 0; ms < 120_000 && !run.isCleared; ms += 16) {
      const dir = hand(run, ms);
      if (dir) turn(run, dir);
      seen.push(...advance(run, 16));
    }
    expect(run.eaten).toBe(GOAL);
    expect(types(seen).filter((type) => type === "clear")).toHaveLength(1);
    expect(types(seen).filter((type) => type === "wave")).toHaveLength(4);
    expect(turn(run, "up")).toEqual([]);
    expect(advance(run, 5000)).toEqual([]);
  });

  it("끝없이 도는 판은 50개를 넘어도 깨지 않고 계속 깔린다", () => {
    const run = fresh(3, true);
    play(run, skilled(), 90_000);
    expect(run.isCleared).toBe(false);
    expect(run.eaten).toBeGreaterThan(GOAL);
    expect(run.dust.size).toBeGreaterThan(0);
  });
});
