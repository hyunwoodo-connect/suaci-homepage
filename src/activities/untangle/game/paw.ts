import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import { swing } from "./maths";
import { HALF_W } from "./rules";

// 고양이의 앞발. 판의 오른쪽 밖에서 슬금슬금 들어와 엉덩이를 씰룩이다가 줄을 휙 치고 사라진다 — 몸은 화면 밖에 있다

/** 발이 숨는 자리 · 예고하며 내민 자리 · 치며 뻗는 자리(어깨의 x, m) */
const HIDDEN = HALF_W + 1.25,
  PEEK = HALF_W + 0.8,
  STRIKE = HALF_W + 0.18;
/** 휙 치는 데 걸리는 시간(초) */
const SWIPE_SECONDS = 0.34;
const FUR = "#d9893c",
  SOCK = "#fff6ea",
  BEAN = "#ff9fb2";

/** 고양이 발 */
export class Paw {
  readonly root = new THREE.Group();
  private readonly arm = new THREE.Group();
  private readonly gone: { dispose(): void }[] = [];
  private state: "away" | "tell" | "swipe" = "away";
  private x = HIDDEN;
  private time = 0;
  private swiped = 0;

  constructor() {
    const fur = new THREE.MeshStandardMaterial({ color: FUR, roughness: 0.75 }),
      sock = new THREE.MeshStandardMaterial({ color: SOCK, roughness: 0.7 }),
      bean = new THREE.MeshStandardMaterial({ color: BEAN, roughness: 0.5 });
    const part = (shape: THREE.BufferGeometry, material: THREE.Material) => {
      const mesh = new THREE.Mesh(shape, material);
      mesh.castShadow = true;
      this.gone.push(shape);
      this.arm.add(mesh);
      return mesh;
    };
    // 팔은 어깨(원점)에서 -x 쪽으로 뻗는다
    const arm = new THREE.CapsuleGeometry(0.075, 0.62, 6, 14),
      palm = new THREE.SphereGeometry(0.105, 18, 14),
      knuckle = new THREE.SphereGeometry(0.04, 10, 8),
      jelly = new THREE.SphereGeometry(0.018, 8, 6),
      band = new THREE.TorusGeometry(0.077, 0.012, 6, 16);
    const limb = part(arm, fur);
    limb.rotation.z = Math.PI / 2;
    limb.position.set(-0.3, 0.085, 0);
    const mitt = part(palm, sock);
    mitt.scale.set(1.15, 0.8, 1.1);
    mitt.position.set(-0.68, 0.085, 0);
    for (const z of [-0.07, 0, 0.07]) {
      const toe = part(knuckle, sock);
      toe.position.set(-0.78, 0.07, z);
      const pad = part(jelly, bean);
      pad.position.set(-0.8, 0.105, z);
    }
    for (const at of [-0.2, -0.36]) {
      const stripe = part(band, sock);
      stripe.rotation.y = Math.PI / 2;
      stripe.position.set(at, 0.085, 0);
    }
    this.gone.push(fur, sock, bean);
    this.root.add(this.arm);
    this.root.position.set(HIDDEN, 0, 0.12);
    this.root.visible = false;
  }

  /** 발을 내밀어 예고한다 */
  tell() {
    this.state = "tell";
    this.time = 0;
  }

  /** 휙 친다 */
  swipe() {
    this.state = "swipe";
    this.swiped = 0;
  }

  /** 그냥 물러난다(치기 전에 다 풀었거나 판이 바뀌었다) */
  leave() {
    this.state = "away";
  }

  /** 한 프레임 */
  update(dt: number) {
    this.time += dt;
    const goal = this.state === "away" ? HIDDEN : this.state === "tell" ? PEEK : STRIKE,
      rate = this.state === "swipe" ? 26 : 5;
    this.x += (goal - this.x) * ease(rate, dt);
    this.root.visible = this.x < HIDDEN - 0.02;
    this.root.position.x = this.x;
    // 노리는 동안 씰룩씰룩
    const wiggle = this.state === "tell" ? swing(this.time, 17) * 0.07 : 0;
    let sweep = 0;
    if (this.state === "swipe") {
      this.swiped += dt;
      const progress = this.swiped / SWIPE_SECONDS,
        t = Math.min(1, progress),
        arc = t * Math.PI;
      sweep = Math.sin(arc) * 1.25 - 0.5 * (1 - t);
      if (t >= 1) this.state = "away";
    }
    this.arm.rotation.y = wiggle + sweep;
    this.arm.position.y = Math.abs(wiggle) * 0.2;
  }

  dispose() {
    for (const item of this.gone) item.dispose();
  }
}
