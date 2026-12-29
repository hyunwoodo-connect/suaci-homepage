import * as THREE from "three";

import { Solid, toyMaterial } from "@/lib/game-kit/solid";

import type { Step } from "./rules";
import { POT } from "./stage";

// 소품: 냄비(물·면·달걀·거품·김), 불꽃, 날아드는 재료, 다 끓인 그릇

/** 냄비의 반지름과 높이(m) */
const RIM = 0.19,
  DEEP = 0.16;
/** 냄비의 바닥·물의 반지름, 손잡이의 자리, 물과 달걀의 높이 */
const FLAME_AT = RIM + 0.025,
  FLOOR = RIM * 0.92,
  WATER = RIM * 0.95,
  EAR = RIM + 0.04,
  EAR_Y = DEEP - 0.03,
  EGG_Y = DEEP - 0.03;

/** 이번 프레임의 냄비 */
export interface PotFrame {
  dt: number;
  time: number;
  /** 열, 거품, 식음(0..1) */
  heat: number;
  foam: number;
  /** 끓는 높이: 0 이면 알맞은 띠의 아래 끝, 1 이면 냄비 테두리(넘치기 직전) */
  level: number;
  chill: number;
  /** 지금 단계의 번호(0 물 · 1 면 · 2 스프 · 3 달걀) */
  stage: number;
  /** 누르고 있는가(센 불) */
  isDown: boolean;
  /** 그릇에 담는 중인가 */
  isServing: boolean;
}

/** 냄비와 그 안 */
export class Pot {
  readonly root = new THREE.Group();
  private readonly material = toyMaterial();
  private readonly soup: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly noodle: THREE.Mesh;
  private readonly egg: THREE.Mesh;
  private readonly foam: THREE.Mesh[] = [];
  private readonly steam: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly flames: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly clear = new THREE.Color("#bfe3f5");
  private readonly red = new THREE.Color("#ff7a3c");
  private fire = 0;

