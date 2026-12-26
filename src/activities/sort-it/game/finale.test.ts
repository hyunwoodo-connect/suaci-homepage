import { describe, expect, it } from "vitest";

import type { Beat } from "./finale";
import { Finale } from "./finale";

function run(finale: Finale, seconds: number): Beat[] {
  const beats: Beat[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) beats.push(...finale.step(1 / 60));
  return beats;
}

describe("Finale", () => {
  it("택배가 떨어지고, 닿고, 끝 화면이 뜨고, 박스로 넘어간다 — 한 번씩, 차례로", () => {
    const finale = new Finale();
    expect(run(finale, 10)).toEqual(["drop", "thud", "ending", "finished"]);
  });

  it("상자가 닿은 뒤 끝 화면까지 1.5초 넘게 보인다", () => {
    const finale = new Finale();
    run(finale, 1.9);
    expect(run(finale, 1.5)).toEqual([]);
  });

  it("만세하다가 쿵 소리에 굳고, 그다음 상자를 내려다본다", () => {
    const finale = new Finale();
    expect(finale.mood).toBe("cheer");
    run(finale, 2);
    expect(finale.mood).toBe("frozen");
    run(finale, 1);
    expect(finale.mood).toBe("stare");
  });

  it("넘기면 끝 화면으로 가고, 한 번 더 넘기면 박스로 간다 — 지나친 일도 빠짐없이 알린다", () => {
    const finale = new Finale();
    run(finale, 1);
    finale.skip();
    expect(finale.step(0)).toEqual(["drop", "thud", "ending"]);
    finale.skip();
    expect(finale.step(0)).toEqual(["finished"]);
    expect(finale.step(5)).toEqual([]);
  });

  it("깬 직후에 이어 민 손짓으로는 넘어가지 않는다", () => {
    const finale = new Finale();
    run(finale, 0.3);
    finale.skip();
    expect(finale.step(0)).toEqual([]);
  });

  it("다시 시작하면 처음부터 센다", () => {
    const finale = new Finale();
    run(finale, 10);
    finale.start();
    expect(finale.mood).toBe("cheer");
    expect(run(finale, 2)).toEqual(["drop", "thud"]);
  });
});
