import * as THREE from "three";

import {
  BARK,
  BULB,
  CLEARING,
  GRASS,
  GROUND,
  HEARTWOOD,
  RINGS,
  STONE,
  TENT,
  TENT_STRIPE,
} from "./palette";

// 캠핑장: 흙바닥의 빈터, 장작 패는 그루터기, 아직 불이 없는 화덕, 장작을 쌓는 틀, 뒤의 텐트와 줄에 매단 전구

/** 눕힌 각(라디안) */
const LYING = Math.PI / 2,
  FULL_TURN = Math.PI * 2;
/** 그루터기 윗면의 높이(m) — 통나무가 여기 선다 */
export const STUMP_TOP = 0.34;
/** 화덕의 자리(m) — 그루터기 앞 */
export const PIT_Z = 1.95;
/** 장작을 쌓는 자리(그루터기 앞 오른쪽): 가운데 가로 자리·깊이·한 줄에 놓는 수·앞뒤로 놓는 줄 수·장작 사이·장작의 길이(m) */
export const RACK = { x: 0.87, z: 0.78, perRow: 5, deep: 3, gap: 0.135, long: 0.4 } as const;

/** 캠핑장의 배경 소품 */
export class Camp {
  readonly root = new THREE.Group();
  private readonly solids: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly bulbs: THREE.MeshBasicMaterial;
  private readonly lit = new THREE.Color(BULB);
  private readonly dim = new THREE.Color("#b98a5a");

  constructor() {
    this.bulbs = new THREE.MeshBasicMaterial({ color: this.dim, fog: false });
    this.addGround();
    this.addStump();
    this.addPit();
    this.addRack();
    this.addTent();
    this.addBulbs();
    this.addGrass();
  }

  /** 밤이 될수록 전구가 밝아진다(0..1) */
  setNight(night: number) {
    const glow = 0.35 + night * 0.65;
    this.bulbs.color.copy(this.dim).lerp(this.lit, glow);
  }

  /** 치운다 */
  dispose() {
    for (const solid of this.solids) {
      solid.geometry.dispose();
      solid.material.dispose();
    }
    for (const texture of this.textures) texture.dispose();
    this.root.removeFromParent();
  }

  /* ─── 내부 ─────────────────────────── */

