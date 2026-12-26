import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import type { Bits } from "./bits";
import { PIT_Z } from "./camp";
import { BARK, FLAME } from "./palette";

// 모닥불: 화덕에 기대 세운 장작과 그 위의 불꽃 세 겹. 장작을 다 모으면 붙는다

/** 불꽃 세 겹의 크기(겉에서 속으로) */
const SHELLS = [0.86, 0.6, 0.36] as const;
/** 불꽃의 옆선: 아래가 둥글고 위로 뾰족한 물방울(반지름, 높이) */
const OUTLINE: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.1, 0.02],
  [0.2, 0.07],
  [0.28, 0.15],
  [0.32, 0.25],
  [0.32, 0.35],
  [0.28, 0.46],
  [0.22, 0.57],
  [0.15, 0.68],
  [0.09, 0.79],
  [0.04, 0.9],
  [0, 1],
];

/** 모닥불 */
export class Fire {
  readonly root = new THREE.Group();
  private readonly flames: THREE.Mesh<THREE.LatheGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly sticks: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>[] = [];
  private readonly heart = new THREE.Vector3(0, 0.3, PIT_Z);
  private lit = 0;
  private goal = 0;
  private time = 0;
  private sinceEmber = 0;

  constructor(private readonly bits: Bits) {
    this.root.position.set(0, 0, PIT_Z);
    const bark = new THREE.MeshStandardMaterial({ color: BARK, roughness: 0.9 }),
      stick = new THREE.CylinderGeometry(0.055, 0.065, 0.62, 8);
    for (let i = 0; i < 5; i += 1) {
      const mesh = new THREE.Mesh(stick, bark),
        angle = (i / 5) * Math.PI * 2 + 0.3;
      const x = Math.cos(angle) * 0.2,
        z = Math.sin(angle) * 0.2;
      mesh.position.set(x, 0.27, z);
      mesh.rotation.set(0, 0, 0.55);
      mesh.rotation.y = -angle;
      mesh.rotation.order = "YXZ";
      mesh.castShadow = true;
      this.sticks.push(mesh);
      this.root.add(mesh);
    }
    // 물방울 모양의 옆선을 돌려 불꽃 하나
    const outline = OUTLINE.map(([r, y]) => new THREE.Vector2(r, y));
    const drop = new THREE.LatheGeometry(outline, 28);
    SHELLS.forEach((size, i) => {
      // 속 불꽃이 겉 불꽃에 가려지지 않게 깊이를 적지 않고 겉부터 차례로 그린다
      const material = new THREE.MeshBasicMaterial({
          color: FLAME[2 - i],
          fog: false,
          depthWrite: false,
        }),
        flame = new THREE.Mesh(drop, material);
      flame.scale.setScalar(0);
      // 세운 장작의 꼭대기 위로 솟는다(앞 장작에 가려 덩어리로 보이지 않게)
      flame.position.y = 0.3 + i * 0.04;
      flame.renderOrder = 2 + i;
      this.flames.push(flame);
      this.root.add(flame);
    });
  }

  /** 지금 불의 밝기(0..1) */
  get glow(): number {
    const phase = this.time * 11,
      slow = this.time * 4.3,
      flicker = 0.9 + Math.sin(phase) * 0.05 + Math.sin(slow) * 0.05;
    return this.lit * flicker;
  }

  /** 불을 붙이거나 끈다. isNow 면 바로 */
  light(isLit: boolean, isNow = false) {
    this.goal = Number(isLit);
    if (isNow) this.lit = this.goal;
  }

  update(dt: number) {
    this.time += dt;
    this.lit += (this.goal - this.lit) * ease(3.2, dt);
    this.flames.forEach((flame, i) => {
      const phase = this.time * (7 + i * 2.3) + i * 1.9,
        sway = Math.sin(phase),
        quickPhase = phase * 2.7,
        quick = Math.sin(quickPhase);
      const size = SHELLS[i] * this.lit,
        tall = size * (1.05 + sway * 0.12 + quick * 0.05),
        wide = size * (1 - sway * 0.07);
      flame.scale.set(wide, tall, wide);
      flame.rotation.z = quick * 0.06;
      flame.position.x = sway * 0.015;
    });
    if (this.lit < 0.3) return;
    this.sinceEmber += dt;
    if (this.sinceEmber < 0.09) return;
    this.sinceEmber = 0;
    this.bits.burst(this.heart, {
      count: 1,
      color: FLAME[1],
      speed: 0.35,
      rise: 1.5,
      size: 0.035,
      life: 1.5,
      isGlow: true,
    });
  }

  dispose() {
    this.sticks[0].geometry.dispose();
    this.sticks[0].material.dispose();
    this.flames[0].geometry.dispose();
    for (const flame of this.flames) flame.material.dispose();
    this.root.removeFromParent();
  }
}
