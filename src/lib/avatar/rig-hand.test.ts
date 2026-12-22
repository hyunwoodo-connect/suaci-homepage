import * as THREE from "three";
import { describe, expect, it } from "vitest";

import type { Rig } from "./rig-body";
import { handSkinPoints } from "./rig-hand";

/** 팔을 옆(z)으로 뻗고 선 몸: z -0.4..0.4 에 점을 한 줄로 놓는다(손은 양 끝) */
function armsOut(): Rig {
  const zs = Array.from({ length: 81 }, (_, i) => -0.4 + i * 0.01);
  const flat = zs.flatMap((z) => [0, 0.55, z]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(flat, 3));
  const mesh = new THREE.SkinnedMesh(geometry);
  return {
    skins: [mesh],
    ct: new THREE.Vector3(0, 0.6, 0),
    sz: new THREE.Vector3(0.4, 1.2, 0.8),
  } as unknown as Rig;
}

/** 고른 점들의 처음 자세 z */
function zsOf(rig: Rig, side: number): number[] {
  return handSkinPoints(rig, side).map(({ mesh, i }) => mesh.geometry.attributes.position.getZ(i));
}

describe("handSkinPoints", () => {
  it("그 쪽 몸 옆 끝의 살만 고른다 — 손뼈가 어디 있든 보이는 손이다", () => {
    const rig = armsOut();
    const left = zsOf(rig, 1);
    expect(left.length).toBeGreaterThan(0);
    for (const z of left) expect(z).toBeGreaterThanOrEqual(0.33 - 1e-6);
  });

  it("반대쪽을 달라고 하면 → 반대쪽 끝", () => {
    const rig = armsOut();
    for (const z of zsOf(rig, -1)) expect(z).toBeLessThanOrEqual(-0.33 + 1e-6);
  });

  it("몸에 살이 없으면 → 빈 목록(든 것을 끼우지 않는다)", () => {
    const rig = { skins: [], ct: new THREE.Vector3(), sz: new THREE.Vector3(1, 1, 1) };
    expect(handSkinPoints(rig as unknown as Rig, 1)).toEqual([]);
  });
});
