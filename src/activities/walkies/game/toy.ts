import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// 장난감 짓기: 둥근 조각들을 색칠해 한 덩어리로 붙인다. 한 덩어리라 같은 것을 몇 개 세워도 한 번에 그린다

/** 이보다 작게 깎을 모서리는 깎지 않는다(m) */
const ROUND_FROM = 0.035;

type Triple = readonly [number, number, number];

/** 조각을 놓는 법: 자리·돌림(라디안)·크기 */
export interface Placing {
  at?: Triple;
  turn?: Triple;
  size?: Triple | number;
}

/** 색 하나, 또는 [아래, 위] 로 번지는 두 색 */
export type Paint = string | readonly [string, string];

/** 장난감 하나를 짓는 손 */
export class Toy {
  private readonly parts: THREE.BufferGeometry[] = [];

  /** 모서리가 둥근 상자 */
  box(size: Triple, paint: Paint, placing: Placing = {}, radius = 0): this {
    const [w, h, d] = size;
    const thinnest = Math.min(w, h, d) * 0.49,
      round = Math.min(radius, thinnest);
    // 작은 조각은 모서리를 깎아도 보이지 않는다 — 세모 수만 아홉 배가 된다
    const isPlain = round < ROUND_FROM;
    const shape = isPlain
      ? new THREE.BoxGeometry(w, h, d)
      : new RoundedBoxGeometry(w, h, d, 1, round);
    return this.add(shape, paint, placing);
  }

  /** 공 */
  ball(radius: number, paint: Paint, placing: Placing = {}, detail = 10): this {
    const wanted = detail * 0.7,
      rings = Math.round(wanted);
    const shape = new THREE.SphereGeometry(radius, detail, rings);
    return this.add(shape, paint, placing);
  }

  /** 원기둥(위·아래 반지름) */
  tube(
    top: number,
    bottom: number,
    height: number,
    paint: Paint,
    placing: Placing = {},
    sides = 10,
  ): this {
    const shape = new THREE.CylinderGeometry(top, bottom, height, sides);
    return this.add(shape, paint, placing);
  }

  /** 알약 */
  pill(radius: number, length: number, paint: Paint, placing: Placing = {}): this {
    const shape = new THREE.CapsuleGeometry(radius, length, 2, 8);
    return this.add(shape, paint, placing);
  }

  /** 고리(arc: 얼마나 도나) */
  ring(
    radius: number,
    thick: number,
    paint: Paint,
    placing: Placing = {},
    arc = Math.PI * 2,
  ): this {
    const wanted = arc * 2.4,
      turns = Math.ceil(wanted);
    const shape = new THREE.TorusGeometry(radius, thick, 5, turns, arc);
    return this.add(shape, paint, placing);
  }

  /** 아무 도형 */
  add(source: THREE.BufferGeometry, paint: Paint, { at, turn, size }: Placing): this {
    const shape = source.index ? source.toNonIndexed() : source;
    if (shape !== source) source.dispose();
    shape.deleteAttribute("uv");
    if (typeof size === "number") shape.scale(size, size, size);
    else if (size) shape.scale(size[0], size[1], size[2]);
    if (turn) {
      const euler = new THREE.Euler(turn[0], turn[1], turn[2]);
      const spin = new THREE.Matrix4().makeRotationFromEuler(euler);
      shape.applyMatrix4(spin);
    }
    if (at) shape.translate(at[0], at[1], at[2]);
    colorIn(shape, paint);
    this.parts.push(shape);
    return this;
  }

  /** 붙여서 한 덩어리로 */
  build(): THREE.BufferGeometry {
    const whole = mergeGeometries(this.parts);
    for (const part of this.parts) part.dispose();
    this.parts.length = 0;
    return whole;
  }
}

/* ─── 내부 ─────────────────────────── */

function colorIn(shape: THREE.BufferGeometry, paint: Paint) {
  const [low, high] = typeof paint === "string" ? [paint, paint] : paint;
  const from = new THREE.Color(low),
    to = new THREE.Color(high),
    mixed = new THREE.Color();
  shape.computeBoundingBox();
  const box = shape.boundingBox ?? new THREE.Box3();
  const height = box.max.y - box.min.y || 1;
  const { position } = shape.attributes;
  const length = position.count * 3,
    colors = new Float32Array(length);
  for (let i = 0; i < position.count; i += 1) {
    const ratio = (position.getY(i) - box.min.y) / height;
    mixed.lerpColors(from, to, ratio);
    const start = i * 3;
    mixed.toArray(colors, start);
  }
  const attribute = new THREE.BufferAttribute(colors, 3);
  shape.setAttribute("color", attribute);
}
