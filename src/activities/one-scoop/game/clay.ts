import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// 여러 덩어리를 한 메시로 뭉친다: 덩어리마다 색만 점에 칠하고 재질은 하나 — 소품이 많아도 한 번에 그린다

/** 덩어리를 놓는 법 */
export interface Lump {
  color: THREE.ColorRepresentation;
  at?: readonly [number, number, number];
  turn?: readonly [number, number, number];
  scale?: readonly [number, number, number] | number;
  /** 촉촉함(0 = 보통, 1 = 시럽처럼 번쩍) */
  gloss?: number;
}

/** 모양마다 받는 치수 */
type Sizes<Shape extends abstract new (...args: never) => unknown> = ConstructorParameters<Shape>;

/** 덩어리를 모아 한 모양으로 */
export class Clay {
  private readonly parts: THREE.BufferGeometry[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly tint = new THREE.Color();

  /** 덩어리 하나를 더한다(받은 모양은 여기서 치운다) */
  add(shape: THREE.BufferGeometry, lump: Lump): this {
    const { at = [0, 0, 0], turn = [0, 0, 0], scale = 1, gloss = 0 } = lump;
    this.dummy.position.set(...at);
    this.dummy.rotation.set(...turn);
    if (typeof scale === "number") this.dummy.scale.setScalar(scale);
    else this.dummy.scale.set(...scale);
    this.dummy.updateMatrix();
    return this.place(shape, this.dummy.matrix, lump.color, gloss);
  }

  // 자주 쓰는 모양: 치수는 three 의 같은 모양과 순서가 같다

  /** 상자(가로·세로·깊이) */
  box(size: Sizes<typeof THREE.BoxGeometry>, lump: Lump): this {
    const shape = new THREE.BoxGeometry(...size);
    return this.add(shape, lump);
  }

  /** 공(반지름·칸 수) */
  ball(size: Sizes<typeof THREE.SphereGeometry>, lump: Lump): this {
    const shape = new THREE.SphereGeometry(...size);
    return this.add(shape, lump);
  }

  /** 기둥(위·아래 반지름·높이·칸 수) */
  rod(size: Sizes<typeof THREE.CylinderGeometry>, lump: Lump): this {
    const shape = new THREE.CylinderGeometry(...size);
    return this.add(shape, lump);
  }

  /** 알약(반지름·길이·칸 수) */
  pill(size: Sizes<typeof THREE.CapsuleGeometry>, lump: Lump): this {
    const shape = new THREE.CapsuleGeometry(...size);
    return this.add(shape, lump);
  }

  /** 고리(반지름·굵기·칸 수) */
  ring(size: Sizes<typeof THREE.TorusGeometry>, lump: Lump): this {
    const shape = new THREE.TorusGeometry(...size);
    return this.add(shape, lump);
  }

  /** 고깔(반지름·높이·칸 수) */
  spike(size: Sizes<typeof THREE.ConeGeometry>, lump: Lump): this {
    const shape = new THREE.ConeGeometry(...size);
    return this.add(shape, lump);
  }

  /** 행렬로 놓는다 */
  place(
    shape: THREE.BufferGeometry,
    matrix: THREE.Matrix4,
    color: THREE.ColorRepresentation,
    gloss = 0,
  ): this {
    const part = shape.index ? shape.toNonIndexed() : shape.clone();
    shape.dispose();
    part.applyMatrix4(matrix);
    this.tint.set(color);
    const { count } = part.attributes.position;
    const room = count * 3;
    const colors = new Float32Array(room),
      wet = new Float32Array(count).fill(gloss);
    for (let at = 0; at < room; at += 3) this.tint.toArray(colors, at);
    setFloats(part, "color", colors, 3);
    setFloats(part, "aGloss", wet, 1);
    return this.push(part);
  }

  /** 이미 색을 칠한 모양을 그대로 더한다 */
  push(part: THREE.BufferGeometry): this {
    const flat = part.index ? part.toNonIndexed() : part;
    if (flat !== part) part.dispose();
    this.parts.push(flat);
    return this;
  }

  /** 뭉친다 */
  build(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.parts);
    for (const part of this.parts) part.dispose();
    return merged;
  }
}

/** 뭉친 소품의 재질: 매끈한 장난감 */
export function clayMaterial(roughness = 0.6): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness });
  material.envMapIntensity = 0.45;
  return material;
}

/** 점마다의 값을 모양에 단다. size: 점 하나에 몇 개씩 */
export function setFloats(
  shape: THREE.BufferGeometry,
  name: string,
  values: Float32Array,
  size: number,
) {
  const attribute = new THREE.BufferAttribute(values, size);
  shape.setAttribute(name, attribute);
}

/** 뭉친 모양(또는 그것을 빚는 함수)을 그림자까지 켜서 메시로 */
export function clayMesh(clay: Clay | (() => Clay), material: THREE.Material): THREE.Mesh {
  const shape = clay instanceof Clay ? clay.build() : clay().build();
  const mesh = new THREE.Mesh(shape, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
