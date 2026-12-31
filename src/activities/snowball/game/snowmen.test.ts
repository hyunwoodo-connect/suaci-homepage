import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { seeded } from "@/lib/game-kit/random";

import { Snowball } from "./snowball";
import { Snowmen } from "./snowmen";
import { layTown } from "./town";

describe("Snowmen", () => {
  it("아주 작은 몸통으로 세워도 → 끝에 모인 눈사람이 모두 제자리에 보인다", () => {
    const paint = new THREE.MeshStandardMaterial(),
      men = new Snowmen(paint, paint),
      rng = seeded(1),
      town = layTown(rng);
    // 첫 눈사람의 몸통까지 작은 판
    town.sites[0].ready = 0.45;
    men.lay(town);
    for (const [i, site] of town.sites.entries())
      for (let n = site.ready > 0 ? 1 : 0; n < 2; n += 1) {
        const ball = new Snowball(paint, paint);
        men.put(i, ball, 0.45);
      }
    men.gather(9);
    const spots = men.root.children.filter((one) => one instanceof THREE.Group);
    expect(spots).toHaveLength(3);
    for (const { position } of spots) {
      const isPlaced = position.toArray().every(Number.isFinite);
      expect(isPlaced).toBe(true);
    }
  });
});
