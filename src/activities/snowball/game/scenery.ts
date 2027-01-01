import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { Solid } from "@/lib/game-kit/solid";

import { LIVELY } from "./math";
import type { Town, Wear } from "./town";
import { EDGE } from "./town";
import { wearShape } from "./wears";

// 마당의 그림: 둘레의 집과 울타리는 늘 같고, 볕 든 땅과 눈사람에게 줄 것은 판마다 새로 놓는다

const SNOW = "#f6f9ff",
  BRIGHT = "#caf15e",
  QUARTER = Math.PI / 2;
const ROOFS = ["#ff8a7a", "#7fb8ff", "#ffc65c", "#b79bff", "#6fd3a8"] as const,
  WALLS = ["#fff0d9", "#ffe1ea", "#e4f3ff", "#fff6c9", "#ece4ff"] as const;

interface Shown {
  wear: Wear;
  mesh: THREE.Mesh;
  halo: THREE.Mesh;
  size: number;
}

/** 마당 */
export class Scenery {
  readonly root = new THREE.Group();
  private readonly laid = new THREE.Group();
  private shown: Shown[] = [];
  private readonly shafts: THREE.Mesh[] = [];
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
    // 마당 밖으로 이어지는 젖은 길
    this.roadside = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 2.7),
      new THREE.MeshStandardMaterial({ color: "#5f6b84", roughness: 0.6 }),
    );
    this.roadside.rotation.x = -Math.PI / 2;
    this.roadside.position.y = -0.16;
    this.roadside.receiveShadow = true;
    this.root.add(land, this.roadside, this.laid);
  }

  /** 새 마당을 놓는다 */
  lay(town: Town) {
    this.wipe();
    const { road } = town;
    this.roadside.position.z = road.z;
    const around = this.around(road.z, road.half);
    this.laid.add(around);
    this.addHouses(road.z);
    for (const patch of town.patches) this.addSun(patch.x, patch.z, patch.r);
    for (const wear of town.wears) {
      const mesh = wearShape(wear.kind, this.toy),
        ring = new THREE.RingGeometry(0.42, 0.5, 28);
      ring.rotateX(-QUARTER);
      const halo = new THREE.Mesh(ring, this.haloPaint);
      mesh.position.set(wear.x, 0, wear.z);
      mesh.rotation.y = wear.turn;
      halo.position.set(wear.x, 0.025, wear.z);
      this.laid.add(mesh, halo);
      this.shown.push({ wear, mesh, halo, size: 1 });
    }
  }

  /** 줄 것은 고리를 두르고 들썩인다. 주우면 사라진다 */
  update(dt: number, time: number, isOver: boolean) {
    for (const one of this.shown) {
      const { wear, mesh, halo } = one,
        isThere = !wear.isTaken && !isOver,
        phase = time * 5 + wear.id,
        wave = Math.sin(phase),
        bob = Math.abs(wave) * 0.09 * LIVELY,
        aim = isThere ? 1 : 0;
      one.size += (aim - one.size) * ease(12, dt);
      mesh.visible = one.size > 0.02;
      const size = Math.max(0.01, one.size);
      mesh.scale.setScalar(size);
      mesh.position.y = bob;
      halo.visible = isThere;
    }
    for (const [i, shaft] of this.shafts.entries()) {
      const sway = time * 0.8 + i,
        wide = 1 + Math.sin(sway) * 0.03 * LIVELY;
      shaft.scale.set(wide, 1, wide);
    }
  }

  /** 돌려 쓰는 재질까지 치운다 */
  dispose() {
    this.wipe();
    this.haloPaint.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private wipe() {
    const shared: unknown[] = [this.toy, this.haloPaint];
    this.laid.traverse((each) => {
      if (!(each instanceof THREE.Mesh)) return;
      each.geometry.dispose();
      if (!shared.includes(each.material)) each.material.dispose();
    });
    this.laid.clear();
    this.shown = [];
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
