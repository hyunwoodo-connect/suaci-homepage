import { describe, expect, it } from "vitest";

import { Crank } from "./crank";

// 가운데 (cx, cy), 반지름 r 인 원을 loops 바퀴 돈다(60분의 1초마다 한 점, 한 바퀴에 steps 점)
function circle(crank: Crank, cx: number, cy: number, r: number, loops: number, steps = 24) {
  let turns = 0;
  crank.press(cx + r, cy);
  for (let i = 1; i <= loops * steps; i += 1) {
    const angle = (i / steps) * Math.PI * 2,
      x = cx + Math.cos(angle) * r,
      y = cy + Math.sin(angle) * r;
    turns += crank.drag(x, y);
  }
  return turns;
}

describe("감는 손짓", () => {
  it("화면 어디서 돌려도, 크게 돌려도 작게 돌려도 돈 만큼 감긴다", () => {
    for (const [cx, cy, r] of [
      [195, 540, 74],
      [310, 760, 24],
      [60, 300, 40],
    ]) {
      const turns = circle(new Crank(), cx, cy, r, 4);
      expect(turns).toBeGreaterThan(3.4);
      expect(turns).toBeLessThanOrEqual(4);
    }
  });

  it("어느 쪽으로 돌려도 된다", () => {
    const crank = new Crank();
    let turns = 0;
    crank.press(240, 500);
    for (let i = 1; i <= 72; i += 1) {
      const angle = (-i / 24) * Math.PI * 2;
      turns += crank.drag(200 + Math.cos(angle) * 40, 500 + Math.sin(angle) * 40);
    }
    expect(turns).toBeGreaterThan(2.4);
  });

  it("곧게 긋거나 왔다 갔다 문지르는 것으로는 감기지 않는다", () => {
    const line = new Crank();
    let straight = 0;
    line.press(40, 400);
    for (let x = 40; x <= 360; x += 6) straight += line.drag(x, 400 + (x % 12 === 0 ? 1 : -1));
    expect(straight).toBeLessThan(0.1);

    const scrub = new Crank();
    let rubbed = 0;
    scrub.press(100, 400);
    for (let i = 1; i <= 240; i += 1) {
      const sweep = Math.abs(((i * 14) % 240) - 120);
      rubbed += scrub.drag(100 + sweep, 400 + (i % 2) * 3);
    }
    expect(rubbed).toBeLessThan(0.3);

    // 제자리에서 지그재그로 떠는 것도 안 된다
    const jitter = new Crank();
    let shaken = 0;
    jitter.press(200, 400);
    for (let i = 1; i <= 200; i += 1) shaken += jitter.drag(200 + (i % 2) * 12, 400 + i * 12);
    expect(shaken).toBeLessThan(0.5);
  });
});