  constructor() {
    this.root.position.set(POT.x, POT.y, POT.z);
    const wall = new THREE.CylinderGeometry(RIM, FLOOR, DEEP, 28, 1, true),
      base = new THREE.CylinderGeometry(FLOOR, FLOOR, 0.02, 28),
      half = DEEP / 2,
      body = new Solid()
        .add(wall, "#ffd23f", { at: [0, half, 0] })
        .add(base, "#e9b92c", { at: [0, 0.01, 0] })
        .ring(RIM, 0.012, "#fff0a8", { at: [0, DEEP, 0], turn: [1.5708, 0, 0] })
        .box([0.1, 0.022, 0.05], "#3a3a44", { at: [EAR, EAR_Y, 0] }, 0.01)
        .box([0.1, 0.022, 0.05], "#3a3a44", { at: [-EAR, EAR_Y, 0] }, 0.01)
        .mesh(this.material);
    const inner = body.material;
    if (inner instanceof THREE.Material) inner.side = THREE.DoubleSide;
    const water = new THREE.CylinderGeometry(WATER, WATER, 0.012, 28),
      paint = new THREE.MeshStandardMaterial({ color: this.clear, roughness: 0.25 });
    this.soup = new THREE.Mesh(water, paint);
    this.soup.position.y = DEEP - 0.045;
    this.noodle = this.buildNoodle();
    this.egg = new Solid()
      .ball(0.06, "#ffffff", { at: [0, 0, 0], size: [1.2, 0.3, 1] })
      .ball(0.028, "#ffb52e", { at: [0, 0.012, 0], size: [1, 0.7, 1] })
      .mesh(this.material);
    this.egg.position.set(-0.05, EGG_Y, 0.05);
    this.root.add(body, this.soup, this.noodle, this.egg);
    const bubble = new THREE.SphereGeometry(0.035, 12, 10),
      white = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.5 });
    for (let index = 0; index < 16; index += 1) {
      const ball = new THREE.Mesh(bubble, white);
      this.foam.push(ball);
      this.root.add(ball);
    }
    const puff = new THREE.SphereGeometry(0.05, 10, 8);
    for (let index = 0; index < 5; index += 1) {
      const paintPuff = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true }),
        cloud = new THREE.Mesh(puff, paintPuff);
      this.steam.push(cloud);
      this.root.add(cloud);
    }
    const tongue = new THREE.ConeGeometry(0.03, 0.09, 8);
    for (let index = 0; index < 8; index += 1) {
      const glow = new THREE.MeshBasicMaterial({ color: "#3aa8ff" }),
        flame = new THREE.Mesh(tongue, glow),
        turn = (index / 8) * Math.PI * 2,
        x = Math.cos(turn) * FLAME_AT,
        z = Math.sin(turn) * FLAME_AT;
      flame.position.set(x, -0.02, z);
      this.flames.push(flame);
      this.root.add(flame);
    }
  }

  update({ dt, time, heat, foam, level, chill, stage, isDown, isServing }: PotFrame) {
    const goal = isDown ? 1 : 0.22,
      quick = dt * 10,
      ease = Math.min(1, quick);
    this.fire += (goal - this.fire) * ease;
    this.flames.forEach((flame, index) => {
      const phase = time * 17 + index * 1.9,
        lick = 1 + Math.sin(phase) * 0.18,
        tall = (0.5 + this.fire * 1.5) * lick,
        wide = 1 + this.fire * 0.8;
      flame.scale.set(wide, tall, wide);
      flame.position.y = -0.045 + tall * 0.04;
      const glow = isDown ? "#ff8a3c" : "#3aa8ff";
      flame.material.color.set(glow);
    });
    // 국물: 스프를 넣으면 붉어지고, 끓을수록 출렁인다
    const tint = stage >= 2 ? 1 : 0,
      shade = this.soup.material.color;
    const wanted = tint === 1 ? this.red : this.clear;
    shade.lerp(wanted, ease);
    const wavePhase = time * 9,
      wave = Math.sin(wavePhase) * 0.004 * heat;
    this.soup.position.y = DEEP - 0.045 + wave;
    this.soup.visible = !isServing;
    this.noodle.visible = stage >= 1 && !isServing;
    this.egg.visible = stage >= 3 && !isServing;
    const spinPhase = time * 0.9;
    this.noodle.rotation.y = spinPhase;
    this.noodle.position.y = DEEP - 0.05 + wave * 2;
    // 끓는 거품이 곧 불의 세기다: 알맞으면 테두리 아래에서 보글거리고, 세면 테두리를 넘고, 약하면 가라앉는다
    const boil = THREE.MathUtils.clamp(level, 0, 1.15);
    this.foam.forEach((ball, index) => {
      const turn = index * 2.4,
        ringAt = 0.04 + (index % 4) * 0.04,
        popPhase = time * 6 + index,
        pop = Math.sin(popPhase) * 0.012,
        rise = DEEP - 0.085 + boil * 0.075 + foam * 0.12 + pop,
        size = 0.22 + boil * 0.62 + foam * 1.1 + (index % 3) * 0.1,
        x = Math.cos(turn) * ringAt,
        z = Math.sin(turn) * ringAt;
      ball.visible = (level > 0.04 || foam > 0.06) && !isServing;
      ball.position.set(x, rise, z);
      ball.scale.setScalar(size);
    });
    // 김: 뜨거울수록 짙고, 식으면 사라진다
    this.steam.forEach((cloud, index) => {
      const drift = (time * 0.45 + index / 5) % 1,
        swayPhase = time * 2 + index * 2,
        x = Math.sin(swayPhase) * 0.05,
        y = DEEP + 0.05 + drift * 0.42,
        warm = heat - 0.25 - chill * 0.5,
        warmth = Math.max(0, warm),
        size = 0.6 + drift * 1.3;
      cloud.position.set(x, y, 0);
      cloud.scale.setScalar(size);
      cloud.material.opacity = (1 - drift) * warmth * 0.7;
    });
  }

  dispose() {
    this.root.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.geometry.dispose();
      const paint: unknown = node.material;
      if (paint instanceof THREE.Material && paint !== this.material) paint.dispose();
    });
    this.material.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 면: 구불구불한 고리 여러 겹
  private buildNoodle(): THREE.Mesh {
    const solid = new Solid();
    for (let index = 0; index < 7; index += 1) {
      const radius = 0.04 + index * 0.018,
        x = (index % 2) * 0.02 - 0.01,
        tilt = 1.5708 + (index % 3) * 0.08;
      const y = index * 0.002;
      solid.ring(radius, 0.011, "#ffe08a", { at: [x, y, 0], turn: [tilt, 0, 0] });
    }
    return solid.mesh(this.material);
  }
}

/** 국자: 손에서 냄비 안까지 이어지는 자루와 끝의 국자 머리 */
export class Ladle {
  readonly root = new THREE.Group();
  private readonly material = toyMaterial();
  private readonly shaft: THREE.Mesh;
  private readonly scoop: THREE.Mesh;
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly way = new THREE.Vector3();
  private readonly end = new THREE.Vector3();

