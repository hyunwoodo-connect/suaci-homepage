import * as THREE from "three";

import { toyCat } from "@/lib/game-kit/critters";
import { Solid } from "@/lib/game-kit/solid";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import { buildPenguin } from "./crew";

// 끝 장면: 텅 빈 계산대 사이를 곧장 지나 밤 주차장으로 나와, 옆으로 미끄러지며 주차 칸에 선다. 가게의 불이 꺼진다

/** 가게에서 멀리 떨어진 자리 */
export const LOT = new THREE.Vector3(0, 0, 600);
/** 곧장 달리는 시간 · 미끄러져 멈추는 시간 · 가게 불이 꺼지는 때(초) */
const DASH = 2,
  SLIDE = 1.65,
  LIGHTS_OUT = DASH + SLIDE + 0.75;
const FROM = -13,
  TO = 1.1,
  PACE = (TO - FROM) / (DASH + SLIDE / 2);
/** 계산대가 놓인 자리 */
const TILL = -6.4;
/** 끝 장면의 카트가 다 멈추는 때(초) */
export const PARKED = DASH + SLIDE;
/** 고개를 젖혀 달을 보고, 가게 불이 꺼지고, 색종이가 터지는 때(초) */
export const GAZE = LIGHTS_OUT;
/** 옆으로 미끄러지며 돌아선 각 */
const ASIDE = 1.3;
const SWING = DASH - 0.1,
  SWUNG = DASH + 0.75;

/** 끝 장면의 카트 */
export interface Rolling {
  z: number;
  yaw: number;
  /** 계산대를 지났다 */
  isPaid: boolean;
  /** 옆으로 미끄러지는 중이다 */
  isSliding: boolean;
}

/** 밤 주차장 */
export class Lot {
  readonly root = new THREE.Group();
  private readonly glass: THREE.MeshBasicMaterial;
  private readonly inside = new THREE.PointLight("#ffe3a8", 0, 18, 1.1);
  private readonly lamp = new THREE.PointLight("#ffe9c0", 0, 12, 1.1);
  private readonly cat: THREE.Mesh;
  private readonly moon: THREE.Mesh;
  private readonly penguin: THREE.Mesh;
  private readonly lit = new THREE.Color("#ffe9b8");
  private readonly dark = new THREE.Color("#33416e");

