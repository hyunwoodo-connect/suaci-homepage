import * as THREE from "three";

import * as C from "./palette";
import { Solid, toyMaterial } from "./solid";

// 아침 베란다: 크림과 민트 타일, 흰 난간 벽, 그 너머 뿌연 아파트와 구름, 벽 위의 화분, 건조대의 빨래.
// 재활용 더미에 가려 있다가 치울수록 드러난다

/** 난간 벽이 선 깊이(m) */
const WALL_Z = -2.3;
/** 기둥이 선 깊이(m)와, 봉을 옆으로 눕히는 각 */
const PILLAR_Z = WALL_Z + 0.1,
  LYING = Math.PI / 2;
/** 타일 한 장(m) */
const TILE = 0.62;

/** 베란다 */
export class Veranda {
  readonly root = new THREE.Group();
  private readonly laundry = new THREE.Group();
  private readonly owned: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];
  private time = 0;

  constructor() {
    const toy = toyMaterial(0.7);
    this.owned.push(toy);
    const floor = this.floor(),
      wallShape = buildWalls(),
      plantShape = buildPlants(),
      clothShape = buildLaundry(),
      townShape = buildTown();
    this.root.add(floor);
    const walls = this.mesh(wallShape, toy);
    walls.receiveShadow = true;
    const plants = this.mesh(plantShape, toy);
    plants.castShadow = true;
    const clothes = this.mesh(clothShape, toy);
    clothes.castShadow = true;
    this.laundry.position.set(0, 3.5, -1.55);
    this.laundry.add(clothes);
    const far = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.owned.push(far);
    const town = this.mesh(townShape, far);
    this.root.add(walls, plants, this.laundry, town);
  }

  /** 한 프레임: 빨래가 바람에 살랑인다 */
  update(dt: number) {
    this.time += dt;
    const phase = this.time * 1.3;
    this.laundry.rotation.x = Math.sin(phase) * 0.05;
  }

  /** 치운다 */
  dispose() {
    for (const thing of this.owned) thing.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private mesh(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
    this.owned.push(geometry);
    return new THREE.Mesh(geometry, material);
  }

  // 타일 바닥: 크림과 민트가 엇갈린다
  private floor(): THREE.Mesh {
    const pad = document.createElement("canvas");
    pad.width = 128;
    pad.height = 128;
    const pen = pad.getContext("2d");
    if (pen) {
      pen.fillStyle = C.TILE_GROUT;
      pen.fillRect(0, 0, 128, 128);
      const cells: readonly (readonly [number, number, string])[] = [
        [0, 0, C.TILE_LIGHT],
        [64, 0, C.TILE_MINT],
        [0, 64, C.TILE_MINT],
        [64, 64, C.TILE_LIGHT],
      ];
      for (const [x, y, color] of cells) {
        pen.fillStyle = color;
        pen.beginPath();
        const left = x + 2,
          top = y + 2;
        pen.roundRect(left, top, 60, 60, 5);
        pen.fill();
      }
    }
    const map = new THREE.CanvasTexture(pad);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 8;
    const wide = 16,
      deep = 9;
    const across = wide / TILE / 2,
      along = deep / TILE / 2;
    map.repeat.set(across, along);
    const geometry = new THREE.PlaneGeometry(wide, deep),
      material = new THREE.MeshStandardMaterial({ map, roughness: 0.62 });
    material.envMapIntensity = 0.35;
    this.owned.push(map, material);
    const floor = this.mesh(geometry, material);
    floor.rotation.x = -Math.PI / 2;
    floor.position.z = WALL_Z + deep / 2;
    floor.receiveShadow = true;
    return floor;
  }
}

/* ─── 내부 ─────────────────────────── */

// 허리 높이 난간 벽과 그 위의 쇠 난간, 양옆 기둥
function buildWalls(): THREE.BufferGeometry {
  const solid = new Solid();
  solid.box([16, 1.02, 0.24], C.WALL, { at: [0, 0.51, WALL_Z] }, 0.04);
  solid.box([16, 0.07, 0.34], C.RAIL, { at: [0, 1.05, WALL_Z] }, 0.02);
  solid.box([16, 0.06, 0.07], C.RAIL, { at: [0, 1.62, WALL_Z] }, 0.02);
  for (let x = -7.8; x <= 7.8; x += 0.3) {
    const bar = new THREE.CylinderGeometry(0.016, 0.016, 0.56, 6);
    solid.add(bar, C.RAIL, { at: [x, 1.34, WALL_Z] });
  }
  for (const x of [-4.1, 4.1]) solid.box([0.5, 6, 0.6], C.WALL, { at: [x, 3, PILLAR_Z] }, 0.05);
  // 빨래 건조대의 봉
  solid.tube(0.026, 0.026, 8.4, C.POLE, { at: [0, 3.5, -1.55], turn: [0, 0, LYING] });
  return solid.build();
}

