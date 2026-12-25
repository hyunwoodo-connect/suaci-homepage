import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import type { Bloom } from "./bloom";
import { blankBloom, paintBloom } from "./bloom";
import type { Day, Spot } from "./course";
import { stepOf } from "./course";
import type { Kit } from "./kit";
import { BLOCK_HEIGHT } from "./kit";

// 주말 섬: 토·일 두 쪽이 펼쳐진 넓은 종이 뭉치. 닿기 전에는 흰 종이빛이고, 닿으면 발밑에서부터 색이 번지며 장난감이 차례로 튀어 오른다

/** 색이 번지는 빠르기(m/초)와 끝 */
const SPREAD_SPEED = 8.5,
  SPREAD_END = 12;
/** 바닥에 뜨는 해의 지름(m) */
const SUN_SIZE = 9.6;
/** 출렁임 */
const STIFFNESS = 190,
  DAMPING = 11;

/** 장난감 하나: 제 크기와, 튀어 오르는 정도 */
interface Toy {
  root: THREE.Object3D;
  size: number;
  /** 섬 가운데에서(번짐이 닿는 때를 잰다) */
  away: number;
  hop: number;
  speed: number;
  hasPopped: boolean;
}

/** 주말의 두 쪽 그림 */
export interface WeekendPrint {
  blank: THREE.Texture;
  colored: THREE.Texture;
}

/** 주말 섬의 모습 */
export class IslandView {
  readonly root = new THREE.Group();
  /** 마지막에 눕는 의자의 자리와 보는 쪽 */
  readonly chairSpot = new THREE.Vector3();
  private readonly deck = new THREE.Group();
  private readonly stack: THREE.Mesh;
  private readonly sun: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  private readonly bloom: Bloom = blankBloom();
  private readonly materials: THREE.Material[] = [];
  private readonly toys: Toy[] = [];
  private isReached = false;
  private dip = 0;
  private speed = 0;
  private sunSize = 0;

  constructor(
    private readonly kit: Kit,
    readonly day: Day,
    exit: Spot,
    private readonly print: WeekendPrint,
  ) {
    const { x, z, half } = day;
    this.root.position.set(x, 0, z);
    const shape = kit.stacks[day.week % kit.stacks.length];
    this.stack = new THREE.Mesh(shape, kit.edge);
    this.stack.castShadow = true;
    this.stack.receiveShadow = true;
    const paper = new THREE.MeshLambertMaterial({ map: print.colored });
    paintBloom(paper, this.bloom, print.blank);
    this.materials.push(paper);
    const page = new THREE.Mesh(kit.page, paper);
    const side = half * 2;
    page.scale.set(side, 1, side);
    page.position.y = 0.008;
    page.receiveShadow = true;
    this.deck.add(this.stack, page);
    const glow = new THREE.MeshLambertMaterial({
      map: kit.sunMap,
      transparent: true,
      depthWrite: false,
    });
    this.materials.push(glow);
    this.sun = new THREE.Mesh(kit.page, glow);
    this.sun.position.y = 0.012;
    this.sun.receiveShadow = true;
    this.sun.visible = false;
    this.root.add(this.deck, this.sun);
    this.placeToys(exit);
    this.chairSpot.add(this.root.position);
  }

  /** 윗면의 높이(m) */
  get top(): number {
    return this.deck.position.y;
  }

  /** 발이 닿았다 — 그 자리에서부터 색이 번진다 */
  reach(at: Spot) {
    this.isReached = true;
    this.speed = -2.6;
    this.bloom.uHeart.value.set(at.x, BLOCK_HEIGHT, at.z);
  }

  /** 내려앉는 힘으로 출렁인다 */
  kick(speed: number) {
    this.speed += speed;
  }

