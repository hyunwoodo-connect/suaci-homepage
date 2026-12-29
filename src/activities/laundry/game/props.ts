import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import { toyCat } from "@/lib/game-kit/critters";
import { Solid, toyMaterial } from "@/lib/game-kit/solid";

import type { Bump } from "./rules";
import { CLOSET } from "./stage";

// 소품: 갠 빨래 탑, 길에 놓인 장난감, 다리에 몸을 비비러 오는 고양이

/** 빨래 한 장의 크기(m)와 가장 높은 탑의 장 수 */
/** 빨래 바구니의 크기(m) */
const BASKET = { wide: 0.5, deep: 0.36, tall: 0.13 } as const;
const SHEET = { wide: 0.4, thick: 0.06, deep: 0.3 } as const;
const MOST = 8;
const COLORS = [
  "#ffffff",
  "#ffd6e0",
  "#bfe3ff",
  "#fff2a8",
  "#c9f0c0",
  "#ffc9a8",
  "#e0d0ff",
  "#ffb3c7",
] as const;
/** 탑이 휘는 정도: 위로 갈수록 더 기운다 */
const BEND = 2.2;

/** 빨래 한 장 */
interface Sheet {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  /** 흩어졌을 때의 빠르기와 도는 빠르기 */
  speed: THREE.Vector3;
  roll: number;
}

/** 갠 빨래 탑 */
export class Tower {
  readonly root = new THREE.Group();
  private readonly sheets: Sheet[] = [];
  private readonly basket: THREE.Mesh;
  private readonly wicker = toyMaterial();
  private readonly base = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private count = 0;
  private lean = 0;
  private yaw = 0;

  constructor() {
    const geometry = new RoundedBoxGeometry(SHEET.wide, SHEET.thick, SHEET.deep, 2, 0.022);
    for (let i = 0; i < MOST; i += 1) {
      const material = new THREE.MeshStandardMaterial({ color: COLORS[i], roughness: 0.6 });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = true;
      const speed = new THREE.Vector3();
      this.sheets.push({ mesh, speed, roll: 0 });
      this.root.add(mesh);
    }
    this.basket = this.buildBasket();
    this.root.add(this.basket);
  }

  // 빨래 바구니: 두 손은 양옆 손잡이를 쥔다(탑은 바구니 안에 서 있다)
  private buildBasket(): THREE.Mesh {
    const wide = BASKET.wide,
      deep = BASKET.deep,
      side = wide / 2,
      front = deep / 2,
      grip = side + 0.035;
    return new Solid()
      .box([wide, 0.03, deep], "#e9c08a", { at: [0, -0.015, 0] }, 0.012)
      .box([wide, BASKET.tall, 0.03], "#f3d3a4", { at: [0, 0.05, front] }, 0.012)
      .box([wide, BASKET.tall, 0.03], "#f3d3a4", { at: [0, 0.05, -front] }, 0.012)
      .box([0.03, BASKET.tall, deep], "#f3d3a4", { at: [side, 0.05, 0] }, 0.012)
      .box([0.03, BASKET.tall, deep], "#f3d3a4", { at: [-side, 0.05, 0] }, 0.012)
      .box([0.07, 0.035, 0.16], "#d99a6c", { at: [grip, 0.09, 0] }, 0.015)
      .box([0.07, 0.035, 0.16], "#d99a6c", { at: [-grip, 0.09, 0] }, 0.015)
      .mesh(this.wicker);
  }

  /** 탑의 장 수를 정한다 */
  setCount(count: number) {
    this.count = count;
    this.sheets.forEach((sheet, i) => {
      sheet.mesh.visible = i < count;
      sheet.mesh.scale.setScalar(1);
    });
  }

  /** 두 손이 받친 자리(base)에 lean 만큼 기운 탑을 세운다. alarm: 넘어가기 직전의 떨림(0..1) */
  carry(base: THREE.Vector3, lean: number, time: number, alarm: number) {
    this.base.copy(base);
    this.lean = lean;
    this.basket.position.copy(base);
    this.basket.rotation.z = -lean * 0.12;
    const last = this.count - 1,
      top = Math.max(1, last);
    for (let i = 0; i < this.count; i += 1) {
      const { mesh } = this.sheets[i];
      const rise = i / top,
        height = i * SHEET.thick,
        angle = lean * (0.3 + 0.7 * rise),
        phase = time * 38 + i * 1.7,
        shiver = Math.sin(phase) * 0.006 * alarm * rise,
        slide = Math.sin(lean) * height * BEND * rise + shiver,
        x = base.x + slide,
        y = base.y + height + SHEET.thick / 2;
      mesh.position.set(x, y, base.z);
      mesh.rotation.set(0, 0, -angle);
    }
  }

