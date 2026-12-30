import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// 조각들을 색까지 구워 한 덩이로 붙인다 — 소품을 조각조각 그리면 드로콜이 수백이 된다

/** 조각을 놓는 자리 */
export interface Place {
  at?: readonly [number, number, number];
  turn?: readonly [number, number, number];
  size?: readonly [number, number, number];
}

/** 한 덩이로 구운 메시 */
export type Lump = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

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
    const length = flat.attributes.position.count * 3,
      colors = new Float32Array(length);
    for (let i = 0; i < length; i += 3) colors.set([r, g, b], i);
    const attribute = new THREE.BufferAttribute(colors, 3);
    flat.setAttribute("color", attribute);
    this.parts.push(flat);
    return this;
  }

  /** 모서리가 둥근 상자 */
  box(size: readonly [number, number, number], color: string, place: Place = {}, radius = 0.06) {
    const [width, height, depth] = size;
    const geometry = new RoundedBoxGeometry(width, height, depth, 2, radius);
    return this.add(geometry, color, place);
  }

  /** 원기둥(위·아래 반지름이 다르면 원뿔대) */
  tube(top: number, bottom: number, height: number, color: string, place: Place = {}) {
    const geometry = new THREE.CylinderGeometry(top, bottom, height, 20);
    return this.add(geometry, color, place);
  }

  /** 공 */
  ball(radius: number, color: string, place: Place = {}) {
    const geometry = new THREE.SphereGeometry(radius, 14, 10);
    return this.add(geometry, color, place);
  }

  /** 뿔 */
  cone(radius: number, height: number, color: string, place: Place = {}) {
    const geometry = new THREE.ConeGeometry(radius, height, 12);
    return this.add(geometry, color, place);
  }

  /** 한 덩이로 붙여 메시로 만든다. isShadowed 가 아니면 그림자를 드리우지 않는다 */
  mesh(material: THREE.MeshStandardMaterial, isShadowed = true): Lump {
    const merged = mergeGeometries(this.parts);
    for (const part of this.parts) part.dispose();
    this.parts.length = 0;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = isShadowed;
    mesh.receiveShadow = true;
    return mesh;
  }
}

/** 장난감 같은 광택의 재질: 색은 조각마다 구워져 있다 */
export function toyMaterial(roughness = 0.45): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness });
  // 방의 반사를 다 받으면 밝은 색이 하얗게 날아간다
  material.envMapIntensity = 0.4;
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
  return map;
}

/** 글자판(256)에 테까지 다 들어가는 글자 폭 */
const WORD_WIDTH = 226;

/** 글자 한 마디를 그린 가로로 긴(2:1) 텍스처(둥근 굵은 글씨에 짙은 테) */
export function wordTexture(text: string, fill: string, edge: string): THREE.CanvasTexture {
  return drawTexture(256, 128, (pen) => {
    pen.font = "900 84px system-ui, sans-serif";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.lineJoin = "round";
    pen.lineWidth = 14;
    pen.strokeStyle = edge;
    pen.strokeText(text, 128, 68, WORD_WIDTH);
    pen.fillStyle = fill;
    pen.fillText(text, 128, 68, WORD_WIDTH);
  });
}
