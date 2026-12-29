import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { unbindSkirtFromArms } from "./skirt-weights";

// 뼈: 0 Hips · 1 RightUpLeg · 2 LeftArm · 3 LeftForeArm · 4 LeftHand. 팔은 몸 옆(z 0.25)에서 곧게 내려온다
const BONES: [string, number, number][] = [
  ["Hips", 0.6, 0],
  ["RightUpLeg", 0.5, 0],
  ["LeftArm", 0.8, 0.25],
  ["LeftForeArm", 0.6, 0.25],
  ["LeftHand", 0.4, 0.25],
];

/** 키 1.2 · 팔 편 폭 0.8 인 몸에 점을 놓는다: [y, z, 뼈 넷, 무게 넷] */
function body(points: [number, number, number[], number[]][]) {
  const all: [number, number, number[], number[]][] = [
    [0, -0.4, [0, 0, 0, 0], [1, 0, 0, 0]],
    [1.2, 0.4, [0, 0, 0, 0], [1, 0, 0, 0]],
    ...points,
  ];
  const places = all.flatMap(([y, z]) => [0, y, z]),
    indices = all.flatMap(([, , b]) => b),
    weights = all.flatMap(([, , , w]) => w),
    geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(places, 3));
  geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(indices, 4));
  geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute(weights, 4));
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshBasicMaterial());
  const bones = BONES.map(([name, y, z]) => {
    const bone = Object.assign(new THREE.Bone(), { name });
    bone.position.set(0, y, z);
    mesh.add(bone);
    return bone;
  });
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  return mesh;
}

function weightsOf(mesh: THREE.SkinnedMesh, i: number) {
  const si = mesh.geometry.attributes.skinIndex,
    sw = mesh.geometry.attributes.skinWeight,
    out: Record<string, number> = {};
  const pairs = [
    [si.getX(i), sw.getX(i)],
    [si.getY(i), sw.getY(i)],
    [si.getZ(i), sw.getZ(i)],
    [si.getW(i), sw.getW(i)],
  ];
  for (const [bone, w] of pairs) {
    const name = BONES[bone][0];
    if (w > 1e-6) out[name] = +((out[name] ?? 0) + w).toFixed(4);
  }
  return out;
}

describe("unbindSkirtFromArms — 소매", () => {
  it("허리 아래로 내려온 소매의 점(팔 뼈대 가까이)은 다리뼈로 넘기지 않는다", () => {
    const mesh = body([[0.45, 0.2, [4, 0, 0, 0], [1, 0, 0, 0]]]);
    unbindSkirtFromArms(mesh);
    expect(weightsOf(mesh, 2)).toEqual({ LeftHand: 1 });
  });

  it("소매에 남은 다리뼈 몫은 그 점의 가장 큰 팔뼈로 돌린다", () => {
    const mesh = body([[0.5, 0.2, [3, 1, 2, 0], [0.5, 0.4, 0.1, 0]]]);
    unbindSkirtFromArms(mesh);
    expect(weightsOf(mesh, 2)).toEqual({ LeftForeArm: 0.9, LeftArm: 0.1 });
  });

  it("팔뼈에 절반도 안 묶인 점(겨드랑이 아래 몸통)은 팔 가까이 있어도 그대로 둔다", () => {
    const mesh = body([[0.5, 0.2, [2, 1, 0, 0], [0.3, 0.7, 0, 0]]]);
    unbindSkirtFromArms(mesh);
    expect(weightsOf(mesh, 2)).toEqual({ LeftArm: 0.3, RightUpLeg: 0.7 });
  });

  it("팔 뼈대에서 먼 치마 자락은 전처럼 팔에서 뗀다", () => {
    const mesh = body([[0.3, 0, [2, 0, 0, 0], [0.6, 0.4, 0, 0]]]);
    unbindSkirtFromArms(mesh);
    expect(weightsOf(mesh, 2)).toEqual({ Hips: 1 });
  });
});
