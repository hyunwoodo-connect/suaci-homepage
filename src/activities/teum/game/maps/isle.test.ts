import type * as THREE from "three";
import { describe, expect, it } from "vitest";

import { homeBeside } from "../player/player";
import { S } from "../settings";
import { Land } from "../world/land";
import { from } from "../world/sphere";
import { ISLE_MAP } from "./isle";

// 세 마을 섬의 물풍선 자리: 어느 마을에서 출발해도 한 판이 짧고(마을 하나에서 여섯), 첫 물풍선은 코앞이고,
// 그래도 너무 빨리 끝나지 않는다. 거리는 땅 위 거리(m) — 높이 오르는 시간·꺾을 때 풀리는 순항은 치지 않으니
// 실제 한 판은 이보다 길다(자리를 다 아는 봇이 50~60초)

/** 한 마을에서 한 판을 채울 물풍선은 출발 자리에서 이 거리(m) 안에 있다 */
const TOWN_REACH = 200;
/** 곧게 오래 날 때의 가장 빠른 빠르기(m/s): S.speed × (1 + 순항 0.9) */
const TOP_SPEED = S.speed * 1.9;

const balloons = (ISLE_MAP.waterBalloons ?? []).map((spot) => from(spot.dist, spot.bear)),
  goal = ISLE_MAP.waterBalloonGoal ?? balloons.length;

// 뭍의 마을(축제를 여는 마을)마다 [마을 차례, 출발 자리]
function starts(): [number, THREE.Vector3][] {
  const land = new Land(ISLE_MAP.land);
  return ISLE_MAP.layout.hub.flatMap((h, i): [number, THREE.Vector3][] => {
    const hub = from(h.dist, h.bear);
    if (!land.has(hub)) return [];
    const home = homeBeside(hub, ISLE_MAP.startAway?.[i]);
    return [[i, home]];
  });
}

const metres = (a: THREE.Vector3, b: THREE.Vector3) => a.angleTo(b) * S.R;

// at 에서 떠나 rest 가운데 left 개를 더 먹는 가장 짧은 길(m)
function shortest(at: THREE.Vector3, rest: readonly THREE.Vector3[], left: number): number {
  if (left === 0) return 0;
  let best = Infinity;
  rest.forEach((next, i) => {
    const others = rest.filter((_, k) => k !== i),
      total = metres(at, next) + shortest(next, others, left - 1);
    if (total < best) best = total;
  });
  return best;
}

describe("세 마을 섬 — 물풍선 자리", () => {
  it("뭍의 마을은 셋(과자 언덕 0 · 꽃밭 3 · 구름 마을 4)", () => {
    const towns = starts().map(([i]) => i);
    expect(towns).toEqual([0, 3, 4]);
  });

  it.each(starts())("마을 %i 출발 → 첫 물풍선이 20m 안, 머리 높이에 있다", (_, home) => {
    const spots = ISLE_MAP.waterBalloons ?? [],
      away = balloons.map((v) => metres(home, v)),
      nearest = away.indexOf(Math.min(...away));
    expect(away[nearest]).toBeLessThan(20);
    expect(spots[nearest].alt).toBeLessThanOrEqual(5);
  });

  it.each(starts())("마을 %i 출발 → 그 마을 안에 목표 수보다 많이 떠 있다", (_, home) => {
    const inTown = balloons.filter((v) => metres(home, v) < TOWN_REACH);
    expect(inTown.length).toBeGreaterThan(goal);
  });

  it.each(starts())(
    "마을 %i 출발 → 가장 짧은 길을 최고 빠르기로만 쳐도 25초가 넘는다",
    (_, home) => {
      const inTown = balloons.filter((v) => metres(home, v) < TOWN_REACH),
        path = shortest(home, inTown, goal);
      expect(path / TOP_SPEED).toBeGreaterThanOrEqual(25);
      // 높이 오르내리는 시간과 돌 때 풀리는 순항을 치지 않은 값이라, 넉넉히 잡아도 한 판 거리는 이 안이다
      expect(path).toBeLessThan(450);
    },
  );
});