  /** 손이 받칠 자리(side: 1 은 화면 오른쪽) */
  grip(side: number, out: THREE.Vector3): THREE.Vector3 {
    const reach = side * (BASKET.wide / 2 + 0.04),
      tip = Math.sin(this.lean) * 0.03,
      x = this.base.x + Math.cos(this.yaw) * reach,
      y = this.base.y + 0.1 - side * tip,
      z = this.base.z - Math.sin(this.yaw) * reach;
    return out.set(x, y, z);
  }

  /** 바구니가 향하는 쪽(든 사람이 도는 만큼) */
  face(yaw: number) {
    this.yaw = yaw;
    this.basket.rotation.y = yaw;
  }

  /** 엎었다: 기운 쪽으로 쏟아진다 */
  scatter(lean: number) {
    const way = Math.sign(lean) || 1;
    this.sheets.forEach((sheet, i) => {
      const rise = (i + 1) / MOST,
        out = way * (0.6 + rise * 1.6),
        up = 1.2 + rise * 1.4,
        back = ((i % 3) - 1) * 0.5;
      sheet.speed.set(out, up, back);
      sheet.roll = way * (2 + i);
    });
  }

  /** 흩어진 빨래가 날아가 바닥에 떨어진다 */
  fly(dt: number) {
    for (let i = 0; i < this.count; i += 1) {
      const { mesh, speed } = this.sheets[i];
      if (mesh.position.y <= SHEET.thick / 2 && speed.y <= 0) continue;
      speed.y -= 9 * dt;
      mesh.position.addScaledVector(speed, dt);
      mesh.rotation.z -= this.sheets[i].roll * dt;
      if (mesh.position.y > SHEET.thick / 2) continue;
      mesh.position.y = SHEET.thick / 2;
      mesh.rotation.z = 0;
      speed.set(0, 0, 0);
    }
  }

  /** 다시 갠다: progress(0..1) 동안 한 장씩 base 위로 돌아온다 */
  gather(base: THREE.Vector3, progress: number) {
    for (let i = 0; i < this.count; i += 1) {
      const { mesh } = this.sheets[i];
      const from = i / this.count,
        turn = (progress - from) * this.count,
        share = THREE.MathUtils.clamp(turn, 0, 1);
      if (share <= 0) continue;
      const arc = share * Math.PI,
        hop = Math.sin(arc) * 0.25,
        y = base.y + i * SHEET.thick + SHEET.thick / 2;
      this.spot.set(base.x, y, base.z);
      mesh.position.lerp(this.spot, share);
      mesh.position.y += hop * (1 - share);
      mesh.rotation.z = 0;
    }
  }

  /** 옷장에 넣는다: progress(0..1) 동안 위에서부터 한 장씩 선반으로 날아간다. shelf: 몇 번째 선반(0..2) */
  stow(progress: number, shelf: number) {
    const y = 0.5 + (shelf % 3) * 0.5,
      third = shelf / 3,
      column = Math.floor(third),
      along = column * 0.4 - 0.2,
      shelfX = CLOSET.x - 0.1,
      shelfZ = CLOSET.z + along;
    for (let i = 0; i < this.count; i += 1) {
      const { mesh } = this.sheets[i];
      const order = this.count - 1 - i,
        from = (order / this.count) * 0.6,
        turn = (progress - from) / 0.4,
        share = THREE.MathUtils.clamp(turn, 0, 1);
      if (share <= 0) continue;
      const arc = share * Math.PI,
        hop = Math.sin(arc) * 0.18,
        shelfY = y + i * 0.02,
        eased = share * share;
      this.spot.set(shelfX, shelfY, shelfZ);
      mesh.position.lerp(this.spot, eased);
      mesh.position.y += hop;
      mesh.rotation.z = 0;
      const size = 1 - share * 0.45;
      mesh.scale.setScalar(size);
    }
  }

  dispose() {
    this.sheets[0].mesh.geometry.dispose();
    for (const { mesh } of this.sheets) mesh.material.dispose();
  }
}

