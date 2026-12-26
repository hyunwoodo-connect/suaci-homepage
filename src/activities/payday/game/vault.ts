import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

import { DOOR, DOOR_DARK, DOOR_RIM, GOLD, GOLD_EDGE } from "./palette";
import { floorSkin, wallSkin } from "./skins";

// 무대: 은행 금고 안. 뒤에 커다란 둥근 금고 문이 받는 사람을 감싸고, 구석에 금화 더미가 쌓여 있다.
// 떨어지는 것이 주인공이라 벽과 문은 한 색조로 눌러 둔다

/** 벽까지의 거리(m)·금고 문의 가운데 높이와 반지름(m) */
const WALL_Z = -3.2,
  DOOR_Y = 3.5,
  DOOR_RADIUS = 2.25;
/** 금화 더미의 자리: 가로·깊이(m)·쌓인 수 */
const STACKS: readonly (readonly [number, number, number])[] = [
  [-2.55, -2.3, 9],
  [-2.15, -1.9, 5],
  [-2.95, -1.7, 3],
  [2.5, -2.3, 7],
  [2.9, -1.8, 11],
  [2.1, -1.75, 4],
  [-4.2, -2.2, 12],
  [4.3, -2.1, 8],
];
/** 더미의 동전 한 닢: 쌓이는 높이·두께(m) */
const STACK_COIN = 0.09,
  STACK_THICK = 0.077;
/** 바닥 판의 가운데·문의 자리(깊이, m) */
const FLOOR_Z = WALL_Z + 9,
  DOOR_Z = WALL_Z + 0.05;
/** 문 안쪽 테와 볼트가 도는 반지름(m) */
const INNER_RADIUS = DOOR_RADIUS * 0.62,
  BOLT_RADIUS = DOOR_RADIUS * 0.82;

/** 문의 테가 빛깔을 바꾸는 순간의 밝기(0..1) */
const DIM = 0.45;

/** 금고 */
export class Vault {
  readonly root = new THREE.Group();
  private readonly wheel = new THREE.Group();
  private readonly rim: THREE.MeshStandardMaterial;
  private readonly glowColor = new THREE.Color(GOLD);
  private readonly restColor = new THREE.Color(DOOR_RIM);
  private readonly owned: { dispose(): void }[] = [];
  private glow = 0;
  private spin = 0;

