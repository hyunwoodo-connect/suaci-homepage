import * as THREE from "three";
import { describe, expect, it } from "vitest";

import type { Rig } from "./rig-body";
import { fistCenter, gripHand } from "./rig-grip";

// 아래팔(길이 1)이 y 1 → 0 으로 내려오고 손이 그 아래로 뻗은 팔. 점: 0·1 아래팔 · 2·3 손목(손뼈 반) · 4~8 손
const PLACES = [
  [-0.2, 0.5, 0],
  [0.2, 0.5, 0],
  [-0.2, 0.05, 0],
  [0.2, 0.05, 0],
  [-0.2, -0.3, 0],
  [0.2, -0.3, 0],
  [-0.2, -0.8, 0],
  [0.2, -0.8, 0],
  [0, -1, 0],
];
const HAND_SHARE = [0, 0, 0.5, 0.5, 1, 1, 1, 1, 1];
const CORNERS = [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6, 5, 7, 6, 6, 7, 8];
/** 주먹: 손목(0,0,0)에서 아래로 0.28, 반지름은 팔 방향 0.3 · 둘레 0.33 */
const CENTER = new THREE.Vector3(0, -0.28, 0);

function armGeometry() {
  const geometry = new THREE.BufferGeometry(),
    indices = PLACES.flatMap(() => [0, 1, 0, 0]),
    weights = HAND_SHARE.flatMap((share) => [1 - share, share, 0, 0]),
    normals = PLACES.flatMap(() => [0, 0, 1]);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(PLACES.flat(), 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(indices, 4));
  geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute(weights, 4));
  geometry.setIndex(CORNERS);
  return geometry;
}

function arm(geometry = armGeometry(), names = ["LeftForeArm", "LeftHand"]) {
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshBasicMaterial()),
    fore = Object.assign(new THREE.Bone(), { name: names[0] }),
    hand = Object.assign(new THREE.Bone(), { name: names[1] });
  fore.position.set(0, 1, 0);
  hand.position.set(0, -1, 0);
  fore.add(hand);
  mesh.add(fore);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton([fore, hand]));
  const rig = { skins: [mesh] } as unknown as Rig;
  return { mesh, rig, hand };
}

// 다섯 자리까지만 본다(-0 은 0 으로)
function rounded(value: number): number {
  return Math.round(value * 1e5) / 1e5 + 0;
}

function placeOf(mesh: THREE.SkinnedMesh, i: number): number[] {
  const p = new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position, i);
  return p.toArray().map(rounded);
}

// 주먹의 식에 넣은 값(겉이면 1, 속이면 그보다 작다)
function level(mesh: THREE.SkinnedMesh, i: number): number {
  const d = new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position, i);
  d.sub(CENTER);
  return (d.y / 0.3) ** 2 + (d.x * d.x + d.z * d.z) / 0.33 ** 2;
}

describe("gripHand", () => {
  it("쥐면 손의 점은 주먹 속으로 모이고, 아래팔·손목의 점은 그대로다", () => {
    const { mesh, rig } = arm();
    gripHand(rig, "left");
    for (let i = 4; i < 9; i++) expect(level(mesh, i)).toBeLessThan(0.5);
    for (let i = 0; i < 4; i++) expect(placeOf(mesh, i)).toEqual(PLACES[i]);
  });

  it("쥐면 덧붙인 겉면이 주먹 겉에 놓이고 손뼈 하나에만 묶인다", () => {
    const { mesh, rig } = arm();
    gripHand(rig, "left");
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes,
      first = position.count - 1;
    expect(position.count).toBeGreaterThan(PLACES.length + 100);
    expect(level(mesh, first)).toBeCloseTo(1, 4);
    expect(level(mesh, PLACES.length + 50)).toBeCloseTo(1, 4);
    expect([skinIndex.getX(first), skinWeight.getX(first), skinWeight.getY(first)]).toEqual([
      1, 1, 0,
    ]);
    expect(mesh.geometry.index!.count).toBeGreaterThan(CORNERS.length);
  });

  it("쥐지 않으면(0) 몸의 점은 받은 그대로이고 겉면은 한 점에 모여 그려지지 않는다", () => {
    const { mesh, rig } = arm();
    gripHand(rig, "left", 0);
    for (let i = 0; i < PLACES.length; i++) expect(placeOf(mesh, i)).toEqual(PLACES[i]);
    const count = mesh.geometry.attributes.position.count;
    for (let i = PLACES.length; i < count; i++)
      expect(placeOf(mesh, i)).toEqual([CENTER.x, CENTER.y, CENTER.z]);
  });

  it("쥐었다 펴면 처음 자리로 돌아온다", () => {
    const { mesh, rig } = arm();
    gripHand(rig, "left", 1);
    gripHand(rig, "left", 0);
    for (let i = 0; i < PLACES.length; i++) expect(placeOf(mesh, i)).toEqual(PLACES[i]);
  });

  it("반만 쥐면 편 손과 주먹의 가운데다", () => {
    const { mesh, rig } = arm();
    gripHand(rig, "left", 1);
    const shut = placeOf(mesh, 8);
    gripHand(rig, "left", 0.5);
    const half = placeOf(mesh, 8);
    expect(half[1]).toBeCloseTo((shut[1] + PLACES[8][1]) / 2, 4);
  });

  it("같은 모델을 나눠 쓰는 다른 몸의 손은 그대로다", () => {
    const shared = armGeometry(),
      mine = arm(shared),
      other = arm(shared);
    gripHand(mine.rig, "left");
    expect(other.mesh.geometry).toBe(shared);
    expect(shared.attributes.position.count).toBe(PLACES.length);
    expect(placeOf(other.mesh, 8)).toEqual(PLACES[8]);
  });

  it("그 손의 뼈가 없는 몸은 건드리지 않는다", () => {
    const { mesh, rig } = arm(armGeometry(), ["Spine", "Head"]);
    gripHand(rig, "left");
    gripHand(rig, "right");
    expect(mesh.geometry.attributes.position.count).toBe(PLACES.length);
  });
});

describe("fistCenter", () => {
  it("주먹 가운데(손목에서 손 쪽으로 아래팔의 0.28)를 세계의 자리로 준다 — 손뼈를 따라간다", () => {
    const { mesh, rig, hand } = arm(),
      out = new THREE.Vector3();
    fistCenter(rig, "left", out);
    expect(out.toArray().map(rounded)).toEqual([0, -0.28, 0]);
    mesh.position.set(1, 0, 0);
    hand.rotation.z = Math.PI / 2;
    mesh.updateMatrixWorld(true);
    fistCenter(rig, "left", out);
    expect(out.toArray().map(rounded)).toEqual([1.28, 0, 0]);
  });

  it("그 손이 없으면 원점을 준다", () => {
    const { rig } = arm(armGeometry(), ["Spine", "Head"]),
      out = new THREE.Vector3(5, 5, 5);
    expect(fistCenter(rig, "right", out).toArray()).toEqual([0, 0, 0]);
  });
});
