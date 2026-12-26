import { it } from "vitest";

import { WEEKEND, centreOf, stepOf } from "./course";
import { airTime, reachOf } from "./jump";
import { press, release, startRound, stepRound } from "./round";

const DT = 1 / 60;
function gauss(rand: () => number) {
  return Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
}
function play(sigma: number, think: number, skip: boolean, seed: number) {
  let s = seed;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const round = startRound();
  let falls = 0;
  while (round.mode !== "done" && round.time < 300) {
    // 생각
    const wait = think * (0.6 + rand() * 0.8);
    for (let t = 0; t < wait; t += DT) stepRound(round, DT);
    if (round.mode !== "stand") { stepRound(round, DT); continue; }
    const onWeekend = round.days[round.at].weekday === WEEKEND;
    const target = round.at + (skip && onWeekend ? 2 : 1);
    const step = stepOf(round.days[round.at + 1].way);
    const err = gauss(rand) * sigma;
    press(round);
    let ideal = -1, held = 0;
    for (let i = 0; i < 2000; i += 1) {
      const ev = stepRound(round, DT);
      if (ev.some((e) => e.type === "fall")) break;
      held = round.charge ?? 0;
      const reach = reachOf(held);
      const c = centreOf(round.days[target], round.time + airTime(reach));
      const away = (c.x - round.pos.x) * step.x + (c.z - round.pos.z) * step.z;
      if (ideal < 0 && held > 0.1 && reach >= away) ideal = held;
      if (ideal >= 0 && held >= Math.max(0.12, ideal + err)) break;
      if (ideal < 0 && err < 0 && held > 0.1 && reachOf(held - err) >= away) break;
    }
    const evs = release(round);
    void evs;
    for (let i = 0; i < 1200 && round.mode !== "stand" && round.mode !== "done"; i += 1) {
      const ev = stepRound(round, DT);
      if (ev.some((e) => e.type === "fall")) falls += 1;
    }
  }
  return { time: round.time, falls };
}
it("sim", () => {
  for (const [name, sigma, think, skip] of [
    ["perfect", 0, 0, true], ["good+skip", 0.05, 0.25, true], ["good", 0.06, 0.3, false], ["okay", 0.09, 0.4, false],
    ["normal", 0.12, 0.5, false], ["clumsy", 0.17, 0.7, false], ["very clumsy", 0.25, 0.9, false], ["awful", 0.35, 1.0, false],
  ] as const) {
    const runs = Array.from({ length: 200 }, (_, i) => play(sigma, think, skip, 11 + i * 977));
    const times = runs.map((r) => r.time).sort((a, b) => a - b);
    const falls = runs.reduce((a, r) => a + r.falls, 0) / runs.length;
    console.log(name.padEnd(12), "p10", times[20].toFixed(1), "p50", times[100].toFixed(1), "p90", times[180].toFixed(1), "max", times[199].toFixed(1), "falls", falls.toFixed(1));
  }
});