  constructor() {
    const wallMap = wallSkin();
    wallMap.repeat.set(5, 1);
    const wall = this.mesh(
      new THREE.PlaneGeometry(60, 12),
      new THREE.MeshBasicMaterial({ map: wallMap }),
    );
    wall.position.set(0, 6, WALL_Z);
    const floorMap = floorSkin();
    floorMap.repeat.set(30, 9);
    const floor = this.mesh(
      new THREE.PlaneGeometry(60, 18),
      new THREE.MeshStandardMaterial({ map: floorMap, roughness: 0.55, metalness: 0 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, FLOOR_Z);
    floor.receiveShadow = true;
    this.owned.push(wallMap, floorMap);
    this.rim = new THREE.MeshStandardMaterial({ color: DOOR_RIM, roughness: 0.3, metalness: 0.2 });
    this.owned.push(this.rim);
    const door = this.buildDoor(),
      stacks = this.buildStacks();
    this.root.add(wall, floor, door, stacks);
  }

  /** 보너스 타임에는 문의 테가 금빛으로 달아오르고 손잡이가 빨리 돈다 */
  update(isBonus: boolean, dt: number) {
    // 켜질 때는 단숨에(파랑과 금색의 중간은 연보라로 보인다), 꺼질 때는 천천히
    const pace = isBonus ? 16 : 5;
    this.glow += (Number(isBonus) - this.glow) * ease(pace, dt);
    this.spin += dt * (0.12 + this.glow * 2.6);
    this.wheel.rotation.z = -this.spin;
    // 금색과 파랑을 섞으면 분홍·연보라를 지난다 — 섞지 않고, 어두워졌다가 빛깔을 바꿔 다시 밝아진다
    const isGold = this.glow > 0.5,
      base = isGold ? this.glowColor : this.restColor,
      offset = this.glow - 0.5,
      apart = Math.abs(offset) * 2,
      bright = DIM + (1 - DIM) * apart;
    this.rim.color.copy(base).multiplyScalar(bright);
    const heat = this.glow * 0.8;
    this.rim.emissive.copy(this.glowColor).multiplyScalar(heat);
  }

  /** 치운다 */
  dispose() {
    for (const thing of this.owned) thing.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private mesh(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
    this.owned.push(geometry, material);
    return new THREE.Mesh(geometry, material);
  }

  // 둥근 문: 판 위에 테 두 줄, 볼트, 가운데에 돌림 손잡이
  private buildDoor(): THREE.Group {
    const door = new THREE.Group();
    door.position.set(0, DOOR_Y, DOOR_Z);
    const plate = this.mesh(
      new THREE.CircleGeometry(DOOR_RADIUS, 64),
      new THREE.MeshStandardMaterial({ color: DOOR, roughness: 0.5, metalness: 0.1 }),
    );
    const hoop = new THREE.TorusGeometry(DOOR_RADIUS, 0.16, 12, 72);
    const outer = this.mesh(hoop, this.rim);
    const inner = this.mesh(
      new THREE.TorusGeometry(INNER_RADIUS, 0.07, 10, 64),
      new THREE.MeshStandardMaterial({ color: DOOR_DARK, roughness: 0.5 }),
    );
    inner.position.z = 0.03;
    door.add(plate, outer, inner);
    const bolt = new THREE.SphereGeometry(0.085, 12, 8);
    this.owned.push(bolt);
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2;
      const dot = new THREE.Mesh(bolt, this.rim);
      const x = Math.cos(angle) * BOLT_RADIUS,
        y = Math.sin(angle) * BOLT_RADIUS;
      dot.position.set(x, y, 0.04);
      door.add(dot);
    }
    const knob = new THREE.CylinderGeometry(0.2, 0.24, 0.16, 24);
    const hub = this.mesh(knob, this.rim);
    hub.rotation.x = Math.PI / 2;
    const grip = new THREE.TorusGeometry(0.62, 0.055, 10, 40);
    const ring = this.mesh(grip, this.rim);
    const spoke = new THREE.CylinderGeometry(0.04, 0.04, 1.24, 8);
    this.owned.push(spoke);
    this.wheel.add(hub, ring);
    for (let i = 0; i < 3; i += 1) {
      const bar = new THREE.Mesh(spoke, this.rim);
      bar.rotation.z = (i / 3) * Math.PI;
      this.wheel.add(bar);
    }
    this.wheel.position.z = 0.16;
    door.add(this.wheel);
    return door;
  }

  // 금화 더미는 한 번에 그린다(인스턴스)
  private buildStacks(): THREE.InstancedMesh {
    const total = STACKS.reduce((sum, [, , count]) => sum + count, 0);
    const coin = new THREE.CylinderGeometry(0.2, 0.2, STACK_THICK, 20);
    const paint = new THREE.MeshStandardMaterial({
      roughness: 0.4,
      metalness: 0.05,
      emissive: GOLD,
      emissiveIntensity: 0.3,
    });
    this.owned.push(coin, paint);
    const stacks = new THREE.InstancedMesh(coin, paint, total);
    const at = new THREE.Matrix4(),
      edge = new THREE.Color(GOLD_EDGE),
      face = new THREE.Color(GOLD);
    let index = 0;
    for (const [x, z, count] of STACKS)
      for (let i = 0; i < count; i += 1) {
        // 조금씩 어긋나게 쌓여야 손으로 쌓은 것 같다
        const wobble = index * 12.9898,
          nudge = Math.sin(wobble) * 0.022,
          y = STACK_COIN * (i + 0.5),
          color = i % 2 === 0 ? face : edge;
        const coinX = x + nudge,
          coinZ = z - nudge;
        at.makeTranslation(coinX, y, coinZ);
        stacks.setMatrixAt(index, at);
        stacks.setColorAt(index, color);
        index += 1;
      }
    stacks.castShadow = true;
    stacks.receiveShadow = true;
    return stacks;
  }
}
