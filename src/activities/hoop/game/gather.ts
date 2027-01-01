import * as THREE from "three";

// 허리까지 늘어진 머리(양 갈래·긴 머리)는 도는 후프를 뚫는다. 어깨 아래로 늘어진 몫만 눌러, 끝이 후프 위에서 멎게 한다

/** hair 의 점 가운데 from 높이 아래를 눌러 가장 낮은 끝을 to 로 올린다(세계 높이, m). 이미 짧으면 그대로 둔다 */
export function gatherHair(hair: THREE.Object3D, from: number, to: number) {
  hair.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(hair, true),
    lowest = box.min.y;
  if (lowest >= to || from <= to) return;
  const kept = (from - to) / (from - lowest),
    at = new THREE.Vector3();
  hair.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const toLocal = node.matrixWorld.clone().invert(),
      whole = node.geometry as THREE.BufferGeometry,
      // 모델은 다른 아바타와 나눠 쓴다 — 이 판의 머리만 고친다
      short = whole.clone(),
      { position } = short.attributes;
    for (let i = 0; i < position.count; i += 1) {
      at.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld);
      if (at.y >= from) continue;
      at.y = from - (from - at.y) * kept;
      at.applyMatrix4(toLocal);
      position.setXYZ(i, at.x, at.y, at.z);
    }
    short.computeBoundingSphere();
    node.geometry = short;
  });
}
