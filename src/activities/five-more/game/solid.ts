import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// 조각들을 색까지 구워 한 덩이로 붙인다 — 가구와 알람을 조각조각 그리면 드로콜이 수백이 된다

/** 조각을 놓는 자리 */
interface Place {
  at?: readonly [number, number, number];
  turn?: readonly [number, number, number];
  size?: readonly [number, number, number];
}

/** 색 있는 조각을 모으는 그릇 */
export class Solid {
  private readonly parts: THREE.BufferGeometry[] = [];

  /** 조각 하나를 그 색으로 그 자리에 붙인다(geometry 는 가져간다) */
  add(geometry: THREE.BufferGeometry, color: string, place: Place = {}): this {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (flat !== geometry) geometry.dispose();
    for (const name of Object.keys(flat.attributes))
      if (name !== "position" && name !== "normal") flat.deleteAttribute(name);
    const { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1] } = place;
    const spot = new THREE.Object3D();
    spot.position.set(...at);
    spot.rotation.set(...turn);
    spot.scale.set(...size);
    spot.updateMatrix();
    flat.applyMatrix4(spot.matrix);
    const { r, g, b } = new THREE.Color(color);
    const size3 = flat.attributes.position.count * 3,
      colors = new Float32Array(size3);
    for (let i = 0; i < size3; i += 3) colors.set([r, g, b], i);
    const attribute = new THREE.BufferAttribute(colors, 3);
    flat.setAttribute("color", attribute);
    this.parts.push(flat);
    return this;
  }

  /** 모서리가 둥근 상자 */
  box(size: readonly [number, number, number], color: string, place: Place = {}, radius = 0.03) {
    const [width, height, depth] = size;
    const geometry = new RoundedBoxGeometry(width, height, depth, 3, radius);
    return this.add(geometry, color, place);
  }

  /** 한 덩이로 붙인다 */
  build(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.parts);
    for (const part of this.parts) part.dispose();
    this.parts.length = 0;
    return merged;
  }
}

/** 옆선(반지름, 높이)을 돌려 만든 그릇 모양 */
export function lathe(line: readonly (readonly [number, number])[], segments = 28) {
  const points = line.map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(points, segments);
}
