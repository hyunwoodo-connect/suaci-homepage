import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { Solid } from "@/lib/game-kit/solid";

import { LIVELY } from "./math";
import type { Round } from "./round";
import { thingShape } from "./snowball";
import type { Block, BlockKind, Thing, Town } from "./town";
import { EDGE } from "./town";
import { Veil } from "./veil";

// 동네의 그림: 둘레의 집과 울타리는 늘 같고, 안의 나무·차·가로등·주울 것·녹는 자리는 판마다 새로 놓는다

const SNOW = "#f6f9ff",
  BRIGHT = "#caf15e",
  QUARTER = Math.PI / 2;
const ROOFS = ["#ff8a7a", "#7fb8ff", "#ffc65c", "#b79bff", "#6fd3a8"] as const,
  WALLS = ["#fff0d9", "#ffe1ea", "#e4f3ff", "#fff6c9", "#ece4ff"] as const;
const CARS = ["#ff7d6b", "#5fb7ff"] as const;

interface Shown {
  thing: Thing;
  mesh: THREE.Mesh;
  halo: THREE.Mesh;
  /** 다시 놓일 때 뿅 커진다 */
  size: number;
}

/** 동네 */
export class Scenery {
  readonly root = new THREE.Group();
  private readonly laid = new THREE.Group();
  private shown: Shown[] = [];
  private readonly caps = new Map<Block, THREE.Mesh>();
  private readonly puffs: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly shafts: THREE.Mesh[] = [];
  private readonly veils: Veil[] = [];
  private readonly bulbs = new THREE.MeshBasicMaterial({ color: "#fff3c4" });
  private readonly haloPaint = new THREE.MeshBasicMaterial({
    color: BRIGHT,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  private readonly roadside: THREE.Mesh;

  constructor(private readonly toy: THREE.Material) {
    const land = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 70),
      new THREE.MeshStandardMaterial({ color: SNOW, roughness: 0.95 }),
    );
    land.rotation.x = -Math.PI / 2;
    land.position.y = -0.17;
    land.receiveShadow = true;
    this.roadside = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 2.7),
      new THREE.MeshStandardMaterial({ color: "#aeb6c8", roughness: 0.95 }),
    );
    this.roadside.rotation.x = -Math.PI / 2;
    this.roadside.position.y = -0.16;
    this.roadside.receiveShadow = true;
    this.root.add(land, this.roadside, this.laid);
  }

  /** 새 동네를 놓는다 */
  lay(town: Town) {
    this.wipe();
    const { road } = town;
    this.roadside.position.z = road.z;
    const around = this.around(road.z, road.half);
    this.laid.add(around);
    this.addHouses(road.z);
    let cars = 0;
    for (const block of town.blocks) {
      const paint = CARS[cars % CARS.length];
      if (block.kind === "car") cars += 1;
      const spot = new THREE.Vector3(block.x, 0, block.z),
        tall = block.kind === "tree" ? 1.8 : 1.3,
        wide = block.halfX + 0.5,
        veil = new Veil([this.toy], spot, wide, tall),
        [own] = veil.paints,
        mesh = blockShape(block.kind, own, paint);
      this.veils.push(veil);
      mesh.position.copy(spot);
      this.laid.add(mesh);
      if (block.kind === "lamp") {
        const shape = new THREE.SphereGeometry(0.17, 16, 12),
          bulb = new THREE.Mesh(shape, this.bulbs);
        bulb.position.set(block.x, 2.02, block.z);
        this.laid.add(bulb);
      }
      if (block.kind !== "car") continue;
      const cap = new Solid()
        .box([1.36, 0.3, 1.08], "#ffffff", { at: [0, 1.32, 0] }, 0.14)
        .ball(0.3, "#ffffff", { at: [0.3, 1.42, 0.1], size: [1.3, 0.6, 1.2] })
        .mesh(own);
      cap.position.set(block.x, 0, block.z);
      this.caps.set(block, cap);
      this.laid.add(cap);
    }
    for (const sunny of town.sunny) {
      if (sunny.kind === "sun") this.addSun(sunny.x, sunny.z, sunny.r);
      else this.addSteam(sunny.x, sunny.z);
    }
    for (const thing of town.things) {
      const mesh = thingShape(thing.kind, this.toy),
        wide = 0.3 + thing.size * 0.17,
        outer = wide + 0.07,
        ring = new THREE.RingGeometry(wide, outer, 28);
      ring.rotateX(-QUARTER);
      const halo = new THREE.Mesh(ring, this.haloPaint);
      mesh.position.set(thing.x, 0, thing.z);
      mesh.rotation.y = thing.turn;
      halo.position.set(thing.x, 0.025, thing.z);
      this.laid.add(mesh, halo);
      this.shown.push({ thing, mesh, halo, size: 1 });
    }
  }

  /** 붙일 수 있는 것은 고리를 두르고 들썩인다 */
  update(dt: number, time: number, round: Round, isOver: boolean) {
    for (const one of this.shown) {
      const { thing, mesh, halo } = one,
        isReady = !isOver && !thing.isTaken && round.canTake(thing),
        phase = time * 6 + thing.id,
        wave = Math.sin(phase),
        bob = isReady ? Math.abs(wave) * 0.07 * LIVELY : 0;
      if (thing.isTaken) one.size = 0;
      else one.size += (1 - one.size) * ease(9, dt);
      mesh.visible = one.size > 0.02;
      const size = Math.max(0.01, one.size);
      mesh.scale.setScalar(size);
      mesh.position.y = bob;
      halo.visible = isReady;
    }
    const { ball } = round;
    for (const veil of this.veils) veil.update(dt, ball.x, ball.z, ball.r);
    for (const [block, cap] of this.caps) cap.visible = block.hasSnow;
    for (const [i, puff] of this.puffs.entries()) {
      const turn = time * 0.55 + i * 0.29,
        gone = turn - Math.floor(turn),
        late = time + i,
        drift = Math.sin(late) * 0.12 * gone * LIVELY,
        size = 0.4 + gone * 0.9;
      puff.position.y = 0.1 + gone * 1.5;
      puff.position.x = puff.userData.x + drift;
      puff.scale.setScalar(size);
      puff.material.opacity = 0.5 * (1 - gone);
    }
    for (const [i, shaft] of this.shafts.entries()) {
      const sway = time * 0.8 + i,
        wide = 1 + Math.sin(sway) * 0.03 * LIVELY;
      shaft.scale.set(wide, 1, wide);
    }
  }

  /** 가로등이 켜진다 */
  light(isOn: boolean) {
    const glow = isOn ? "#ffd35a" : "#fff3c4";
    this.bulbs.color.set(glow);
  }

  /** 돌려 쓰는 재질까지 치운다 */
  dispose() {
    this.wipe();
    this.bulbs.dispose();
    this.haloPaint.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private wipe() {
    const shared: unknown[] = [this.toy, this.bulbs, this.haloPaint];
    this.laid.traverse((each) => {
      if (!(each instanceof THREE.Mesh)) return;
      each.geometry.dispose();
      if (!shared.includes(each.material)) each.material.dispose();
    });
    this.laid.clear();
    for (const veil of this.veils) veil.dispose();
    this.veils.length = 0;
    this.shown = [];
    this.caps.clear();
    this.puffs.length = 0;
    this.shafts.length = 0;
  }

  private addSun(x: number, z: number, r: number) {
    const wide = r + 0.15,
      top = r * 0.8,
      flat = new THREE.CircleGeometry(wide, 36);
    flat.rotateX(-QUARTER);
    const warm = new THREE.MeshBasicMaterial({
      color: "#ffd84a",
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    const spot = new THREE.Mesh(flat, warm);
    spot.position.set(x, 0.03, z);
    const tube = new THREE.CylinderGeometry(top, wide, 3.4, 28, 1, true);
    tube.translate(0, 1.7, 0);
    const beam = new THREE.MeshBasicMaterial({
      color: "#ffe588",
      transparent: true,
      opacity: 0.1,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const shaft = new THREE.Mesh(tube, beam);
    shaft.position.set(x, 0, z);
    this.shafts.push(shaft);
    // 녹은 자리에 핀 꽃
    const flowers = new Solid();
    for (let i = 0; i < 5; i += 1) {
      const angle = i * 2.5 + x,
        far = r * (0.25 + (i % 3) * 0.22),
        fx = Math.cos(angle) * far,
        fz = Math.sin(angle) * far,
        petal = i % 2 ? "#ff9ec4" : "#ffffff";
      flowers
        .ball(0.07, petal, { at: [fx, -0.09, fz], size: [1, 0.4, 1] })
        .ball(0.03, "#ffc93c", { at: [fx, -0.06, fz] });
    }
    const blooms = flowers.mesh(this.toy);
    blooms.castShadow = false;
    blooms.position.set(x, 0, z);
    this.laid.add(spot, shaft, blooms);
  }

  private addSteam(x: number, z: number) {
    const lid = new Solid()
      .tube(0.46, 0.46, 0.03, "#5d667a", { at: [0, -0.08, 0] })
      .ring(0.46, 0.03, "#434b5e", { at: [0, -0.07, 0], turn: [QUARTER, 0, 0] })
      .box([0.56, 0.02, 0.06], "#434b5e", { at: [0, -0.055, 0.12] }, 0.01)
      .box([0.56, 0.02, 0.06], "#434b5e", { at: [0, -0.055, -0.12] }, 0.01)
      .mesh(this.toy);
    lid.position.set(x, 0, z);
    this.laid.add(lid);
    for (let i = 0; i < 4; i += 1) {
      const shape = new THREE.SphereGeometry(0.34, 14, 10),
        mist = new THREE.MeshBasicMaterial({
          color: "#ffffff",
          transparent: true,
          opacity: 0.4,
          depthWrite: false,
        }),
        puff = new THREE.Mesh(shape, mist);
      puff.userData.x = x;
      puff.position.set(x, 0, z);
      this.puffs.push(puff);
      this.laid.add(puff);
    }
  }

  // 뒤와 옆의 집들. 찻길 자리는 비운다
  private addHouses(roadZ: number) {
    const place = (i: number, x: number, z: number, yaw: number) => {
      const home = house(i, this.toy);
      home.position.set(x, 0, z);
      home.rotation.y = yaw;
      this.laid.add(home);
    };
    const back = -EDGE.z - 3.2;
    for (let i = 0; i < 5; i += 1) {
      const x = (i - 2) * 4.5;
      place(i, x, back, 0);
    }
    for (const side of [-1, 1])
      for (let i = 0; i < 4; i += 1) {
        const x = side * (EDGE.x + 3.4),
          z = -8.4 + i * 5.4,
          across = z - roadZ,
          yaw = -side * QUARTER,
          look = i + 2;
        if (Math.abs(across) > 3.6) place(look, x, z, yaw);
      }
  }

  // 둘레의 눈 덮인 울타리(찻길 자리는 비운다)
  private around(roadZ: number, half: number): THREE.Mesh {
    const solid = new Solid(),
      hedge = "#7cc46a",
      out = 0.32,
      wide = EDGE.x * 2 + 1.2;
    for (const z of [-EDGE.z - out, EDGE.z + out])
      solid
        .box([wide, 0.5, 0.5], hedge, { at: [0, 0.1, z] }, 0.16)
        .box([wide, 0.16, 0.56], SNOW, { at: [0, 0.38, z] }, 0.08);
    for (const side of [-1, 1]) {
      const x = side * (EDGE.x + out),
        spans = [
          [-EDGE.z, roadZ - half - 0.2],
          [roadZ + half + 0.2, EDGE.z],
        ];
      for (const [from, to] of spans) {
        const long = to - from,
          z = (from + to) / 2;
        solid
          .box([0.5, 0.5, long], hedge, { at: [x, 0.1, z] }, 0.16)
          .box([0.56, 0.16, long], SNOW, { at: [x, 0.38, z] }, 0.08);
      }
    }
    return solid.mesh(this.toy);
  }
}

/* ─── 내부 ─────────────────────────── */

// 집 한 채. i: 벽·지붕의 색과 키를 고른다
function house(i: number, toy: THREE.Material): THREE.Mesh {
  const wall = WALLS[i % WALLS.length],
    roof = ROOFS[i % ROOFS.length],
    tall = 1.9 + (i % 3) * 0.35,
    middle = tall / 2 - 0.1,
    eaves = tall + 0.5,
    ridge = tall + 0.78,
    chimney = tall + 0.75,
    chimneyTop = tall + 1.13,
    top = new THREE.CylinderGeometry(0.1, 2.5, 1.3, 4, 1),
    cap = new THREE.CylinderGeometry(0.06, 1.75, 0.95, 4, 1),
    corner = Math.PI / 4;
  return new Solid()
    .box([3.2, tall, 2.8], wall, { at: [0, middle, 0] }, 0.12)
    .add(top, roof, { at: [0, eaves, 0], turn: [0, corner, 0] })
    .add(cap, SNOW, { at: [0, ridge, 0], turn: [0, corner, 0] })
    .box([0.62, 1.05, 0.1], roof, { at: [0.75, 0.45, 1.41] }, 0.05)
    .box([0.86, 0.66, 0.08], "#ffe28a", { at: [-0.65, 0.95, 1.41] }, 0.04)
    .box([0.96, 0.12, 0.2], SNOW, { at: [-0.65, 0.6, 1.45] }, 0.05)
    .box([0.36, 0.7, 0.36], "#d98a72", { at: [0.9, chimney, -0.4] }, 0.04)
    .box([0.42, 0.14, 0.42], SNOW, { at: [0.9, chimneyTop, -0.4] }, 0.05)
    .mesh(toy);
}

function blockShape(kind: BlockKind, toy: THREE.Material, paint: string): THREE.Mesh {
  const solid = new Solid();
  if (kind === "tree") {
    solid.tube(0.13, 0.16, 0.5, "#a9744a", { at: [0, 0.15, 0] });
    const tiers = [
      [0.64, 0.66, 0.62],
      [0.52, 0.6, 1.02],
      [0.36, 0.52, 1.4],
    ];
    for (const [r, tall, y] of tiers) {
      const capWide = r * 0.7,
        capTall = tall * 0.66,
        capY = y + tall * 0.2,
        leaf = new THREE.ConeGeometry(r, tall, 16),
        snow = new THREE.ConeGeometry(capWide, capTall, 16);
      solid.add(leaf, "#5fc08a", { at: [0, y, 0] });
      solid.add(snow, SNOW, { at: [0, capY, 0] });
    }
    solid.ball(0.08, "#ffd23f", { at: [0, 1.7, 0] });
  } else if (kind === "lamp") {
    solid
      .tube(0.17, 0.22, 0.16, "#3f6b57", { at: [0, 0.02, 0] })
      .tube(0.05, 0.06, 1.8, "#3f6b57", { at: [0, 0.95, 0] })
      .tube(0.12, 0.09, 0.08, "#3f6b57", { at: [0, 1.85, 0] })
      .tube(0.05, 0.22, 0.12, SNOW, { at: [0, 2.22, 0] });
  } else if (kind === "post") {
    solid
      .box([0.12, 0.6, 0.12], "#a9744a", { at: [0, 0.2, 0] }, 0.03)
      .box([0.62, 0.62, 0.46], "#e8504f", { at: [0, 0.72, 0] }, 0.16)
      .box([0.34, 0.05, 0.04], "#7a2320", { at: [0, 0.8, 0.23] }, 0.02)
      .box([0.62, 0.16, 0.48], SNOW, { at: [0, 1.05, 0] }, 0.08);
  } else if (kind === "bench") {
    solid
      .box([1.5, 0.09, 0.36], "#e0a064", { at: [0, 0.4, 0.08] }, 0.04)
      .box([1.5, 0.3, 0.08], "#e0a064", { at: [0, 0.68, -0.16], turn: [-0.14, 0, 0] }, 0.04)
      .box([1.36, 0.12, 0.32], SNOW, { at: [0, 0.48, 0.09] }, 0.06)
      .box([1.44, 0.1, 0.14], SNOW, { at: [0, 0.86, -0.19] }, 0.05)
      .box([0.09, 0.42, 0.34], "#3f6b57", { at: [0.58, 0.18, 0.05] }, 0.03)
      .box([0.09, 0.42, 0.34], "#3f6b57", { at: [-0.58, 0.18, 0.05] }, 0.03);
  } else {
    solid
      .box([2.3, 0.56, 1.32], paint, { at: [0, 0.46, 0] }, 0.2)
      .box([1.36, 0.56, 1.14], paint, { at: [0, 0.92, 0] }, 0.18)
      .box([1.42, 0.32, 0.9], "#cfeaff", { at: [0, 0.95, 0] }, 0.08)
      .box([0.96, 0.32, 1.18], "#cfeaff", { at: [0, 0.95, 0] }, 0.08)
      .ball(0.1, "#fff3a8", { at: [1.13, 0.52, 0.4] })
      .ball(0.1, "#fff3a8", { at: [1.13, 0.52, -0.4] });
    for (const x of [0.68, -0.68])
      for (const z of [0.56, -0.56])
        solid
          .tube(0.25, 0.25, 0.2, "#3a4152", { at: [x, 0.17, z], turn: [QUARTER, 0, 0] })
          .tube(0.11, 0.11, 0.22, "#ffffff", { at: [x, 0.17, z], turn: [QUARTER, 0, 0] });
  }
  return solid.mesh(toy);
}
