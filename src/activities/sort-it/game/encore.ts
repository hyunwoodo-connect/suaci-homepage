import * as THREE from "three";

import type { ItemKit } from "./itemKit";

// 다 비운 베란다에 떨어지는 새 택배 — 이 게임의 마지막 한 수

/** 택배가 떨어지는 시간(초)과 떨어지기 시작하는 높이(m) */
const FALL_SECONDS = 0.33,
  FALL_FROM = 5.2;

/** 손에 들던 큰 상자보다 이만큼 크다 — 끝 장면의 주인공 */
const SIZE = 1.3;

/** 새로 온 택배 상자 */
export class Encore {
  readonly root: THREE.Mesh;
  /** 상자가 놓이는 자리(바닥) */
  readonly spot = new THREE.Vector3(0, 0, 1.3);
  private time = -1;

  constructor(kit: ItemKit) {
    const shape = kit.shape("bigBox");
    this.root = new THREE.Mesh(shape, kit.material);
    this.root.castShadow = true;
    this.root.rotation.y = 0.3;
    this.root.visible = false;
  }

  /** 떨어지는 중이거나 놓여 있나 */
  get isOut(): boolean {
    return this.time >= 0;
  }

  /** 떨어뜨린다 */
  drop() {
    this.time = 0;
    this.root.visible = true;
  }

  /** 바닥에 닿았다(끝 장면을 넘겼어도 제자리에 놓이게) */
  land() {
    this.time = Math.max(this.time, FALL_SECONDS);
  }

  /** 치워 둔다 */
  hide() {
    this.time = -1;
    this.root.visible = false;
  }

  /** 한 프레임 */
  update(dt: number) {
    if (this.time < 0) return;
    this.time += dt;
    const passed = this.time / FALL_SECONDS,
      t = Math.min(1, passed),
      height = 0.3 * SIZE + (1 - t * t) * FALL_FROM;
    // 닿는 순간 납작해졌다가 편다
    const landed = this.time - FALL_SECONDS,
      since = Math.max(0, landed),
      fade = -9 * since,
      swing = since * 26,
      ring = Math.exp(fade) * Math.cos(swing),
      squash = t < 1 ? 0 : ring * 0.28;
    const y = height - squash * 0.3,
      wide = 1 + squash * 0.5,
      tall = 1 - squash;
    this.root.position.set(this.spot.x, y, this.spot.z);
    const across = wide * SIZE,
      up = tall * SIZE;
    this.root.scale.set(across, up, across);
  }

  /** 치운다(모양과 재질은 ItemKit 의 것) */
  dispose() {
    this.root.removeFromParent();
  }
}
