import { describe, expect, it } from "vitest";

import type { Watcher } from "./gaze";
import { gazeAt } from "./gaze";

const STEP = 1 / 60;

/** seconds 초 동안 상태가 바뀐 때를 모은다: [시각, 새 상태] */
function changes(w: Watcher, seconds: number): [number, string][] {
  const list: [number, string][] = [];
  let was = gazeAt(w, 0).state;
  for (let t = STEP; t < seconds; t += STEP) {
    const { state } = gazeAt(w, t);
    if (state !== was) list.push([t, state]);
    was = state;
  }
  return list;
}

describe("gazeAt", () => {
  it("박자가 달라지는 책상 → 딴 데 보는 길이가 번번이 다르고, 예고는 늘 0.6초를 다 채운다", () => {
    const w: Watcher = { kind: "desk", at: 6, side: 1, offset: 0, isUneven: true };
    const list = changes(w, 30);
    const tells = list.filter(([, state]) => state === "tell").map(([t]) => t);
    const looks = list.filter(([, state]) => state === "look").map(([t]) => t);
    const gaps = tells.slice(1).map((t, i) => t - tells[i]);
    const kinds = new Set(gaps.map((gap) => gap.toFixed(1)));
    expect(kinds.size).toBe(3);
    looks.forEach((look, i) => expect(look - tells[i]).toBeCloseTo(0.6, 1));
  });

  it("같은 시각 → 늘 같은 답(난수 없음)", () => {
    const w: Watcher = { kind: "door", at: 6, side: 1, offset: 0.7, isUneven: true };
    expect(gazeAt(w, 12.34)).toEqual(gazeAt(w, 12.34));
  });

  it("박자가 고른 책상 → 3.6초마다 돌아본다", () => {
    const w: Watcher = { kind: "desk", at: 6, side: 1, offset: 0 };
    const tells = changes(w, 12)
      .filter(([, state]) => state === "tell")
      .map(([t]) => t);
    expect(tells[1] - tells[0]).toBeCloseTo(3.6, 1);
  });

  it("오가는 팀장이 돌아선다 → 그동안은 보지 않고, 돌아설 쪽의 토막을 예고한다", () => {
    const w: Watcher = { kind: "patrol", at: 10, side: 1, offset: 0 };
    // 3.4초 걷고 0.7초 돌아선다
    const walking = gazeAt(w, 3.3),
      turning = gazeAt(w, 3.6),
      back = gazeAt(w, 4.2);
    expect(walking.state).toBe("look");
    expect(turning.state).toBe("tell");
    expect(turning.to).toBeLessThan(walking.from);
    expect(back.state).toBe("look");
    expect(back.from).toBeCloseTo(turning.from, 0);
  });
});
