import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { gatherHair } from "./gather";

const LONG = 2;

/** 높이 0~2 로 늘어진 머리 */
function hang() {
  const geometry = new THREE.BoxGeometry(0.2, LONG, 0.2, 1, 20, 1),
    mesh = new THREE.Mesh(geometry),
    hair = new THREE.Group();
  mesh.position.y = LONG / 2;
  hair.add(mesh);
  return { geometry, mesh, hair };
}

const heights = (hair: THREE.Object3D) => {
  const box = new THREE.Box3().setFromObject(hair, true);
  return [box.min.y, box.max.y];
};

describe("gatherHair", () => {
  it("허리까지 늘어진 머리 → 끝이 그 높이에서 멎고 위쪽은 그대로다", () => {
    const { geometry, mesh, hair } = hang();
    gatherHair(hair, 1.5, 0.8);
    const [low, high] = heights(hair);
    expect(low).toBeCloseTo(0.8);
    expect(high).toBeCloseTo(LONG);
    expect(mesh.geometry).not.toBe(geometry);
  });

  it("이미 짧은 머리 → 건드리지 않는다", () => {
    const { geometry, mesh, hair } = hang();
    gatherHair(hair, 1.5, -0.1);
    expect(mesh.geometry).toBe(geometry);
  });
});
