import * as THREE from "three";

import type { ItemKit, Shape } from "./itemKit";
import { SHAPE_OF } from "./itemKit";
import type { Kind } from "./items";

// 베란다에 쌓인 재활용 더미. 남은 것이 줄면 위에서부터 사라진다 — 얼마나 남았는지는 이 더미가 보여 준다

/** 층마다 놓이는 수(아래에서 위로) — 모두 42. 손과 머리 위의 둘을 더해 한 판의 44 가 된다 */
const ROWS: readonly number[] = [12, 11, 9, 6, 4];
/** 더미가 쌓인 깊이와 한 층의 높이(m) */
const DEPTH = -1.45,
  ROW_HEIGHT = 0.31;
/** 더미 속 물건의 크기(손에 든 것보다 조금 작다) */
const SCALE = 0.85;

/** 더미의 모양들 — 고양이 상자와 큰 상자는 그냥 상자로 쌓여 있다 */
const PILED: readonly Shape[] = ["pet", "can", "box", "pizza", "cup"];

/** 재활용 더미 */
export class Mound {
  readonly root = new THREE.Group();
  private readonly meshes = new Map<Shape, THREE.InstancedMesh>();
  /** 자리(빨리 사라지는 순 = 위층부터)와 그 자리의 기울기 */
  private readonly spots: THREE.Matrix4[] = [];
  private readonly centers: THREE.Vector3[] = [];

  constructor(kit: ItemKit) {
    for (const shape of PILED) {
      const geometry = kit.shape(shape),
        mesh = new THREE.InstancedMesh(geometry, kit.material, 44);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.meshes.set(shape, mesh);
      this.root.add(mesh);
    }
    this.layOut();
  }

  /** 쌓여 있는 수 */
  get capacity(): number {
    return this.spots.length;
  }

  /** kinds 를 위에서부터 차례로 쌓아 보인다(kinds[0] 이 가장 먼저 나갈 것) */
  show(kinds: readonly Kind[]) {
    for (const mesh of this.meshes.values()) mesh.count = 0;
    const from = this.spots.length - kinds.length;
    kinds.forEach((kind, i) => {
      const spot = this.spots[from + i];
      const shape = piledShape(kind),
        mesh = this.meshes.get(shape);
      if (!spot || !mesh) return;
      mesh.setMatrixAt(mesh.count, spot);
      mesh.count += 1;
    });
    for (const mesh of this.meshes.values()) mesh.instanceMatrix.needsUpdate = true;
  }

  /** count 개가 쌓였을 때 맨 위 물건의 자리(거기서 다음 것이 튀어나온다) */
  top(count: number): THREE.Vector3 {
    const at = this.spots.length - count,
      last = this.centers.length - 1,
      index = THREE.MathUtils.clamp(at, 0, last);
    return this.centers[index];
  }

  /** 치운다(모양과 재질은 ItemKit 의 것) */
  dispose() {
    for (const mesh of this.meshes.values()) mesh.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 층층이 자리를 잡는다. 흔들린 값은 늘 같아야(판마다 같은 더미) 해서 자리 번호로 만든다
  private layOut() {
    const turn = new THREE.Euler(),
      twist = new THREE.Quaternion(),
      size = new THREE.Vector3(SCALE, SCALE, SCALE);
    const rows = [...ROWS].reverse();
    rows.forEach((count, fromTop) => {
      const row = ROWS.length - 1 - fromTop,
        span = 0.25 * (count - 1);
      for (let i = 0; i < count; i += 1) {
        const n = this.spots.length,
          wobble = noise(n),
          leanSeed = n + 40,
          deepSeed = n + 80,
          lean = noise(leanSeed),
          deep = noise(deepSeed);
        const x = -span / 2 + 0.25 * i + wobble * 0.06,
          y = 0.2 + row * ROW_HEIGHT + lean * 0.03,
          z = DEPTH + deep * 0.22 - row * 0.05;
        const at = new THREE.Vector3(x, y, z);
        const pitch = lean * 0.5,
          yaw = wobble * 2.4,
          roll = deep * 0.9;
        turn.set(pitch, yaw, roll);
        twist.setFromEuler(turn);
        const matrix = new THREE.Matrix4().compose(at, twist, size);
        this.spots.push(matrix);
        this.centers.push(at);
      }
    });
  }
}

/* ─── 내부 ─────────────────────────── */

function piledShape(kind: Kind): Shape {
  const shape = SHAPE_OF[kind];
  return shape === "openBox" || shape === "bigBox" ? "box" : shape;
}

// -1..1 의 늘 같은 흔들림
function noise(n: number): number {
  const phase = n * 127.1 + 3.7,
    wave = Math.sin(phase) * 43758.5453;
  return (wave - Math.floor(wave)) * 2 - 1;
}
