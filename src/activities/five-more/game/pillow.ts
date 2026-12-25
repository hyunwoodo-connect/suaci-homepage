import * as THREE from "three";

import { swing } from "./curve";

/** 베개: 가운데가 볼록하고 네 귀퉁이가 뾰족하게 집힌 자루 */
export function pillowGeometry(width: number, depth: number, height: number): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(1, 40, 24);
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    const angle = Math.atan2(z, x),
      c = Math.cos(angle),
      s = Math.sin(angle);
    // 동그라미를 네모에 가깝게 편다
    const wide = Math.abs(c),
      deep = Math.abs(s),
      sum = Math.pow(wide, 5) + Math.pow(deep, 5),
      square = Math.pow(sum, -0.2);
    const corner = swing(angle, 2),
      pinch = 0.94 + 0.06 * Math.abs(corner);
    const flat = Math.hypot(x, z) * square * pinch;
    const thin = Math.abs(y),
      puffed = Math.sign(y) * Math.pow(thin, 0.8);
    const px = (c * flat * width) / 2,
      py = (puffed * height) / 2,
      pz = (s * flat * depth) / 2;
    position.setXYZ(i, px, py, pz);
  }
  geometry.computeVertexNormals();
  return geometry;
}
