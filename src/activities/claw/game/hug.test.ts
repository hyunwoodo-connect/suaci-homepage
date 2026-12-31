import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { CHIN, CORD, gapToTube, hugOf, seatsOf } from "./hug";
import { PlushShop } from "./plush";
import type { Kind } from "./rules";
import { BODY } from "./rules";

const shop = new PlushShop(new THREE.MeshBasicMaterial());
const LOOKS = [0, 1, 2, 3, 4, 5];
/** 앞에 붙을 수 있는 것 · 옆에 붙을 수 있는 것 */
const FRONTS: [Kind, number][] = [
    ...LOOKS.map((look): [Kind, number] => ["small", look]),
    ["gold", 0],
    ["big", 0],
  ],
  ASIDES = FRONTS.filter(([kind]) => kind !== "big");
/** 기계 속 옆벽(m) */
const WALL = 1.52;

/** 붙은 인형의 점들(허리에서 잰 m) */
function pointsOf([kind, look]: [Kind, number], side: -1 | 0 | 1): THREE.Vector3[] {
  const { geometry } = shop.make({ kind, look }),
    { x, y, z, turn } = hugOf(geometry, side),
    spots = geometry.getAttribute("position"),
    up = new THREE.Vector3(0, 1, 0);
  return Array.from({ length: spots.count }, (_, i) =>
    new THREE.Vector3()
      .fromBufferAttribute(spots, i)
      .applyAxisAngle(up, turn)
      .add(new THREE.Vector3(x, y, z)),
  );
}
const least = (values: number[]) => values.reduce((a, b) => Math.min(a, b), 99);
const most = (values: number[]) => values.reduce((a, b) => Math.max(a, b), -99);

describe("품에 붙는 자리", () => {
  it("어떤 인형이든 → 튜브에 닿고 깊이 박히지 않으며 턱을 넘지 않는다", () => {
    for (const each of [...FRONTS, ["king", 0] as [Kind, number]])
      for (const side of [0, -1, 1] as const) {
        const points = pointsOf(each, side),
          gap = least(points.map(({ x, y, z }) => gapToTube(x, y, z)));
        expect(gap, `${each} ${side}`).toBeLessThan(0);
        expect(gap, `${each} ${side}`).toBeGreaterThan(-0.04);
        if (side === 0) expect(most(points.map(({ y }) => y))).toBeLessThanOrEqual(CHIN + 0.001);
      }
  });

  it("옆 인형 → 머리만이 아니라 배도 튜브에 닿는다", () => {
    for (const each of ASIDES)
      for (const side of [-1, 1] as const) {
        const { geometry } = shop.make({ kind: each[0], look: each[1] }),
          { y } = hugOf(geometry, side),
          belly = pointsOf(each, side).filter((point) => point.y - y < -0.03),
          gap = least(belly.map((point) => gapToTube(point.x, point.y, point.z)));
        expect(gap, `${each} ${side}`).toBeLessThan(0.02);
      }
  });

  it("앞과 옆의 모든 조합 → 서로 뚫지 않는다", () => {
    const fronts = FRONTS.map((name) => ({ name, points: pointsOf(name, 0) }));
    for (const side of [-1, 1] as const) {
      const ways = Array.from({ length: 24 }, (_, i) => {
        const turn = (i / 24) * Math.PI * 0.9;
        return new THREE.Vector3(Math.cos(turn) * side, 0, Math.sin(turn) * -1);
      });
      const reach = fronts.map(({ points }) =>
        ways.map((way) => most(points.map((p) => p.dot(way)))),
      );
      for (const aside of ASIDES) {
        const points = pointsOf(aside, side),
          near = ways.map((way) => least(points.map((p) => p.dot(way))));
        fronts.forEach(({ name }, at) => {
          // 두 인형 사이를 가르는 면이 하나라도 있으면 떨어져 있다
          const room = most(near.map((edge, i) => edge - reach[at][i]));
          expect(room, `${name} + ${aside}`).toBeGreaterThan(-0.012);
        });
      }
    }
  });

  it("옆 인형 → 매단 끈에 닿지 않고, 몸이 끝까지 가도 벽에 닿지 않는다", () => {
    for (const aside of ASIDES) {
      const points = pointsOf(aside, 1),
        cord = least(points.filter(({ y }) => y > 0).map(({ x, z }) => Math.hypot(x - CORD, z)));
      expect(cord, `${aside}`).toBeGreaterThan(0.022);
      const wide = most(points.map(({ x }) => x));
      expect(BODY.right + wide, `${aside}`).toBeLessThan(WALL);
      expect(wide - BODY.left, `${aside}`).toBeLessThan(WALL);
    }
  });

  it("큰 것은 늦게 품어도 앞에, 나머지는 옆에 앉는다", () => {
    expect(seatsOf([{ kind: "small" }, { kind: "big" }, { kind: "gold" }])).toEqual([1, 0, 2]);
    expect(seatsOf([{ kind: "small" }, { kind: "small" }])).toEqual([0, 1]);
  });
});
