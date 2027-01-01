import * as THREE from "three";

import type { Rig } from "@/lib/avatar/rig-body";

// 머리카락과 모자를 재는 자: 공 안에 드는지, 앞머리가 눈을 덮는지

/** 여느 앞머리의 끝(머리 뼈에서, 머리 높이에 대한 몫). 이보다 내려온 만큼 고개를 더 든다 */
export const BANGS = 0.39;

/** 머리에 얹은 것의 점 하나(그 메시의 자) */
export interface Edge {
  mesh: THREE.Mesh;
  spot: THREE.Vector3;
}

/** 그 물건을 스물여섯 쪽에서 봤을 때 가장 튀어나온 점들: 어떻게 돌려도 이 점들이 안이면 다 안이다 */
export function edgesOf(worn: THREE.Object3D): Edge[] {
  const found: Edge[] = [],
    spot = new THREE.Vector3();
  worn.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh)) return;
    const points = mesh.geometry.attributes.position;
    for (let way = 0; way < 27; way += 1) {
      const x = (way % 3) - 1,
        y = (((way - (way % 3)) / 3) % 3) - 1,
        z = (way - (way % 9)) / 9 - 1;
      if (!x && !y && !z) continue;
      let most = -Infinity,
        at = 0;
      for (let i = 0; i < points.count; i += 1) {
        spot.fromBufferAttribute(points, i);
        const out = spot.x * x + spot.y * y + spot.z * z;
        if (out <= most) continue;
        most = out;
        at = i;
      }
      spot.fromBufferAttribute(points, at);
      const edge = spot.clone();
      found.push({ mesh, spot: edge });
    }
  });
  return found;
}

/** a 의 1 이 b 에서는 얼마인가 */
export function sizeOf(a: THREE.Object3D, b: THREE.Object3D): number {
  const size = new THREE.Vector3(),
    mine = a.getWorldScale(size).x;
  return mine / b.getWorldScale(size).x;
}

/** 눈 위 앞머리의 끝이 머리 뼈에서 얼마나 높은가(머리 높이에 대한 몫). 지금 자세와 상관없이 잰다 */
export function bangsOf(rig: Rig, hair: THREE.Object3D): number {
  const head = rig.B.Head,
    { w } = rig.R0.Head,
    spot = new THREE.Vector3(),
    size = sizeOf(head, rig.hold);
  let low = BANGS;
  hair.updateWorldMatrix(true, true);
  hair.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh)) return;
    const points = mesh.geometry.attributes.position;
    for (let i = 0; i < points.count; i += 1) {
      spot.fromBufferAttribute(points, i);
      mesh.localToWorld(spot);
      head.worldToLocal(spot);
      spot.applyQuaternion(w).multiplyScalar(size);
      const ahead = (spot.x * rig.faceDir) / rig.hs.x,
        aside = Math.abs(spot.z) / rig.hs.z,
        high = spot.y / rig.hs.y;
      if (ahead > 0.25 && aside < 0.15) low = Math.min(low, high);
    }
  });
  return low;
}