  private put(geometry: THREE.BufferGeometry, material: THREE.Material, isCasting = true) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = isCasting;
    mesh.receiveShadow = true;
    this.root.add(mesh);
    this.solids.push(mesh);
    return mesh;
  }

  // 바닥: 그루터기 둘레는 밝은 흙, 멀어질수록 어두워져 숲 그늘에 묻힌다
  private addGround() {
    const map = groundTexture();
    this.textures.push(map);
    const disc = new THREE.CircleGeometry(26, 48),
      soil = new THREE.MeshStandardMaterial({ map, roughness: 1 });
    soil.envMapIntensity = 0.1;
    const ground = this.put(disc, soil, false);
    ground.rotation.x = -Math.PI / 2;
  }

  private addStump() {
    const map = stumpTopTexture();
    this.textures.push(map);
    const bark = new THREE.MeshStandardMaterial({ color: "#6f452b", roughness: 0.95 }),
      top = new THREE.MeshStandardMaterial({ map, roughness: 0.8 });
    const trunk = new THREE.CylinderGeometry(0.44, 0.54, STUMP_TOP, 24, 1, true),
      lid = new THREE.CircleGeometry(0.44, 24);
    const body = this.put(trunk, bark);
    body.position.y = STUMP_TOP / 2;
    const face = this.put(lid, top, false);
    face.rotation.x = -Math.PI / 2;
    face.position.y = STUMP_TOP;
    // 뿌리가 땅을 움켜쥔다
    for (let i = 0; i < 5; i += 1) {
      const angle = (i / 5) * Math.PI * 2 + 0.95,
        cone = new THREE.ConeGeometry(0.16, 0.5, 8),
        root = this.put(cone, bark);
      const x = Math.cos(angle) * 0.52,
        z = Math.sin(angle) * 0.52;
      root.position.set(x, 0.07, z);
      root.rotation.set(LYING, 0, 0);
      root.rotation.y = -angle + Math.PI / 2;
      root.rotation.order = "YXZ";
    }
  }

  // 화덕: 돌을 둥글게 놓고 가운데는 재
  private addPit() {
    const rock = new THREE.MeshStandardMaterial({
        color: STONE,
        roughness: 0.9,
        flatShading: true,
      }),
      ash = new THREE.MeshStandardMaterial({ color: "#3d3138", roughness: 1 });
    const bed = new THREE.CircleGeometry(0.5, 20),
      floor = this.put(bed, ash, false);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0.012, PIT_Z);
    const count = 10;
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2,
        size = 0.13 + (i % 3) * 0.022,
        lump = new THREE.DodecahedronGeometry(size, 0),
        stone = this.put(lump, rock);
      const x = Math.cos(angle) * 0.56,
        z = PIT_Z + Math.sin(angle) * 0.56;
      stone.position.set(x, 0.07, z);
      const turn = i * 1.7;
      stone.rotation.set(i, turn, 0);
      stone.scale.y = 0.75;
    }
  }

  // 장작 자리: 장작 밑에 까는 가로대(앞뒤 줄마다 둘)
  private addRack() {
    const timber = new THREE.MeshStandardMaterial({ color: BARK, roughness: 0.9 });
    const wide = RACK.perRow * RACK.gap + 0.08,
      back = RACK.z - ((RACK.deep - 1) * RACK.long) / 2;
    for (let row = 0; row < RACK.deep; row += 1) {
      for (const shift of [-0.1, 0.1]) {
        const beam = new THREE.BoxGeometry(wide, 0.04, 0.04),
          rail = this.put(beam, timber);
        const z = back + row * RACK.long + shift;
        rail.position.set(RACK.x, 0.02, z);
      }
    }
  }

  // 네모뿔 텐트: 줄무늬 천, 앞은 열려 있다
  private addTent() {
    const map = tentTexture();
    this.textures.push(map);
    const cloth = new THREE.MeshStandardMaterial({
        map,
        color: "#d9c2a0",
        roughness: 0.9,
        flatShading: true,
      }),
      inside = new THREE.MeshBasicMaterial({ color: "#3b2550", fog: false });
    const pyramid = new THREE.ConeGeometry(1.15, 1.35, 4, 1),
      tent = this.put(pyramid, cloth);
    tent.position.set(-1.75, 0.675, -3.3);
    tent.rotation.y = Math.PI / 4 + 0.35;
    // 문: 앞쪽 면에 반쯤 박힌 어두운 작은 뿔
    const hollow = new THREE.ConeGeometry(0.42, 0.85, 4, 1),
      door = this.put(hollow, inside, false);
    door.position.set(-1.52, 0.425, -2.72);
    door.rotation.y = tent.rotation.y;
  }

  // 장대 사이에 건 줄 전구 — 늘어진 줄을 따라
  private addBulbs() {
    const ball = new THREE.SphereGeometry(0.06, 10, 8);
    const count = 9,
      mesh = new THREE.InstancedMesh(ball, this.bulbs, count),
      matrix = new THREE.Matrix4();
    const hang = (t: number) => {
      const x = (t - 0.5) * 6.2,
        sag = (t - 0.5) * (t - 0.5) * 4;
      const y = 1.72 + sag * 0.5;
      return new THREE.Vector3(x, y, -2.2);
    };
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= 20; i += 1) {
      const t = i / 20,
        point = hang(t);
      points.push(point);
    }
    for (let i = 0; i < count; i += 1) {
      const t = (i + 0.5) / count,
        at = hang(t),
        y = at.y - 0.07;
      matrix.makeTranslation(at.x, y, at.z);
      mesh.setMatrixAt(i, matrix);
    }
    mesh.frustumCulled = false;
    this.root.add(mesh);
    this.solids.push(mesh);
    const dark = new THREE.MeshBasicMaterial({ color: "#3b2550", fog: false });
    const curve = new THREE.CatmullRomCurve3(points),
      cord = new THREE.TubeGeometry(curve, 20, 0.012, 4);
    this.put(cord, dark, false);
    for (const end of [0, 1]) {
      const top = hang(end),
        pole = new THREE.CylinderGeometry(0.035, 0.045, top.y, 6),
        post = this.put(pole, dark, false);
      const middle = top.y / 2;
      post.position.set(top.x, middle, top.z);
    }
  }

  private addGrass() {
    const blade = new THREE.ConeGeometry(0.035, 0.2, 4),
      green = new THREE.MeshStandardMaterial({ color: GRASS, roughness: 1 });
    const count = 90,
      mesh = new THREE.InstancedMesh(blade, green, count),
      dummy = new THREE.Object3D();
    let state = 41;
    const rand = () => {
      state = (state * 16807) % 2147483647;
      return state / 2147483647;
    };
    for (let i = 0; i < count; i += 1) {
      const angle = rand() * Math.PI * 2,
        far = 1.5 + rand() * 6,
        size = 0.7 + rand() * 0.9;
      const x = Math.cos(angle) * far,
        z = Math.sin(angle) * far * 0.7 - 2.4;
      const y = 0.1 * size,
        leanX = rand() * 0.5 - 0.25,
        leanZ = rand() * 0.5 - 0.25;
      dummy.position.set(x, y, z);
      dummy.rotation.set(leanX, 0, leanZ);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.receiveShadow = true;
    this.root.add(mesh);
    this.solids.push(mesh);
  }
}

