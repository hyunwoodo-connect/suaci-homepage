import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// 조각들을 색까지 구워 한 덩이로 붙인다 — 물건과 통을 조각조각 그리면 드로콜이 수백이 된다

/** 조각을 놓는 자리 */
export interface Place {
  at?: readonly [number, number, number];
  turn?: readonly [number, number, number];
  size?: readonly [number, number, number];
}

/** 색 있는 조각을 모으는 그릇 */
export class Solid {
  private readonly parts: THREE.BufferGeometry[] = [];

  /** 조각 하나를 그 색으로 그 자리에 붙인다(geometry 는 가져간다) */
  add(geometry: THREE.BufferGeometry, color: number, place: Place = {}): this {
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
    const length = flat.attributes.position.count * 3,
      colors = new Float32Array(length);
    for (let i = 0; i < length; i += 3) colors.set([r, g, b], i);
    const attribute = new THREE.BufferAttribute(colors, 3);
    flat.setAttribute("color", attribute);
    this.parts.push(flat);
    return this;
  }

  /** 모서리가 둥근 상자 */
  box(size: readonly [number, number, number], color: number, place: Place = {}, radius = 0.03) {
    const [width, height, depth] = size;
    const geometry = new RoundedBoxGeometry(width, height, depth, 3, radius);
    return this.add(geometry, color, place);
  }

  /** 옆선(반지름, 높이)을 돌려 만든 모양 */
  turned(line: readonly (readonly [number, number])[], color: number, place: Place = {}) {
    const points = line.map(([x, y]) => new THREE.Vector2(x, y));
    const geometry = new THREE.LatheGeometry(points, 24);
    return this.add(geometry, color, place);
  }

  /** 원기둥(위 반지름, 아래 반지름, 높이) */
  tube(top: number, bottom: number, height: number, color: number, place: Place = {}) {
    const geometry = new THREE.CylinderGeometry(top, bottom, height, 24);
    return this.add(geometry, color, place);
  }

  /** 공 */
  ball(radius: number, color: number, place: Place = {}) {
    const geometry = new THREE.SphereGeometry(radius, 20, 14);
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

/** 구운 색을 그대로 쓰는 반들거리는 장난감 재질 */
export function toyMaterial(roughness = 0.4): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness });
  material.envMapIntensity = 0.55;
  return material;
}
