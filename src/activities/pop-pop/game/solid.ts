import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// 여러 조각을 색칠해 한 덩어리로 붙인다 — 가만히 있는 소품은 덩어리 하나가 드로콜 하나다

/** 조각에 한 가지 색을 칠한다(점마다의 색) */
export function paint<G extends THREE.BufferGeometry>(geometry: G, color: string): G {
  const tone = new THREE.Color(color),
    count = geometry.attributes.position.count,
    size = count * 3,
    colors = new Float32Array(size);
  for (let at = 0; at < size; at += 3) tone.toArray(colors, at);
  const attribute = new THREE.BufferAttribute(colors, 3);
  geometry.setAttribute("color", attribute);
  return geometry;
}

/** 조각을 옮기고 돌려 놓는다(돌림은 x·y·z 순) */
export function put<G extends THREE.BufferGeometry>(
  geometry: G,
  at: readonly [number, number, number],
  turn: readonly [number, number, number] = [0, 0, 0],
): G {
  const euler = new THREE.Euler(turn[0], turn[1], turn[2]),
    spin = new THREE.Quaternion().setFromEuler(euler),
    place = new THREE.Vector3(at[0], at[1], at[2]),
    size = new THREE.Vector3(1, 1, 1);
  const matrix = new THREE.Matrix4().compose(place, spin, size);
  geometry.applyMatrix4(matrix);
  return geometry;
}

/** 조각 하나: 색을 칠해 제자리에 놓는다 */
export function piece<G extends THREE.BufferGeometry>(
  geometry: G,
  color: string,
  at: readonly [number, number, number],
  turn: readonly [number, number, number] = [0, 0, 0],
): G {
  const placed = put(geometry, at, turn);
  return paint(placed, color);
}

/** 네모난 조각 하나(size: 가로·높이·깊이) */
export function block(
  size: readonly [number, number, number],
  color: string,
  at: readonly [number, number, number],
  turn: readonly [number, number, number] = [0, 0, 0],
): THREE.BoxGeometry {
  const box = new THREE.BoxGeometry(size[0], size[1], size[2]);
  return piece(box, color, at, turn);
}

/** 색칠한 조각들을 한 덩어리의 매끈한 장난감으로 붙인다(조각은 버린다) */
export function weld(pieces: THREE.BufferGeometry[], roughness = 0.6): THREE.Mesh {
  const flat = pieces.map((piece) => {
    const loose = piece.index ? piece.toNonIndexed() : piece;
    loose.deleteAttribute("uv");
    return loose;
  });
  const merged = mergeGeometries(flat);
  for (const piece of pieces) piece.dispose();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness });
  const mesh = new THREE.Mesh(merged, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** 덩어리와 그 아래의 조각·재질을 버린다 */
export function scrap(root: THREE.Object3D) {
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.geometry.dispose();
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of materials) {
      material.map?.dispose();
      material.dispose();
    }
  });
  root.removeFromParent();
}