  constructor(toy: THREE.Material) {
    const { root } = this,
      lying = -Math.PI / 2;
    root.position.copy(LOT);
    root.visible = false;
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      new THREE.MeshStandardMaterial({ color: "#5b6796", roughness: 0.8 }),
    );
    ground.rotation.x = lying;
    ground.receiveShadow = true;
    const shop = new Solid();
    // 앞벽: 가운데 문(2.6m)을 비운 두 벽과 간판 자리
    for (const side of [-1, 1]) {
      const wall = side * 4.3,
        post = side * 1.42,
        inside = side * 6.95;
      shop
        .box([5.6, 3, 0.3], "#ffd9c2", { at: [wall, 1.5, -4] }, 0.06)
        .box([0.2, 3, 0.4], "#fff3e2", { at: [post, 1.5, -3.95] }, 0.05)
        .box([0.2, 3.9, 16], "#ffe6cf", { at: [inside, 1.95, -12] }, 0.04);
      // 텅 빈 계산대: 가운데 한 줄만 비켜 두 줄씩
      for (const far of [1.3, 3.5]) {
        const till = side * far;
        shop
          .box([0.75, 0.8, 1.9], "#ffb38a", { at: [till, 0.4, TILL] }, 0.08)
          .box([0.62, 0.05, 1.7], "#4a4458", { at: [till, 0.82, TILL] }, 0.02)
          .box([0.34, 0.32, 0.1], "#caf15e", { at: [till, 1.06, -7.05] }, 0.04);
      }
      // 안쪽에 남은 진열대
      for (const [k, color] of ["#ff9fc4", "#7fd8ff", "#ffd35c"].entries()) {
        const x = side * 3.6,
          z = -10.5 - k * 2.6;
        shop
          .box([3.6, 1.25, 0.6], "#fff3e2", { at: [x, 0.62, z] }, 0.06)
          .box([3.4, 0.3, 0.66], color, { at: [x, 0.95, z] }, 0.05)
          .box([3.4, 0.3, 0.66], "#caf15e", { at: [x, 0.45, z] }, 0.05);
      }
    }
    shop
      .box([14.2, 1.1, 0.5], "#ff7f5e", { at: [0, 3.4, -3.9] }, 0.12)
      .box([14.4, 0.14, 1.1], "#fff3e2", { at: [0, 2.86, -3.6] }, 0.05)
      .box([14, 0.1, 16], "#fff3e2", { at: [0, 3.92, -12] }, 0.03)
      .box([13.9, 0.02, 16], "#ffe6c4", { at: [0, 0.01, -12] }, 0.005)
      // 간판의 카트 그림
      .box([0.9, 0.42, 0.1], "#caf15e", { at: [0, 3.44, -3.6] }, 0.08)
      .box([0.34, 0.08, 0.1], "#caf15e", { at: [-0.56, 3.66, -3.6] }, 0.03)
      .ball(0.09, "#caf15e", { at: [-0.26, 3.1, -3.6] })
      .ball(0.09, "#caf15e", { at: [0.26, 3.1, -3.6] });
    // 주차 칸의 줄
    for (let i = -3; i <= 3; i += 1) {
      const x = i * 2.3 + 1.15;
      shop.box([0.1, 0.02, 3.4], "#ffffff", { at: [x, 0.01, 0.9] }, 0.008);
    }
    // 가로등
    shop
      .tube(0.06, 0.08, 3.4, "#f1efff", { at: [3.3, 1.7, -0.4] })
      .box([0.8, 0.09, 0.16], "#f1efff", { at: [2.95, 3.4, -0.4] }, 0.03)
      .tube(0.24, 0.16, 0.1, "#ffe9b8", { at: [2.7, 3.33, -0.4] });
    const front = shop.mesh(toy);
    this.glass = new THREE.MeshBasicMaterial({ color: this.lit });
    for (const side of [-1, 1]) {
      const sheet = new THREE.PlaneGeometry(3.6, 1.7),
        pane = new THREE.Mesh(sheet, this.glass),
        x = side * 3.7;
      pane.position.set(x, 1.5, -3.83);
      root.add(pane);
    }
    const inner = new THREE.PlaneGeometry(14, 4),
      back = new THREE.Mesh(inner, this.glass);
    back.position.set(0, 2, -19.8);
    this.moon = new THREE.Mesh(
      new THREE.SphereGeometry(0.6, 24, 16),
      new THREE.MeshBasicMaterial({ color: "#fff4c9", fog: false }),
    );
    this.frame(false);
    this.inside.position.set(0, 3.2, -8.5);
    this.lamp.position.set(2.7, 3, 0.2);
    this.cat = toyCat(toy, "#f0a35e");
    this.cat.scale.setScalar(1.35);
    this.penguin = buildPenguin(toy);
    this.penguin.scale.setScalar(1.4);
    this.greet(0, 0);
    const stars = this.stars();
    root.add(ground, front, back, this.moon, stars, this.inside, this.lamp, this.cat, this.penguin);
  }

  /** 끝 장면을 열고 닫는다 */
  open(isOpen: boolean) {
    this.root.visible = isOpen;
  }

  /** 눕힌 폰에서는 달이 위의 표시와 겹치지 않게 옆으로 비킨다 */
  frame(isWide: boolean) {
    if (isWide) this.moon.position.set(3.4, 5.35, -9);
    else this.moon.position.set(1.35, 5.75, -9);
  }

  /** 가게 안에서 달려 나온 지 since 초일 때 카트가 있는 자리 */
  roll(since: number): Rolling {
    const { clamp, smoothstep } = THREE.MathUtils,
      gone = clamp(since, 0, PARKED),
      over = gone - DASH,
      late = Math.max(0, over),
      z = FROM + PACE * (gone - (late * late) / (2 * SLIDE)),
      // 코가 먼저 옆으로 돌고 카트는 가던 쪽으로 미끄러진다. 멈출 때 살짝 되돌아온다
      swung = smoothstep(since, SWING, SWUNG),
      still = since - PARKED,
      after = Math.max(0, still),
      fade = -5 * after,
      phase = after * 13,
      rock = REDUCED_MOTION || after === 0 ? 0 : Math.sin(phase) * Math.exp(fade) * 0.12,
      isSliding = since > DASH && since < PARKED;
    return { z, yaw: swung * ASIDE + rock, isPaid: z > TILL, isSliding };
  }

  update(since: number, time: number) {
    const isOut = since > LIGHTS_OUT,
      flicker = since > LIGHTS_OUT - 0.25 && since % 0.1 < 0.05,
      isLit = !isOut && !flicker;
    const shown = isLit ? this.lit : this.dark;
    this.glass.color.copy(shown);
    this.inside.intensity = isLit ? 9 : 1;
    this.lamp.intensity = 24;
    const phase = time * 7,
      wave = Math.sin(phase),
      hop = Math.max(0, wave) * 0.12;
    this.greet(since, time);
    this.cat.position.y = since > PARKED && since < PARKED + 1.4 ? hop : 0;
  }

  /* ─── 내부 ─────────────────────────── */

  // 마중: 카메라가 지나간 뒤에 양옆에서 걸어 들어와 카트 곁에 선다
  private greet(since: number, time: number) {
    const starts = DASH + 0.35,
      ends = PARKED + 0.35,
      came = THREE.MathUtils.smoothstep(since, starts, ends),
      left = 1 - came,
      phase = time * 12,
      fading = left * 6,
      walking = Math.min(1, fading),
      waddle = Math.sin(phase) * 0.14 * walking,
      turned = -0.35 - left * 1.1,
      far = left * 6.5,
      catX = -1.3 - far,
      birdX = 1.25 + far;
    this.cat.position.x = catX;
    this.cat.position.z = 0.1;
    this.cat.rotation.y = 0.55 + left * 0.9;
    this.cat.visible = came > 0;
    this.penguin.position.set(birdX, 0, -2.3);
    this.penguin.rotation.set(0, turned, waddle);
    this.penguin.visible = came > 0;
  }

  private stars(): THREE.Points {
    const spots: number[] = [];
    for (let i = 0; i < 90; i += 1) {
      const x = ((i * 37) % 100) / 2.6 - 19,
        y = 4.6 + ((i * 53) % 97) / 9,
        z = -14 - (i % 5);
      spots.push(x, y, z);
    }
    const geometry = new THREE.BufferGeometry(),
      attribute = new THREE.Float32BufferAttribute(spots, 3);
    geometry.setAttribute("position", attribute);
    const paint = new THREE.PointsMaterial({ color: "#fff6d8", size: 0.11, fog: false });
    return new THREE.Points(geometry, paint);
  }
}
