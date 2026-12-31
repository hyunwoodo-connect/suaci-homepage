import * as THREE from "three";
import { describe, expect, it } from "vitest";

import type { Actor } from "@/lib/game-kit/actor";

import { Hero, POPPED } from "./hero";
import { SIZE } from "./hug";
import { Machine } from "./machine";
import { Pile } from "./pile";
import { PlushShop } from "./plush";
import { Crane } from "./rules";

const BED = new THREE.Vector3(-0.46, 0.84, 0.06);
/** 사람의 두께(m): 다리와 치마 · 몸통 · 머리(머리카락까지) */
const THICK = [
  { from: 0, to: 0.8, wide: 0.17 },
  { from: 0.7, to: 1.1, wide: 0.17 },
  { from: 1, to: 1.42, wide: 0.34 },
] as const;

/** 다 누운 끝 장면 */
function lie(roll: number) {
  const scene = new THREE.Scene(),
    toy = new THREE.MeshBasicMaterial(),
    shop = new PlushShop(toy),
    crane = new Crane(() => roll),
    pile = new Pile(shop, toy),
    machine = new Machine(toy),
    root = new THREE.Group(),
    hero = new Hero({ root, rig: null } as unknown as Actor, toy),
    bed = BED.clone().setX(BED.x * crane.flip);
  scene.add(hero.pivot, pile.root);
  hero.reset();
  pile.celebrate(crane, bed);
  for (const rested of [0.1, 0.5, 1, 1.5, 2.5, 5]) {
    hero.rest(rested, bed, crane.flip, scene, rested);
    pile.update(crane, hero, machine, { dt: 0.016, time: rested, rested });
  }
  scene.updateMatrixWorld(true);
  return { pile, shop, root, crane };
}

describe("누운 끝 장면", () => {
  it.each([0.2, 0.8])("큰 곰은 머리맡에 있고 → 어느 인형도 몸에 파고들지 않는다 (%s)", (roll) => {
    const { pile, shop, root, crane } = lie(roll),
      king = shop.make({ kind: "king", look: 0 }).geometry,
      point = new THREE.Vector3(),
      near = new THREE.Vector3();
    let gap = Infinity,
      dolls = 0;
    pile.root.traverse((each) => {
      if (!(each instanceof THREE.Mesh) || each instanceof THREE.InstancedMesh) return;
      if (!each.visible) return;
      dolls += 1;
      const spots = (each.geometry as THREE.BufferGeometry).getAttribute("position");
      // 다리 쪽이 아니라 머리 쪽이다
      const feet = root.localToWorld(new THREE.Vector3(0, 0.3, 0)),
        toHead = (each.position.x - feet.x) * crane.flip;
      if (each.geometry === king) expect(toHead).toBeGreaterThan(0.6);
      for (let i = 0; i < spots.count; i += 1) {
        point.fromBufferAttribute(spots, i).applyMatrix4(each.matrixWorld);
        for (const { from, to, wide } of THICK) {
          const a = root.localToWorld(new THREE.Vector3(0, from + wide * 0.5, 0)),
            b = root.localToWorld(new THREE.Vector3(0, to - wide * 0.5, 0));
          new THREE.Line3(a, b).closestPointToPoint(point, true, near);
          gap = Math.min(gap, near.distanceTo(point) - wide * SIZE);
        }
      }
    });
    expect(dolls).toBeGreaterThan(2);
    expect(gap).toBeGreaterThan(0.02);
  });

  it("튜브는 눕기 전에 터져 → 누운 곁에 없다", () => {
    const scene = new THREE.Scene(),
      root = new THREE.Group(),
      hero = new Hero({ root, rig: null } as unknown as Actor, new THREE.MeshBasicMaterial());
    scene.add(hero.pivot);
    hero.reset();
    const isBeltShown = () => root.children.some((each) => each.visible);
    hero.rest(POPPED - 0.1, BED, 1, scene, 0);
    expect(isBeltShown()).toBe(true);
    for (const rested of [POPPED, 1.1, 1.4, 4]) {
      hero.rest(rested, BED, 1, scene, 0);
      expect(isBeltShown()).toBe(false);
    }
    hero.reset();
    expect(isBeltShown()).toBe(true);
  });
});
