import * as THREE from "three";

import { swing } from "@/lib/game-kit/maths";

import type { ScoopBody } from "./towerView";

// 흘린 스쿱: 옆으로 미끄러져 빙글 돌며 떨어지고, 바닥에 납작하게 퍼지거나 아바타의 머리에 얹힌다

/** 바닥에 남는 얼룩의 수 — 오래된 것부터 치운다 */
const PUDDLES = 7;
const GRAVITY = 11;
/** 머리 위의 높이·앞으로 나온 만큼(m), 얹혀 있는 시간(초) */
const HEAD_Y = 1.42,
  HEAD_Z = 0.2,
  HAT_SECONDS = 2.4;

/** 떨어진 자리 */
export interface Splat {
  at: THREE.Vector3;
  isOnHead: boolean;
  color: THREE.Color;
}

interface Spill {
  body: ScoopBody;
  speed: THREE.Vector3;
  spin: number;
  isForHead: boolean;
  /** 공중 · 머리 위 · 바닥 */
  state: "air" | "head" | "floor";
  time: number;
}

/** 흘린 스쿱들 */
export class Spills {
  readonly root = new THREE.Group();
  private readonly spills: Spill[] = [];

  /** splat: 바닥이나 머리에 닿을 때마다 */
  constructor(private readonly onSplat: (splat: Splat) => void) {}

  /** 탑에서 떨어져 나온 스쿱을 side 쪽으로 쏟는다. order: 몇 번째로 떨어지나 */
  pour(body: ScoopBody, side: number, order: number, isForHead: boolean) {
    this.root.add(body.mesh);
    body.mesh.geometry = body.shape.near;
    const push = isForHead ? 0.55 : 0.9 + order * 0.45;
    const aside = side * push,
      up = 1.1 + order * 0.35,
      forth = isForHead ? 0.25 : 0.5,
      spin = -side * (2 + order);
    const speed = new THREE.Vector3(aside, up, forth);
    this.spills.push({ body, speed, spin, isForHead, state: "air", time: 0 });
  }

  /** 머리에 스쿱을 얹고 있나 */
  get hasHat(): boolean {
    return this.spills.some(({ state }) => state === "head");
  }

  /** 한 프레임. headX: 아바타 머리의 가로 자리 */
  update(headX: number, dt: number) {
    for (const spill of this.spills) {
      spill.time += dt;
      if (spill.state === "air") this.fly(spill, headX, dt);
      else if (spill.state === "head") this.ride(spill, headX, dt);
      else spread(spill);
    }
    const floored = this.spills.filter(({ state }) => state === "floor");
    if (floored.length > PUDDLES) this.remove(floored[0]);
  }

  /** 모두 치운다 */
  reset() {
    for (const { body } of this.spills) body.mesh.removeFromParent();
    this.spills.length = 0;
  }

  /* ─── 내부 ─────────────────────────── */

  private fly(spill: Spill, headX: number, dt: number) {
    const { mesh } = spill.body;
    spill.speed.y -= GRAVITY * dt;
    spill.speed.y = Math.max(-13, spill.speed.y);
    mesh.position.addScaledVector(spill.speed, dt);
    mesh.rotation.z += spill.spin * dt;
    if (spill.isForHead) {
      // 머리로 떨어질 것은 내려오며 머리 쪽으로 휜다
      const share = dt * 3;
      const pull = Math.min(1, share);
      const away = headX + Math.sign(spill.speed.x) * 0.12 - mesh.position.x;
      if (spill.speed.y < 0) mesh.position.x += away * pull;
      if (spill.speed.y < 0) mesh.position.z += (HEAD_Z - mesh.position.z) * pull;
      if (mesh.position.y <= HEAD_Y) this.hit(spill, "head");
      return;
    }
    mesh.position.z = Math.min(0.75, mesh.position.z);
    if (mesh.position.y <= 0.12) this.hit(spill, "floor");
  }

  private hit(spill: Spill, state: "head" | "floor") {
    const { mesh, shape } = spill.body;
    spill.state = state;
    spill.time = 0;
    const at = mesh.position.clone();
    const color = new THREE.Color().fromBufferAttribute(shape.far.attributes.color, 0);
    this.onSplat({ at, isOnHead: state === "head", color });
    if (state === "head") mesh.rotation.set(0.1, spill.body.turn, -0.2);
    else mesh.rotation.set(0, spill.body.turn, 0);
  }

  // 머리 위에서 모자처럼 있다가 주르륵 앞으로 흘러내린다
  private ride(spill: Spill, headX: number, dt: number) {
    const { mesh } = spill.body;
    const calm = spill.time * -7;
    const settle = Math.exp(calm),
      jiggle = swing(spill.time, 26) * settle * 0.22;
    const flat = 0.62 - (1 - settle) * 0.08;
    const wide = 0.92 - jiggle * 0.5,
      tall = flat + jiggle;
    mesh.scale.set(wide, tall, wide);
    mesh.position.x = headX + 0.03;
    mesh.position.y = HEAD_Y + 0.05;
    if (spill.time < HAT_SECONDS) return;
    spill.state = "air";
    spill.isForHead = false;
    spill.speed.set(0.5, 0.6, 1.1);
    mesh.position.addScaledVector(spill.speed, dt);
  }

  private remove(spill: Spill) {
    spill.body.mesh.removeFromParent();
    const at = this.spills.indexOf(spill);
    this.spills.splice(at, 1);
  }
}

/* ─── 내부 ─────────────────────────── */

// 바닥: 철퍽 퍼지고, 가장자리가 천천히 더 녹는다
function spread(spill: Spill) {
  const { mesh } = spill.body;
  const calm = spill.time * -9,
    thaw = spill.time / 14;
  const settle = Math.exp(calm),
    melted = Math.min(1, thaw);
  const wide = 1.35 + melted * 0.35 - settle * 0.6,
    deep = wide * 0.85,
    tall = 0.3 - melted * 0.12 + settle * 0.5;
  mesh.scale.set(wide, tall, deep);
  mesh.position.y = 0.42 * tall * 0.42 + 0.01;
}
