import * as THREE from "three";

import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { AWNING_CREAM, SUN } from "./palette";
import type { Body } from "./physics";

// 떨어질 자리: 손의 과일에서 닿을 곳까지 점선을 내리고, 닿을 곳에 과일만 한 고리를 놓는다.
// 손에 든 과일의 짝에는 고리를 둘러 "여기"를 알리고, 겨눈 자리가 짝에 닿으면 닿을 곳의 고리가 찬다

const DOTS = 24,
  GAP = 0.16;
/** 한 번에 고리를 두르는 짝의 수 */
const HALOS = 4;
/** 놓친 짝을 가리키는 시간(초)과 그동안 깜빡이는 빠르기 */
const POINT_SECONDS = 0.9,
  POINT_BLINKS = 9;
/** 바탕의 진하기: 줄과 고리, 겨눔이 닿았을 때 차는 속 */
const LINE_OPACITY = 0.9,
  FILL_OPACITY = 0.42;

/** 떨어질 자리의 표시 */
export class Guide {
  readonly root = new THREE.Group();
  private readonly dots: THREE.InstancedMesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private readonly ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly fill: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private readonly halos: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly marks: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly matrix = new THREE.Matrix4();
  private time = 0;
  private pointed: readonly Body[] = [];
  private pointLeft = 0;

  constructor() {
    const material = new THREE.MeshBasicMaterial({
      color: AWNING_CREAM,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const dot = new THREE.CircleGeometry(0.03, 12),
      hoop = new THREE.RingGeometry(0.9, 1, 40);
    this.dots = new THREE.InstancedMesh(dot, material, DOTS);
    this.dots.frustumCulled = false;
    this.ring = new THREE.Mesh(hoop, material);
    const glow = new THREE.MeshBasicMaterial({
      color: SUN,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const disc = new THREE.CircleGeometry(0.9, 40);
    this.fill = new THREE.Mesh(disc, glow);
    this.root.add(this.dots, this.ring, this.fill);
    const band = new THREE.RingGeometry(1.1, 1.24, 40),
      bright = new THREE.MeshBasicMaterial({
        color: SUN,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
    for (let i = 0; i < HALOS; i += 1) {
      const halo = new THREE.Mesh(band, bright);
      halo.renderOrder = 3;
      this.halos.push(halo);
      this.root.add(halo);
    }
    const thick = new THREE.RingGeometry(1.12, 1.42, 40),
      loud = new THREE.MeshBasicMaterial({
        color: AWNING_CREAM,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
    for (let i = 0; i < HALOS; i += 1) {
      const mark = new THREE.Mesh(thick, loud);
      mark.renderOrder = 4;
      mark.visible = false;
      this.marks.push(mark);
      this.root.add(mark);
    }
  }

  /** 방금 놓친 짝들을 가리킨다: 굵은 고리가 잠깐 깜빡인다 — "여기에 놓았어야 했다" */
  point(twins: readonly Body[]) {
    this.pointed = twins;
    this.pointLeft = POINT_SECONDS;
  }

  /**
   * 반지름 r 인 과일이 x 의 from 높이에서 to 높이로 떨어진다. isShown 이 아니면 감춘다.
   * twins 는 그 과일의 짝(고리를 두른다), isLocked 는 겨눈 자리가 짝에 닿는가.
   * drop.strength 가 1 보다 작으면 그만큼 흐리다(아직 놓을 수 없는 동안)
   */
  update(dt: number, isShown: boolean, drop: Drop, twins: readonly Body[], isLocked: boolean) {
    this.root.visible = isShown;
    if (!isShown) return;
    const { x, from, to, r, strength } = drop;
    this.time += dt;
    this.ring.material.opacity = LINE_OPACITY * strength;
    this.fill.material.opacity = FILL_OPACITY * strength;
    const start = from - r - 0.06,
      end = to + r * 0.4;
    // 점이 아래로 흐른다
    const flow = (this.time * 0.55) % GAP;
    let count = 0;
    for (let y = start - flow; y > end && count < DOTS; y -= GAP) {
      this.matrix.makeTranslation(x, y, 0);
      this.dots.setMatrixAt(count, this.matrix);
      count += 1;
    }
    this.dots.count = count;
    this.dots.instanceMatrix.needsUpdate = true;
    const phase = this.time * 5,
      pulse = r * (0.97 + Math.sin(phase) * 0.03);
    this.ring.position.set(x, to, 0);
    this.ring.scale.set(pulse, pulse, 1);
    this.fill.visible = isLocked;
    this.fill.position.set(x, to, 0.01);
    this.fill.scale.set(pulse, pulse, 1);
    this.circle(twins, strength);
    this.mark(dt);
  }

  dispose() {
    this.dots.geometry.dispose();
    this.dots.material.dispose();
    this.dots.dispose();
    this.ring.geometry.dispose();
    this.fill.geometry.dispose();
    this.fill.material.dispose();
    this.halos[0].geometry.dispose();
    this.halos[0].material.dispose();
    this.marks[0].geometry.dispose();
    this.marks[0].material.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 짝마다 고리를 두른다. 고리는 과일 앞에 떠서 숨 쉬듯 커졌다 줄어든다
  private circle(twins: readonly Body[], strength: number) {
    const phase = this.time * 7,
      beat = REDUCED_MOTION ? 0.5 : Math.sin(phase) * 0.5 + 0.5;
    this.halos[0].material.opacity = (0.55 + beat * 0.4) * strength;
    this.halos.forEach((halo, i) => {
      const twin = twins.at(i);
      halo.visible = twin !== undefined;
      if (!twin) return;
      const size = twin.r * (1 + beat * 0.1),
        front = twin.r + 0.05;
      halo.position.set(twin.x, twin.y, front);
      halo.scale.set(size, size, 1);
    });
  }

  // 놓친 짝에 굵은 고리를 깜빡인다(움직임을 줄이는 기기에서는 켜 둔다)
  private mark(dt: number) {
    const left = this.pointLeft - dt;
    this.pointLeft = Math.max(0, left);
    const spent = POINT_SECONDS - this.pointLeft,
      phase = spent * POINT_BLINKS * Math.PI,
      wave = Math.cos(phase),
      isLit = this.pointLeft > 0 && (REDUCED_MOTION || wave > -0.2);
    this.marks.forEach((mark, i) => {
      const twin = this.pointed.at(i);
      mark.visible = isLit && twin !== undefined;
      if (!twin) return;
      const front = twin.r + 0.06;
      mark.position.set(twin.x, twin.y, front);
      mark.scale.set(twin.r, twin.r, 1);
    });
  }
}

/** 떨어질 자리: 가로 x, 손의 높이 from, 닿을 높이 to, 과일의 반지름 r, 표시의 진하기 strength(0..1) */
export interface Drop {
  x: number;
  from: number;
  to: number;
  r: number;
  strength: number;
}