/* ─── 내부 ─────────────────────────── */

function groundTexture(): THREE.CanvasTexture {
  const size = 512,
    half = size / 2;
  const pad = document.createElement("canvas");
  pad.width = size;
  pad.height = size;
  const pen = pad.getContext("2d");
  if (pen) {
    // 그루터기 둘레가 가장 밝고, 멀어질수록 숲 그늘의 보랏빛에 묻힌다
    const glow = pen.createRadialGradient(half, half, 4, half, half, half);
    glow.addColorStop(0, CLEARING);
    glow.addColorStop(0.1, "#d08c52");
    glow.addColorStop(0.24, GROUND);
    glow.addColorStop(0.5, "#5a3550");
    glow.addColorStop(1, "#3b2550");
    pen.fillStyle = glow;
    pen.fillRect(0, 0, size, size);
  }
  const map = new THREE.CanvasTexture(pad);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// 도끼 자국이 난 그루터기의 윗면
function stumpTopTexture(): THREE.CanvasTexture {
  const size = 256,
    half = size / 2;
  const pad = document.createElement("canvas");
  pad.width = size;
  pad.height = size;
  const pen = pad.getContext("2d");
  if (pen) {
    pen.fillStyle = HEARTWOOD;
    pen.fillRect(0, 0, size, size);
    pen.strokeStyle = RINGS;
    pen.lineWidth = 4;
    for (let r = 14; r < half; r += 17) {
      pen.beginPath();
      pen.arc(half, half, r, 0, FULL_TURN);
      pen.stroke();
    }
    pen.strokeStyle = "#8a5a32";
    pen.lineWidth = 5;
    pen.lineCap = "round";
    for (const [x, y, dx, dy] of [
      [86, 100, 40, 14],
      [140, 150, 44, -18],
      [96, 168, 30, 22],
    ]) {
      pen.beginPath();
      pen.moveTo(x, y);
      const toX = x + dx,
        toY = y + dy;
      pen.lineTo(toX, toY);
      pen.stroke();
    }
  }
  const map = new THREE.CanvasTexture(pad);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function tentTexture(): THREE.CanvasTexture {
  const size = 128;
  const pad = document.createElement("canvas");
  pad.width = size;
  pad.height = size;
  const pen = pad.getContext("2d");
  if (pen) {
    pen.fillStyle = TENT;
    pen.fillRect(0, 0, size, size);
    pen.fillStyle = TENT_STRIPE;
    for (let x = 0; x < size; x += 32) pen.fillRect(x, 0, 14, size);
  }
  const map = new THREE.CanvasTexture(pad);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
