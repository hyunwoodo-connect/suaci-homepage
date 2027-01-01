import * as THREE from "three";

import { swing, unit } from "@/lib/game-kit/maths";

import { BALL } from "./ground";
import { QUARTER } from "./measure";
import type { Dot } from "./rules";

// 당기는 동안의 점선과 뒤로 늘어난 고무줄. 점은 바닥에 놓여 굴러갈 길을 그대로 밟는다

const MOST = 60;
/** 세기의 색: 약함 · 보통 · 셈 */
const SOFT = new THREE.Color("#ffffff"),
  FIRM = new THREE.Color("#fff07a"),
  HARD = new THREE.Color("#ff5c7a");

/** 겨누는 그림 */
export class Aim {
  readonly root = new THREE.Group();
  private readonly dots: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly rims: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly band: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly spot = new THREE.Object3D();
  private readonly color = new THREE.Color();

  constructor() {
    const disc = new THREE.CircleGeometry(1, 20).rotateX(-QUARTER);
    const paint = new THREE.MeshBasicMaterial();
    this.dots = new THREE.InstancedMesh(disc, paint, MOST);
    this.rims = new THREE.InstancedMesh(
      disc.clone(),
      new THREE.MeshBasicMaterial({ color: "#08341e" }),
      MOST,
    );
    const shape = new THREE.BufferGeometry();
    const corners = new Float32Array(9),
      points = new THREE.BufferAttribute(corners, 3);
    shape.setAttribute("position", points);
    this.band = new THREE.Mesh(
      shape,
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
    );
    for (const mesh of [this.dots, this.rims, this.band]) mesh.frustumCulled = false;
    this.root.add(this.rims, this.dots, this.band);
    this.root.visible = false;
  }

  hide() {
    this.root.visible = false;
  }

  /** from: 점선이 떠나는 자리(평면). offset: 섬이 밀린 z */
  show(
    dots: readonly Dot[],
    from: { x: number; y: number },
    angle: number,
    power: number,
    offset: number,
    time: number,
  ) {
    this.root.visible = true;
    this.root.position.z = offset;
    const twice = power * 2,
      over = twice - 1,
      firm = unit(twice),
      hard = unit(over);
    this.color.copy(SOFT).lerp(FIRM, firm).lerp(HARD, hard);
    this.dots.material.color.copy(this.color);
    this.band.material.color.copy(this.color);
    const many = Math.min(MOST, dots.length);
    for (let i = 0; i < many; i += 1) {
      const { x, y, isSure } = dots[i],
        late = -i * 0.7,
        beat = 1 + swing(time, 9, late) * 0.14,
        size = (isSure ? 0.115 : 0.06) * beat,
        edge = size + 0.045;
      this.put(this.rims, i, x, 0.03, y, edge);
      this.put(this.dots, i, x, 0.036, y, size);
    }
    for (const mesh of [this.dots, this.rims]) {
      mesh.count = many;
      mesh.instanceMatrix.needsUpdate = true;
    }
    // 고무줄: 당긴 쪽으로 뾰족해진다
    const sx = Math.sin(angle),
      sy = Math.cos(angle),
      long = BALL + 0.15 + power * 1.25,
      wide = 0.34 - power * 0.14,
      at = this.band.geometry.attributes.position;
    const ends = [
      [from.x + sy * wide, from.y - sx * wide],
      [from.x - sy * wide, from.y + sx * wide],
      [from.x - sx * long, from.y - sy * long],
    ];
    for (const [i, [x, y]] of ends.entries()) at.setXYZ(i, x, 0.04, -y);
    at.needsUpdate = true;
  }

  /* ─── 내부 ─────────────────────────── */

  private put(mesh: THREE.InstancedMesh, i: number, x: number, h: number, y: number, size: number) {
    this.spot.position.set(x, h, -y);
    this.spot.scale.setScalar(size);
    this.spot.updateMatrix();
    mesh.setMatrixAt(i, this.spot.matrix);
  }
}
