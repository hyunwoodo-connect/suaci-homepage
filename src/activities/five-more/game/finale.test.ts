import { describe, expect, it } from "vitest";

import { ENDING, Finale } from "./finale";

describe("finale", () => {
  it("깬 뒤 → 일력을 뜯고, 끝 화면을 펴고, 랜덤박스로 넘긴다(저마다 한 번씩)", () => {
    const finale = new Finale();
    const seen = { tear: 0, show: 0, finish: 0 };
    for (let time = 0; time < 8; time += 1 / 60) {
      const cues = finale.step(time);
      seen.tear += Number(cues.tear);
      seen.show += Number(cues.show);
      seen.finish += Number(cues.finish);
      if (time < ENDING.show) expect(finale.isShown).toBe(false);
    }
    expect(seen).toEqual({ tear: 1, show: 1, finish: 1 });
  });

  it("건너뛰면 → 끝 화면으로 가고 1초 뒤에 넘긴다", () => {
    const finale = new Finale();
    finale.step(0.8);
    const jumped = finale.skip(0.8);
    expect(jumped).toBe(ENDING.show);
    expect(finale.step(ENDING.show + 0.01)).toMatchObject({
      tear: true,
      show: true,
      finish: false,
    });
    expect(finale.step(ENDING.show + 1.01).finish).toBe(true);
  });

  it("마지막 알람을 끈 손이 바로 또 닿으면 → 건너뛰지 않는다", () => {
    const finale = new Finale();
    expect(finale.skip(0.2)).toBeNull();
    expect(finale.step(ENDING.show + 1.2).finish).toBe(false);
  });

  it("끝 화면이 펴진 뒤에는 → 더 건너뛸 것이 없다", () => {
    const finale = new Finale();
    finale.step(ENDING.show + 0.1);
    expect(finale.skip(ENDING.show + 0.2)).toBeNull();
  });

  it("새 판이면 → 처음부터 다시 센다", () => {
    const finale = new Finale();
    finale.step(7);
    finale.reset();
    expect(finale.step(7)).toEqual({ tear: true, show: true, finish: true });
  });
});
