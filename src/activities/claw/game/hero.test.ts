import * as THREE from "three";
import { describe, expect, it } from "vitest";

import type { Actor } from "@/lib/game-kit/actor";

import { Hero } from "./hero";

const BED = new THREE.Vector3(-0.46, 0.84, 0.06);

/** 뼈대 없이 몸 묶음만 있는 사람 */
function hang() {
  const scene = new THREE.Scene(),
    root = new THREE.Group(),
    actor = { root, rig: null } as unknown as Actor,
    hero = new Hero(actor, new THREE.MeshBasicMaterial());
  hero.reset();
  scene.add(hero.pivot);
  hero.pivot.position.set(0.7, 2.1, 0);
  return { scene, root, hero };
}

describe("Hero.rest", () => {
  it("첫 장이 50ms 를 넘어도 → 매달려 있던 자리에서 내려온다", () => {
    const { scene, hero } = hang();
    hero.rest(0.12, BED, 1, scene, 0);
    expect(hero.pivot.position.x).toBeGreaterThan(0.6);
    expect(hero.pivot.position.y).toBeGreaterThan(1.9);
  });

  it("다시 하면 → 새로 매달린 자리에서 내려온다", () => {
    const { scene, hero } = hang();
    for (const rested of [0.12, 0.5, 1.6]) hero.rest(rested, BED, 1, scene, 0);
    hero.reset();
    hero.pivot.position.set(-0.7, 2.4, 0);
    hero.rest(0.12, BED, 1, scene, 0);
    expect(hero.pivot.position.x).toBeLessThan(-0.6);
    expect(hero.pivot.position.y).toBeGreaterThan(2.1);
  });

  it("첫 장이 눕는 때를 지나 와도 → 더미 위에 눕는다", () => {
    const { scene, root, hero } = hang();
    hero.rest(3, BED, 1, scene, 0);
    const waist = root.localToWorld(new THREE.Vector3(0, 0.8, 0));
    expect(waist.distanceTo(BED)).toBeLessThan(0.05);
  });
});
