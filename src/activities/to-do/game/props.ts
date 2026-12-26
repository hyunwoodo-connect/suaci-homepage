import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { PROP_DARK, PROP_LEAF, PROP_LIGHT, PROP_WARM, PROP_YELLOW, WALL } from "./palette";

// 넓은 화면의 양옆에 보이는 야근하는 방: 창밖의 달, 미친 듯이 도는 시계, 책상과 모니터, 선반과 화분, 넘치는 휴지통.
// 폰 세로 화면에서는 틀 밖이라 보이지 않는다. 시곗바늘을 뺀 모두를 한 덩어리로 그린다

const QUARTER = Math.PI / 2;
/** 시계의 자리(m) */
const CLOCK_X = -4.5,
  CLOCK_Y = 5.5;

interface Heap {
  count: number;
  size: readonly number[];
  at: readonly number[];
  slip: number;
  odd?: string;
}

/** 방 안의 소품 */
export class Props {
  readonly root = new THREE.Group();
  private readonly solid: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly hands: THREE.Mesh[] = [];
  private readonly handShape = new THREE.BoxGeometry(0.06, 0.4, 0.03);
  private readonly ink = new THREE.MeshStandardMaterial({ color: PROP_DARK, roughness: 0.6 });

  constructor() {
    const parts: THREE.BufferGeometry[] = [];
    const add = (shape: THREE.BufferGeometry, color: string, at: readonly number[]) => {
      const tint = new THREE.Color(color),
        count = shape.attributes.position.count,
        size = count * 3,
        colors = new Float32Array(size);
      for (let i = 0; i < size; i += 3) tint.toArray(colors, i);
      const paint = new THREE.BufferAttribute(colors, 3);
      shape.setAttribute("color", paint);
      shape.translate(at[0], at[1], at[2]);
      parts.push(shape);
    };
    const box = (size: readonly number[], color: string, at: readonly number[]) => {
      const shape = new THREE.BoxGeometry(size[0], size[1], size[2]);
      add(shape, color, at);
    };
    const disc = (r: number, deep: number, color: string, at: readonly number[]) => {
      const shape = new THREE.CylinderGeometry(r, r, deep, 28);
      shape.rotateX(QUARTER);
      add(shape, color, at);
    };
    const ball = (r: number, color: string, at: readonly number[]) => {
      const shape = new THREE.SphereGeometry(r, 14, 10);
      add(shape, color, at);
    };

    // 삐뚤빼뚤 쌓인 더미: 몇 장에 하나는 색이 다르다
    const pile = (heap: Heap) => {
      const [wide, tall, deep] = heap.size,
        [x, y, z] = heap.at;
      for (let i = 0; i < heap.count; i += 1) {
        const wobble = i * 2.4,
          off = Math.sin(wobble) * heap.slip,
          color = i % 3 === 1 ? (heap.odd ?? PROP_YELLOW) : PROP_LIGHT,
          at = [x + off, y + tall * (i + 0.5), z];
        box([wide, tall, deep], color, at);
      }
    };

    // ---- 왼쪽: 시계, 밤 창문, 책상 ----
    disc(0.62, 0.08, PROP_DARK, [CLOCK_X, CLOCK_Y, 0.04]);
    disc(0.53, 0.1, PROP_LIGHT, [CLOCK_X, CLOCK_Y, 0.05]);
    box([2.1, 2.5, 0.1], PROP_LIGHT, [-7.3, 4.9, 0.03]);
    box([1.86, 2.26, 0.1], PROP_DARK, [-7.3, 4.9, 0.05]);
    disc(0.3, 0.1, PROP_YELLOW, [-6.85, 5.5, 0.06]);
    box([0.07, 2.26, 0.12], PROP_LIGHT, [-7.3, 4.9, 0.06]);
    for (const [x, y] of [
      [-7.9, 4.2],
      [-7.6, 4.5],
      [-7.9, 4.8],
      [-6.9, 4.25],
      [-6.65, 4.6],
    ])
      box([0.16, 0.12, 0.1], PROP_YELLOW, [x, y, 0.06]);
    box([2.7, 0.12, 1.1], PROP_LIGHT, [-5.4, 1.5, 0.75]);
    for (const x of [-6.6, -4.2]) box([0.12, 1.5, 0.9], PROP_LIGHT, [x, 0.75, 0.75]);
    box([1.15, 0.78, 0.08], PROP_DARK, [-5.6, 2.3, 0.6]);
    box([1.0, 0.63, 0.08], "#9fe9ff", [-5.6, 2.3, 0.62]);
    box([0.12, 0.36, 0.08], PROP_DARK, [-5.6, 1.74, 0.58]);
    box([0.5, 0.05, 0.3], PROP_DARK, [-5.6, 1.58, 0.62]);
    // 책상 위에 쌓인 컵과 서류
    pile({ count: 4, size: [0.2, 0.165, 0.2], at: [-4.5, 1.56, 0.8], slip: 0.03, odd: PROP_WARM });
    pile({ count: 7, size: [0.44, 0.045, 0.44], at: [-6.3, 1.56, 0.8], slip: 0.05 });

    // ---- 오른쪽: 선반과 화분, 서랍장과 종이 더미, 넘치는 휴지통 ----
    box([2.4, 0.1, 0.5], PROP_LIGHT, [5.4, 4.5, 0.25]);
    const books: readonly (readonly [number, number, string])[] = [
      [0.16, 0.62, PROP_WARM],
      [0.12, 0.5, PROP_YELLOW],
      [0.18, 0.7, PROP_LIGHT],
      [0.13, 0.56, PROP_LEAF],
      [0.16, 0.66, PROP_WARM],
    ];
    let shelfX = 4.45;
    for (const [wide, tall, color] of books) {
      const x = shelfX + wide / 2,
        y = 4.55 + tall / 2;
      box([wide, tall, 0.36], color, [x, y, 0.25]);
      shelfX += wide + 0.015;
    }
    disc(0.2, 0.3, PROP_WARM, [6.15, 4.7, 0.25]);
    for (const [x, y, r] of [
      [6.15, 5.15, 0.3],
      [5.93, 5.02, 0.2],
      [6.37, 5.05, 0.22],
      [6.2, 5.42, 0.18],
    ])
      ball(r, PROP_LEAF, [x, y, 0.27]);
    box([1.3, 1.9, 0.9], PROP_LIGHT, [5.0, 0.95, 0.6]);
    for (const y of [0.45, 1.05, 1.62]) {
      const seam = y + 0.2;
      box([1.1, 0.03, 0.03], PROP_DARK, [5.0, seam, 1.06]);
      box([0.3, 0.06, 0.05], PROP_DARK, [5.0, y, 1.07]);
    }
    pile({ count: 12, size: [0.5, 0.05, 0.5], at: [5.0, 1.9, 0.6], slip: 0.07 });
    const bin = new THREE.CylinderGeometry(0.34, 0.26, 0.7, 20, 1, true);
    add(bin, PROP_WARM, [6.7, 0.35, 1]);
    for (const [x, y, z] of [
      [6.62, 0.72, 1],
      [6.82, 0.76, 0.95],
      [6.7, 0.9, 1.05],
      [7.25, 0.11, 1.2],
      [6.2, 0.11, 1.4],
      [7.5, 0.11, 0.7],
    ])
      ball(0.13, PROP_LIGHT, [x, y, z]);

    const merged = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
    paint.side = THREE.DoubleSide;
    this.solid = new THREE.Mesh(merged, paint);
    this.solid.castShadow = true;
    this.solid.receiveShadow = true;
    this.root.add(this.solid);
    for (const long of [1, 0.7]) {
      const hand = new THREE.Mesh(this.handShape, this.ink);
      hand.position.set(CLOCK_X, CLOCK_Y, 0.12);
      hand.scale.y = long;
      this.hands.push(hand);
      this.root.add(hand);
    }
    this.root.traverse((part) => {
      part.matrixAutoUpdate = part instanceof THREE.Mesh && this.hands.includes(part);
      part.updateMatrix();
    });
    this.tint(WALL);
  }

  /** 한 프레임: 시곗바늘이 돈다 — 일할 때는 시간이 이렇게 간다 */
  update(dt: number) {
    const [long, short] = this.hands;
    long.rotation.z -= dt * 5;
    short.rotation.z -= dt * 0.42;
  }

  /** 치운다 */
  dispose() {
    this.solid.geometry.dispose();
    this.solid.material.dispose();
    this.handShape.dispose();
    this.ink.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 벽의 빛이 살짝 묻어야 방 안에 있는 것처럼 보인다
  private tint(color: string) {
    this.solid.material.emissive.set(color);
    this.solid.material.emissiveIntensity = 0.06;
  }
}