/** 길에 놓인 것 하나(장난감이나 고양이) */
interface Thing {
  root: THREE.Object3D;
  bump: Bump | null;
  /** 걸린 뒤 지난 시간(초). 아직이면 -1 */
  hit: number;
}

/** 길에 놓인 것들: 탑마다 다시 놓는다 */
export class Things {
  readonly root = new THREE.Group();
  private readonly material = toyMaterial();
  private readonly toys: Thing[] = [];
  private readonly cats: Thing[] = [];

  constructor() {
    for (let i = 0; i < 2; i += 1) {
      const toy = { root: this.duck(), bump: null, hit: -1 },
        cat = { root: toyCat(this.material), bump: null, hit: -1 };
      this.toys.push(toy);
      this.cats.push(cat);
      this.root.add(toy.root, cat.root);
    }
  }

  /** 이번 탑의 길에 놓는다 */
  lay(bumps: readonly Bump[]) {
    for (const thing of [...this.toys, ...this.cats]) {
      thing.bump = null;
      thing.hit = -1;
      thing.root.visible = false;
    }
    let toy = 0,
      cat = 0;
    for (const bump of bumps) {
      const pool = bump.kind === "toy" ? this.toys : this.cats,
        index = bump.kind === "toy" ? toy : cat,
        thing = pool[index];
      if (bump.kind === "toy") toy += 1;
      else cat += 1;
      if (!thing) continue;
      thing.bump = bump;
      thing.root.visible = true;
    }
  }

  /** 걸렸다 */
  hit(bump: Pick<Bump, "kind" | "side">, dist: number) {
    const pool = bump.kind === "toy" ? this.toys : this.cats;
    const thing = pool.find((one) => one.bump && one.hit < 0 && one.bump.at <= dist + 0.01);
    if (thing) thing.hit = 0;
  }

  /** dist: 아바타가 걸어온 거리 */
  update(dt: number, dist: number, time: number) {
    for (const thing of this.toys) {
      const { bump, root } = thing;
      if (!bump) continue;
      if (thing.hit >= 0) thing.hit += dt;
      // 장난감: 발 앞에 있다가 차이면 옆으로 굴러간다
      const kicked = Math.max(0, thing.hit),
        rolled = kicked * 2.2,
        roll = Math.min(1, rolled),
        arc = roll * Math.PI,
        hop = Math.sin(arc) * 0.3,
        x = bump.side * (0.2 + roll * 0.9),
        z = bump.at + 0.12 + roll * 0.5,
        yaw = bump.side * 0.6 + roll * 5,
        tumble = roll * 4 * bump.side;
      root.position.set(x, hop, z);
      root.rotation.set(0, yaw, tumble);
    }
    for (const thing of this.cats) {
      const { bump, root } = thing;
      if (!bump) continue;
      // 고양이: 옆에 앉아 있다가 아바타가 가까이 오면 다리 쪽으로 걸어와 비비고 지나간다
      const coming = (dist - (bump.at - 1.6)) / 1.6,
        going = (dist - bump.at) / 1.2,
        near = THREE.MathUtils.clamp(coming, 0, 1),
        past = THREE.MathUtils.clamp(going, 0, 1),
        cross = near * 0.62 + past * 1.1,
        x = bump.side * (0.95 - cross),
        isWalking = near > 0 && past < 1,
        trotPhase = time * 14,
        trot = Math.sin(trotPhase) * 0.03,
        step = isWalking ? trot : 0,
        z = bump.at + 0.1,
        turned = near * 3,
        facing = Math.min(1, turned);
      root.position.set(x, step, z);
      root.rotation.y = -bump.side * (Math.PI / 2) * facing;
    }
  }

  dispose() {
    this.root.traverse((node) => {
      if (node instanceof THREE.Mesh) node.geometry.dispose();
    });
    this.material.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private duck(): THREE.Object3D {
    return new Solid()
      .ball(0.09, "#ffd23f", { at: [0, 0.09, 0], size: [1.1, 0.9, 1.3] })
      .ball(0.06, "#ffd23f", { at: [0, 0.2, 0.07] })
      .box([0.05, 0.02, 0.06], "#ff7a3d", { at: [0, 0.19, 0.14] }, 0.008)
      .ball(0.012, "#3a2a20", { at: [0.03, 0.22, 0.11] })
      .ball(0.012, "#3a2a20", { at: [-0.03, 0.22, 0.11] })
      .mesh(this.material);
  }
}