  constructor() {
    this.shaft = new Solid()
      .tube(0.014, 0.014, 1, "#c48a5c", { at: [0, 0.5, 0] })
      .mesh(this.material);
    this.scoop = new Solid().ball(0.045, "#c48a5c", { size: [1, 0.6, 1] }).mesh(this.material);
    this.root.add(this.shaft, this.scoop);
  }

  /** from: 쥔 손(세계 좌표). turn: 젓는 각 — 국자 머리가 냄비 안에서 돈다 */
  aim(from: THREE.Vector3, turn: number) {
    const x = POT.x + Math.cos(turn) * 0.08,
      y = POT.y + DEEP - 0.04,
      z = POT.z + Math.sin(turn) * 0.08;
    this.end.set(x, y, z);
    this.way.copy(this.end).sub(from);
    const span = this.way.length(),
      long = Math.max(0.02, span);
    this.way.divideScalar(long);
    this.shaft.position.copy(from);
    this.shaft.quaternion.setFromUnitVectors(this.up, this.way);
    this.shaft.scale.set(1, long, 1);
    this.scoop.position.copy(this.end);
  }

  dispose() {
    this.shaft.geometry.dispose();
    this.scoop.geometry.dispose();
    this.material.dispose();
  }
}

/** 냄비로 날아드는 재료 하나와 다 끓인 그릇들 */
export class Table {
  readonly root = new THREE.Group();
  private readonly material = toyMaterial();
  private readonly drops: Record<Exclude<Step, "boil">, THREE.Mesh>;
  private readonly bowls: THREE.Mesh[] = [];
  private flying: THREE.Mesh | null = null;
  private flight = 1;
  private readonly from = new THREE.Vector3();

  constructor() {
    this.drops = {
      noodle: new Solid().box([0.16, 0.05, 0.16], "#ffe08a", {}, 0.02).mesh(this.material),
      soup: new Solid()
        .box([0.11, 0.012, 0.14], "#ff5a3c", {}, 0.005)
        .box([0.07, 0.014, 0.05], "#fff2a8", {}, 0.004)
        .mesh(this.material),
      egg: new Solid().ball(0.055, "#fff4e0", { size: [1, 1.25, 1] }).mesh(this.material),
    };
    for (const drop of Object.values(this.drops)) {
      drop.visible = false;
      this.root.add(drop);
    }
    for (let index = 0; index < 3; index += 1) {
      const bowl = new Solid()
        .tube(0.13, 0.07, 0.09, "#ffffff", { at: [0, 0.045, 0] })
        .tube(0.118, 0.118, 0.012, "#ff7a3c", { at: [0, 0.086, 0] })
        .ring(0.06, 0.012, "#ffe08a", { at: [0, 0.094, 0], turn: [1.5708, 0, 0] })
        .ball(0.03, "#ffb52e", { at: [0.02, 0.1, 0.01], size: [1, 0.5, 1] })
        .mesh(this.material);
      const x = -0.38 + index * 0.38;
      bowl.position.set(x, 0.325, 1.25);
      bowl.visible = false;
      this.bowls.push(bowl);
      this.root.add(bowl);
    }
  }

  /** 재료를 손에서 냄비로 던진다 */
  toss(step: Step, hand: THREE.Vector3) {
    if (step === "boil") return;
    if (this.flying) this.flying.visible = false;
    this.flying = this.drops[step];
    this.flying.visible = true;
    this.from.copy(hand);
    this.flight = 0;
  }

  /** 다 끓인 그릇 수를 맞춘다 */
  setBowls(count: number) {
    this.bowls.forEach((bowl, index) => (bowl.visible = index < count));
  }

  update(dt: number) {
    const drop = this.flying;
    if (!drop) return;
    this.flight += dt * 2.6;
    const share = Math.min(1, this.flight),
      bend = share * Math.PI,
      arc = Math.sin(bend) * 0.22,
      x = this.from.x + (POT.x - this.from.x) * share,
      y = this.from.y + (POT.y + 0.12 - this.from.y) * share + arc,
      z = this.from.z + (POT.z - this.from.z) * share,
      spin = share * 5;
    drop.position.set(x, y, z);
    drop.rotation.set(spin, spin, 0);
    if (share < 1) return;
    drop.visible = false;
    this.flying = null;
  }

  dispose() {
    this.root.traverse((node) => {
      if (node instanceof THREE.Mesh) node.geometry.dispose();
    });
    this.material.dispose();
  }
}
