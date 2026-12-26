import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// 여러 조각을 점마다 색을 입혀 한 덩어리로 합친다 — 알림도 방도 한 번에 그린다

/** 셋 한 벌(자리·돌림·크기) */
export type Triple = readonly [number, number, number];

/** 조각 하나를 놓는 법: 자리·돌림(라디안)·크기 */
export interface Placement {
  at?: Triple;
  turn?: Triple;
  size?: Triple;
}

/** 조각에 색을 입히고 제자리에 놓는다(합치려면 모든 조각의 속성이 같아야 해서 uv 는 뗀다) */
export function part(source: THREE.BufferGeometry, color: string, placement: Placement = {}) {
  const geometry = source.index ? source.toNonIndexed() : source;
  if (geometry !== source) source.dispose();
  geometry.deleteAttribute("uv");
  const { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1] } = placement;
  const euler = new THREE.Euler(...turn),
    spin = new THREE.Quaternion().setFromEuler(euler),
    position = new THREE.Vector3(...at),
    scale = new THREE.Vector3(...size);
  const matrix = new THREE.Matrix4().compose(position, spin, scale);
  geometry.applyMatrix4(matrix);
  const { count } = geometry.attributes.position;
  const { r, g, b } = new THREE.Color(color);
  const length = count * 3;
  const colors = new Float32Array(length);
  for (let at = 0; at < length; at += 3) colors.set([r, g, b], at);
  const paint = new THREE.BufferAttribute(colors, 3);
  geometry.setAttribute("color", paint);
  return geometry;
}

/** 조각들을 한 덩어리로 합친다 */
export function join(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const whole = mergeGeometries(parts);
  for (const piece of parts) piece.dispose();
  whole.computeBoundingSphere();
  return whole;
}
