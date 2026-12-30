import { describe, expect, it } from "vitest";

import { Dancer, stepOf } from "./dance";

const run = (dancer: Dancer, seconds: number) => {
  const seen = new Set<string>();
  for (let t = 0; t < seconds; t += 1 / 30) {
    dancer.step(1 / 30);
    seen.add(dancer.move);
  }
  return seen;
};

describe("Dancer", () => {
  it("가만히 두면 → 쉬었다가 춤을 번갈아 춘다", () => {
    const seen = run(new Dancer(false), 40);
    expect([...seen].sort()).toEqual(["bounce", "march", "stand", "sway", "twist"]);
  });

  it("옷장에서는(isLively 끔) → 저절로 춤추지 않는다", () => {
    const dancer = new Dancer(false);
    dancer.isLively = false;
    expect([...run(dancer, 20)]).toEqual(["stand"]);
  });

  it("신발을 고르면 → 발을 내밀어 보이고 다시 선다", () => {
    const dancer = new Dancer(false);
    dancer.isLively = false;
    dancer.react("shoe");
    const during = dancer.move;
    run(dancer, 3);
    expect([during, dancer.move]).toEqual(["shoe", "stand"]);
  });

  it("톡 누르면 → 폴짝 뛰었다가 땅으로 돌아온다", () => {
    const dancer = new Dancer(false);
    dancer.next();
    const up = dancer.step(0.25).lift;
    dancer.step(0.5);
    const after = dancer.step(0.1).lift;
    expect([up > 0.15, after < 0.001]).toEqual([true, true]);
  });

  it("움직임 줄이기 → 눌러도 늘 같은 자세로 서 있다", () => {
    const dancer = new Dancer(true);
    const before = dancer.step(0.1);
    dancer.next();
    expect(dancer.step(0.3)).toEqual(before);
  });

  it("어느 춤이든 → 팔을 어깨 위로 들지 않는다", () => {
    const moves = ["bounce", "sway", "twist", "march", "shoe", "head", "body"] as const;
    for (const move of moves)
      for (let beat = 0; beat < 4; beat += 0.1) {
        const { left, right } = stepOf(move, beat);
        const highest = Math.min(left.low, right.low);
        expect(highest).toBeGreaterThan(-0.7);
      }
  });
});
