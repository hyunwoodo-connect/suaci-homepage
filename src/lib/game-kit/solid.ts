import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// 조각들을 색까지 구워 한 덩이로 붙인다 — 가구를 조각조각 그리면 드로콜이 수백이 된다.
// 모든 덩이는 장난감 같은 광택의 재질 하나(toyMaterial)를 같이 쓴다

/** 조각을 놓는 자리 */
export interface Place {
  at?: readonly [number, number, number];
  turn?: readonly [number, number, number];
  size?: readonly [number, number, number];
}

/** 조각을 얼마나 곱게 깎나 — 크게 보이는 게임은 곱게, 많이 놓는 게임은 성기게 */
export interface Cut {
  /** 둥근 모서리의 칸 수와, 따로 적지 않은 상자의 모서리 반지름(m) */
  corner: number;
  radius: number;
  /** 원기둥의 옆면 수 */
  sides: number;
  /** 공의 가로·세로 칸 수 */
  ball: readonly [number, number];
}

const PLAIN: Cut = { corner: 1, radius: 0.03, sides: 20, ball: [16, 10] };

/** 한 덩이로 구운 장난감 메시 */
export type Lump = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

/** 색 있는 조각을 모으는 그릇. 깎는 결이 다른 게임은 물려받아 제 Cut 을 준다 */
export class Solid {
  private readonly parts: THREE.BufferGeometry[] = [];

  constructor(private readonly cut: Cut = PLAIN) {}

  /** 조각 하나를 그 색으로 그 자리에 붙인다(geometry 는 가져간다) */
  add(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, place: Place = {}): this {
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
  box(
    size: readonly [number, number, number],
    color: THREE.ColorRepresentation,
    place: Place = {},
    radius = this.cut.radius,
  ) {
    const [width, height, depth] = size;
    const geometry = new RoundedBoxGeometry(width, height, depth, this.cut.corner, radius);
    return this.add(geometry, color, place);
  }

  /** 원기둥(위·아래 반지름이 다르면 원뿔대) */
  tube(
    top: number,
    bottom: number,
    height: number,
    color: THREE.ColorRepresentation,
    place: Place = {},
  ) {
    const geometry = new THREE.CylinderGeometry(top, bottom, height, this.cut.sides);
    return this.add(geometry, color, place);
  }

  /** 공 */
  ball(radius: number, color: THREE.ColorRepresentation, place: Place = {}) {
    const geometry = new THREE.SphereGeometry(radius, ...this.cut.ball);
    return this.add(geometry, color, place);
  }

  /** 고리 */
  ring(radius: number, thick: number, color: THREE.ColorRepresentation, place: Place = {}) {
    const geometry = new THREE.TorusGeometry(radius, thick, 8, 32);
    return this.add(geometry, color, place);
  }

  /** 한 덩이로 붙인다(조각은 치운다) */
  build(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.parts);
    for (const part of this.parts) part.dispose();
    this.parts.length = 0;
    return merged;
  }

  /** 한 덩이로 붙여 메시로 만든다. isShadowed 가 아니면 그림자를 드리우지 않는다 */
  mesh<M extends THREE.Material>(
    material: M,
    isShadowed = true,
  ): THREE.Mesh<THREE.BufferGeometry, M> {
    const merged = this.build(),
      mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = isShadowed;
    mesh.receiveShadow = true;
    return mesh;
  }
}

/** 장난감 같은 광택의 재질: 색은 조각마다 구워져 있다. gloss: 방의 반사를 받는 정도 */
export function toyMaterial(roughness = 0.42, gloss = 0.45): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness });
  // 방의 반사를 다 받으면 밝은 색이 하얗게 날아간다
  material.envMapIntensity = gloss;
  return material;
}

/** 그림을 그려 텍스처로 만든다 */
export function drawTexture(
  width: number,
  height: number,
  draw: (pen: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const pad = document.createElement("canvas");
  pad.width = width;
  pad.height = height;
  const pen = pad.getContext("2d");
  if (pen) draw(pen);
  const map = new THREE.CanvasTexture(pad);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
