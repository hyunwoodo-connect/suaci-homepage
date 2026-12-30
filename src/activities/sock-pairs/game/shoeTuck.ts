import * as THREE from "three";

import type { Rig } from "@/lib/avatar/rig-body";

// 덧신은 양말 속의 신발을 오므린다. 신발은 몸 색칠의 일부라 숨길 수 없고, 발목이 꺾이면 뒤축이 정강이를 따라가 덧신 밖으로 삐져나온다.
// 그래서 양말을 신고 있는 동안만 신발의 점들을 발목 쪽으로 당겨 덧신 안에 넉넉히 들게 한다

/** 발뼈에 이만큼 붙은 점부터 오므리고(FROM), 이만큼 붙은 점은 다 오므린다(FULL). 발목은 그대로라 다리와 이어진다 */
const FROM = 0.2,
  FULL = 0.65;
/** 다 오므린 점이 발목 쪽으로 가는 비(0..1) */
const SHRINK = 0.42;

interface Part {
  position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
  vertices: number[];
  /** 신발 그대로의 자리와 오므린 자리 */
  plain: [number, number, number][];
  tucked: [number, number, number][];
}

/** 한쪽 신발 */
export class ShoeTuck {
  private readonly parts: Part[];
  private isTucked = false;

  constructor(rig: Rig, bone: THREE.Bone) {
    const family = new Set<THREE.Object3D>();
    bone.traverse((each) => family.add(each));
    this.parts = rig.skins.map((mesh) => partOf(mesh, bone, family));
  }

  /** 오므리거나 되돌린다 */
  set(isTucked: boolean) {
    if (isTucked === this.isTucked) return;
    this.isTucked = isTucked;
    for (const { position, vertices, plain, tucked } of this.parts) {
      const spots = isTucked ? tucked : plain;
      for (const [k, vertex] of vertices.entries()) {
        const [x, y, z] = spots[k];
        position.setXYZ(vertex, x, y, z);
      }
      position.needsUpdate = true;
    }
  }
}

/* ─── 내부 ─────────────────────────── */

function partOf(mesh: THREE.SkinnedMesh, bone: THREE.Bone, family: Set<THREE.Object3D>): Part {
  const { skinIndex, skinWeight, position } = mesh.geometry.attributes,
    part: Part = { position, vertices: [], plain: [], tucked: [] },
    { bones, boneInverses } = mesh.skeleton,
    ankleIndex = bones.indexOf(bone);
  if (ankleIndex < 0 || !skinIndex || !skinWeight) return part;
  // 묶을 때의 발목 자리(점들과 같은 틀)
  const bound = boneInverses[ankleIndex].clone().invert(),
    unbind = mesh.bindMatrix.clone().invert(),
    ankle = new THREE.Vector3().setFromMatrixPosition(bound).applyMatrix4(unbind),
    isFoot = bones.map((each) => family.has(each)),
    at = new THREE.Vector3();
  const owners = skinIndex.array,
    shares = skinWeight.array;
  for (let i = 0; i < position.count; i += 1) {
    let weight = 0;
    for (let slot = 0; slot < 4; slot += 1) {
      const index = owners[i * 4 + slot];
      if (isFoot[index]) weight += shares[i * 4 + slot];
    }
    if (weight <= FROM) continue;
    const drawn = THREE.MathUtils.smoothstep(weight, FROM, FULL) * SHRINK;
    at.fromBufferAttribute(position, i);
    part.vertices.push(i);
    part.plain.push([at.x, at.y, at.z]);
    at.lerp(ankle, drawn);
    part.tucked.push([at.x, at.y, at.z]);
  }
  return part;
}
