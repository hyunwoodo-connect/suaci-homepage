import * as THREE from "three";

import type { WorldUniforms } from "./bend";
import { bend } from "./bend";

/** 매끈한 장난감 재질(색은 점마다 칠해 둔 것을 쓴다) */
export function toyMaterial(world: WorldUniforms): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.42,
    metalness: 0,
    envMapIntensity: 0.4,
  });
  return bend(material, world, { key: "toy" });
}