// 벽 위와 바닥의 화분
function buildPlants(): THREE.BufferGeometry {
  const solid = new Solid();
  const pots: readonly (readonly [number, number, number, number])[] = [
    [-1.12, 1.08, WALL_Z, 0.8],
    [1.2, 1.08, WALL_Z, 0.95],
    [0.72, 1.08, WALL_Z, 0.6],
    [-2.35, 0, -1.5, 1.5],
    [2.5, 0, -1.3, 1.7],
    [3.2, 0, -0.2, 1.2],
  ];
  for (const [x, y, z, size] of pots) {
    const tall = 0.26 * size,
      wide = 0.17 * size;
    const foot = wide * 0.72,
      lip = wide * 1.08,
      lipTall = tall * 0.2,
      middle = y + tall / 2,
      brim = y + tall * 0.94;
    solid.tube(wide, foot, tall, C.POT, { at: [x, middle, z] });
    solid.tube(lip, lip, lipTall, C.POT, { at: [x, brim, z] });
    const leaves: readonly (readonly [number, number, number, number])[] = [
      [0, 0.34, 0, 0.24],
      [-0.17, 0.25, 0.04, 0.17],
      [0.18, 0.28, -0.03, 0.18],
      [0.05, 0.52, 0.02, 0.15],
    ];
    leaves.forEach(([lx, ly, lz, r], i) => {
      const color = i % 2 ? C.LEAF_DARK : C.LEAF;
      const big = r * size,
        px = x + lx * size,
        py = y + tall + ly * size,
        pz = z + lz * size;
      solid.ball(big, color, { at: [px, py, pz] });
    });
  }
  return solid.build();
}

// 건조대의 빨래(봉 기준): 수건, 티셔츠, 짝짝이 양말 — 한 짝은 라임색
function buildLaundry(): THREE.BufferGeometry {
  const solid = new Solid();
  solid.box([0.62, 0.74, 0.03], 0xfff4d6, { at: [-2.25, -0.4, 0] }, 0.012);
  solid.box([0.62, 0.09, 0.034], 0x8fd4c1, { at: [-2.25, -0.62, 0] }, 0.012);
  solid.box([0.56, 0.6, 0.03], 0xffffff, { at: [1.75, -0.36, 0] }, 0.012);
  solid.box([0.2, 0.22, 0.03], 0xffffff, { at: [1.4, -0.16, 0], turn: [0, 0, 0.5] }, 0.012);
  solid.box([0.2, 0.22, 0.03], 0xffffff, { at: [2.1, -0.16, 0], turn: [0, 0, -0.5] }, 0.012);
  const socks: readonly (readonly [number, number])[] = [
    [2.75, 0xd2f074],
    [3.05, 0xff9fb8],
  ];
  for (const [x, color] of socks) {
    solid.box([0.13, 0.34, 0.05], color, { at: [x, -0.2, 0] }, 0.02);
    const toe = x + 0.06;
    solid.box([0.24, 0.13, 0.05], color, { at: [toe, -0.38, 0] }, 0.02);
  }
  return solid.build();
}

// 난간 너머: 뿌연 아파트들과 구름
function buildTown(): THREE.BufferGeometry {
  const solid = new Solid();
  const towers: readonly (readonly [number, number, number])[] = [
    [-11, 9, 3.4],
    [-6.5, 12, 3],
    [-2.5, 7.5, 3.6],
    [2.2, 10.5, 3.2],
    [6.8, 8.5, 3.8],
    [11.5, 11.5, 3],
  ];
  for (const [x, tall, wide] of towers) {
    const middle = tall / 2 - 6;
    solid.box([wide, tall, 1], C.TOWER, { at: [x, middle, -30] }, 0.1);
  }
  const clouds: readonly (readonly [number, number, number])[] = [
    [-5, 9.5, 1.6],
    [-3.6, 9.2, 1.1],
    [4.4, 11.4, 1.8],
    [6.2, 11, 1.2],
    [0.5, 14, 1.3],
  ];
  for (const [x, y, r] of clouds)
    solid.ball(r, C.CLOUD, { at: [x, y, -36], size: [1.5, 0.6, 0.3] });
  return solid.build();
}
