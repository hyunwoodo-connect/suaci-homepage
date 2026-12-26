import { it } from "vitest";

import { DAY_OFF_GOAL } from "../goal";
import { FAIR, GOOD, LOST, POOR, flyGreedy, flyHuman, flyPerfect, spread } from "./testing/pilots";

it("tune", () => {
  const goal = DAY_OFF_GOAL.count;
  const p = flyPerfect(goal, 300);
  console.log("perfect", p.time.toFixed(1), "x", p.x.toFixed(0), "hits", p.hits, "golds", p.golds, "chain", p.bestChain, "laid", p.course.laid);
  const g = flyGreedy(goal, 300);
  console.log("greedy", g.time.toFixed(1), "x", g.x.toFixed(0), "hits", g.hits, "golds", g.golds, "chain", g.bestChain);
  for (const [name, skill] of Object.entries({ GOOD, FAIR, POOR, LOST })) {
    const runs = Array.from({ length: 60 }, (_, i) => flyHuman(skill, i * 7919 + 3, goal));
    const s = spread(runs.map((r) => r.time));
    const avg = (f: (r: (typeof runs)[0]) => number) => (runs.reduce((a, r) => a + f(r), 0) / runs.length).toFixed(1);
    console.log(name, JSON.stringify(s, (k, v) => (typeof v === "number" ? +v.toFixed(1) : v)), "hits", avg((r) => r.hits), "golds", avg((r) => r.golds), "x", avg((r) => r.x), "chain", avg((r) => r.bestChain));
  }
});