  /** 한 프레임. load: 모은 힘(0..1) */
  update(dt: number, load: number) {
    const pull = (-load * 0.22 - this.dip) * STIFFNESS;
    this.speed += (pull - this.speed * DAMPING) * dt;
    this.dip += this.speed * dt;
    const height = BLOCK_HEIGHT + this.dip;
    const side = this.day.half * 2;
    this.deck.position.y = height;
    this.stack.scale.set(side, height, side);
    const { uSpread } = this.bloom;
    const spread = uSpread.value + SPREAD_SPEED * dt;
    if (this.isReached) uSpread.value = Math.min(SPREAD_END, spread);
    const grown = this.isReached ? SUN_SIZE : 0;
    this.sunSize += (grown - this.sunSize) * ease(7, dt);
    this.sun.visible = this.sunSize > 0.1;
    this.sun.scale.set(this.sunSize, 1, this.sunSize);
    for (const toy of this.toys) this.bounce(toy, uSpread.value, dt);
  }

  /** 치운다(같이 쓰는 모양은 kit 의 것이다) */
  dispose() {
    this.root.removeFromParent();
    for (const material of this.materials) material.dispose();
    this.print.blank.dispose();
    this.print.colored.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 장난감은 들어오는 길과 나가는 길을 비켜 네 귀퉁이에 놓는다
  private placeToys(exit: Spot) {
    const { kit, day } = this;
    const into = stepOf(day.way);
    const corner = (along: number, aside: number) => ({
      x: into.x * along + exit.x * aside,
      z: into.z * along + exit.z * aside,
    });
    const isEven = day.week % 2 === 0;
    // 화면 쪽(+x +z)을 보게 놓는다
    const chair = kit.copy("chair");
    const chairAt = corner(0.72, -0.98);
    const chairTurn = isEven ? 0.5 : 1.07;
    this.addToy(chair.root, chairAt, { size: 2.05, lift: 0.64, turn: chairTurn });
    this.chairSpot.set(chairAt.x, 0, chairAt.z);
    const duck = kit.copy("duck");
    const duckAt = corner(-1.12, 1.12);
    this.addToy(duck.root, duckAt, { size: 1.12, lift: 0.33, turn: 0.8 });
    const canopy = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
    canopy.side = THREE.DoubleSide;
    const shape = kit.parasols[isEven ? 0 : 1];
    const parasol = new THREE.Mesh(shape, canopy);
    parasol.rotation.z = 0.12;
    const parasolAt = corner(1.32, 0.9);
    this.addToy(parasol, parasolAt, { size: 1, lift: 0, turn: 0.4 });
    const skin = new THREE.MeshStandardMaterial({ map: kit.ballMap, roughness: 0.35 });
    const ball = new THREE.Mesh(kit.ball, skin);
    ball.rotation.x = 0.5;
    const ballAt = corner(-1.36, -1.3);
    this.addToy(ball, ballAt, { size: 1, lift: 0.36, turn: 1.2 });
    for (const material of [...chair.materials, ...duck.materials, canopy, skin]) {
      (material as THREE.MeshStandardMaterial).envMapIntensity = 0.5;
      paintBloom(material, this.bloom);
      this.materials.push(material);
    }
  }

  private addToy(
    root: THREE.Object3D,
    at: Spot,
    { size, lift, turn }: { size: number; lift: number; turn: number },
  ) {
    const holder = new THREE.Group();
    root.position.y = lift / size;
    root.rotation.y = turn;
    root.traverse((c) => {
      c.castShadow = true;
      c.receiveShadow = true;
    });
    holder.add(root);
    holder.position.set(at.x, 0, at.z);
    holder.scale.setScalar(size);
    this.deck.add(holder);
    const away = Math.hypot(at.x, at.z);
    this.toys.push({ root: holder, size, away, hop: 0, speed: 0, hasPopped: false });
  }

  // 번짐이 닿으면 한 번 튀어 오르고 찰랑인다
  private bounce(toy: Toy, spread: number, dt: number) {
    if (!toy.hasPopped && spread > toy.away) {
      toy.hasPopped = true;
      toy.speed = 6.5;
    }
    toy.speed += (-toy.hop * 220 - toy.speed * 9) * dt;
    toy.hop += toy.speed * dt;
    const tall = toy.size * (1 + toy.hop),
      wide = toy.size * (1 - toy.hop * 0.4);
    toy.root.scale.set(wide, tall, wide);
    const lifted = Math.max(0, toy.hop);
    toy.root.position.y = lifted * 0.7;
  }
}
