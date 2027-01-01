import * as THREE from "three";

import { swing } from "@/lib/game-kit/maths";
import { pick } from "@/lib/game-kit/random";

import { Clay, clayMaterial, clayMesh } from "./clay";
import { CORAL, FLAVORS } from "./flavors";
import { randomFrom } from "./noise";
import { plainScoop } from "./scoops";

// 아이스크림 가게: 인형의 집처럼 앞이 트였다. 분홍 타일 벽·진열장·전등, 그리고 탑이 자라면 뚫릴 천장.
// 게임 중 폰에서는 가운데 3m 남짓만 보이고, 탑 전체를 보여 줄 때 가게와 골목이 다 드러난다

/** 천장의 높이(m) */
export const CEILING = 6.2;
/** 가게의 반 너비·뒷벽과 앞의 z(m) */
const HALF = 3.7,
  BACK = -1.9,
  FRONT = 1.7;
const WIDTH = HALF * 2,
  DEPTH = FRONT - BACK,
  MIDDLE = (FRONT + BACK) / 2,
  HALF_HEIGHT = CEILING / 2;
/** 뚫리는 자리의 반 너비(m) */
const HOLE = 1.62;
const SLAB = 0.3;
/** 뚫린 천장 조각이 사라지기까지(초) */
const DEBRIS_SECONDS = 1.6;

interface Chunk {
  mesh: THREE.Mesh;
  home: THREE.Vector3;
  speed: THREE.Vector3;
}

/** 아이스크림 가게 */
export class Shop {
  readonly root = new THREE.Group();
  private readonly toy = clayMaterial(0.5);
  private readonly shiny = clayMaterial(0.22);
  private readonly plaster = clayMaterial(0.8);
  private readonly textures: THREE.Texture[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly chunks: Chunk[] = [];
  private readonly lamps: THREE.Mesh[] = [];
  private brokenFor = -1;
  private time = 0;

  constructor(cream: THREE.Material) {
    // 아래에서 보는 천장은 늘 그늘이라, 조금 스스로 밝다
    this.plaster.emissive.set("#ffc9b8");
    this.plaster.emissiveIntensity = 0.3;
    this.addRoom();
    const wooden = clayMesh(furniture, this.toy),
      shiny = clayMesh(glazed, this.shiny);
    this.root.add(wooden, shiny);
    this.addIceCream(cream);
    this.addCeiling();
    for (const x of [-1.12, 1.12, -2.75, 2.75]) {
      const lamp = clayMesh(lampShape, this.shiny);
      lamp.position.set(x, CEILING, -0.95);
      this.lamps.push(lamp);
      this.root.add(lamp);
    }
  }

  get isBroken(): boolean {
    return this.brokenFor >= 0;
  }

  /** 스쿠퍼가 천장을 들이받는다 */
  breakCeiling() {
    if (this.isBroken) return;
    this.brokenFor = 0;
    for (const { speed, home } of this.chunks) {
      speed.x = home.x * 1.1;
      speed.y = 4.2 + Math.random() * 1.6;
      speed.z = 0.6 + Math.random() * 1.2;
    }
  }

  /** 천장을 도로 붙인다 */
  reset() {
    this.brokenFor = -1;
    for (const { mesh, home } of this.chunks) {
      mesh.visible = true;
      mesh.position.copy(home);
      mesh.rotation.set(0, 0, 0);
      mesh.scale.setScalar(1);
    }
  }

  update(dt: number) {
    this.time += dt;
    const calm = this.brokenFor * -1.4,
      shaken = this.isBroken ? Math.exp(calm) * 0.35 : 0;
    this.lamps.forEach((lamp, i) => {
      lamp.rotation.z = swing(this.time, 2.2, i) * (0.018 + shaken);
    });
    if (this.brokenFor < 0 || this.brokenFor > DEBRIS_SECONDS) return;
    this.brokenFor += dt;
    const isGone = this.brokenFor > DEBRIS_SECONDS;
    // 사라지기 직전에 작아진다
    const left = (DEBRIS_SECONDS - this.brokenFor) * 3,
      size = THREE.MathUtils.clamp(left, 0.01, 1);
    this.chunks.forEach(({ mesh, speed }, i) => {
      speed.y -= 10 * dt;
      mesh.position.addScaledVector(speed, dt);
      mesh.rotation.x += (2 + i) * dt;
      mesh.rotation.z += (i % 2 ? 2.4 : -2.8) * dt;
      mesh.visible = !isGone;
      mesh.scale.setScalar(size);
    });
  }

  dispose() {
    this.root.traverse((c) => {
      if (c instanceof THREE.Mesh) c.geometry.dispose();
    });
    for (const texture of this.textures) texture.dispose();
    for (const material of [...this.materials, this.toy, this.shiny, this.plaster])
      material.dispose();
    this.root.removeFromParent();
  }

  /* ─── 내부 ─────────────────────────── */

  private addRoom() {
    const tiles = floorTexture(),
      stripes = wallTexture();
    const floor = this.addBoard(tiles, WIDTH, DEPTH, 0.45);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0.004, MIDDLE);
    const wall = this.addBoard(stripes, WIDTH, CEILING, 0.5);
    wall.position.set(0, HALF_HEIGHT, BACK);
  }

  private addBoard(map: THREE.Texture, width: number, height: number, roughness: number) {
    const material = new THREE.MeshStandardMaterial({ map, roughness });
    material.envMapIntensity = 0.4;
    this.textures.push(map);
    this.materials.push(material);
    const plane = new THREE.PlaneGeometry(width, height);
    const board = new THREE.Mesh(plane, material);
    board.receiveShadow = true;
    this.root.add(board);
    return board;
  }

  // 진열장 안의 통마다 소복한 아이스크림
  private addIceCream(cream: THREE.Material) {
    const clay = new Clay();
    for (let i = 0; i < 9; i += 1) {
      const { base, deep } = FLAVORS[(i * 2 + 1) % FLAVORS.length];
      const seed = i + 11;
      const mound = plainScoop(base, deep, seed, 28);
      const x = (i - 4) * 0.62;
      mound.scale(0.66, 0.5, 0.62);
      mound.translate(x, 1.19, -1.02);
      clay.push(mound);
    }
    const mounds = clay.build();
    const mesh = new THREE.Mesh(mounds, cream);
    mesh.receiveShadow = true;
    this.root.add(mesh);
  }

  private addCeiling() {
    const depth = DEPTH + 0.1,
      brim = depth + 0.06,
      z = MIDDLE;
    const slab = new Clay();
    const wide = HALF + 0.12 - HOLE;
    for (const side of [-1, 1]) {
      const x = side * (HOLE + wide / 2);
      slab.box([wide, SLAB, depth], {
        color: "#fff3e6",
        at: [x, CEILING + SLAB / 2, z],
      });
      slab.box([wide, 0.1, brim], {
        color: CORAL,
        at: [x, CEILING + SLAB + 0.05, z],
      });
      // 부서진 가장자리
      for (let i = 0; i < 5; i += 1) {
        const size = 0.17 + (i % 3) * 0.04;
        const crumb = new THREE.TetrahedronGeometry(size);
        slab.add(crumb, {
          color: i % 2 ? "#fff3e6" : "#f3cdbb",
          at: [side * (HOLE - 0.03), CEILING + 0.1 + (i % 2) * 0.12, BACK + 0.4 + i * 0.6],
          turn: [i, i * 2, side],
        });
      }
    }
    const edge = clayMesh(slab, this.plaster);
    // 천장이 그림자를 드리우면 가게가 통째로 어두워진다
    edge.castShadow = false;
    this.root.add(edge);
    const count = 5,
      width = (HOLE * 2) / count;
    for (let i = 0; i < count; i += 1) {
      const clay = new Clay();
      clay.box([width, SLAB, depth], { color: "#fff3e6" });
      clay.box([width, 0.1, brim], {
        color: CORAL,
        at: [0, SLAB / 2 + 0.05, 0],
      });
      const mesh = clayMesh(clay, this.plaster);
      mesh.castShadow = false;
      const x = (i - 2) * width,
        y = CEILING + SLAB / 2;
      const home = new THREE.Vector3(x, y, z);
      mesh.position.copy(home);
      const speed = new THREE.Vector3();
      this.chunks.push({ mesh, home, speed });
      this.root.add(mesh);
    }
  }
}

/* ─── 내부 ─────────────────────────── */

function boardTexture(
  width: number,
  height: number,
  draw: (pen: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const pad = document.createElement("canvas");
  pad.width = width;
  pad.height = height;
  const pen = pad.getContext("2d");
  if (pen) draw(pen);
  const texture = new THREE.CanvasTexture(pad);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// 민트와 바닐라의 바둑판 바닥
function floorTexture(): THREE.CanvasTexture {
  const columns = 16,
    rows = 8,
    size = 64;
  return boardTexture(columns * size, rows * size, (pen) => {
    const shine = size - 6;
    for (let column = 0; column < columns; column += 1)
      for (let row = 0; row < rows; row += 1) {
        const x = column * size,
          y = row * size,
          shineX = x + 3,
          shineY = y + 3;
        pen.fillStyle = (column + row) % 2 ? "#8fd6bf" : "#fff4dc";
        pen.fillRect(x, y, size, size);
        pen.fillStyle = "rgba(255,255,255,.35)";
        pen.fillRect(shineX, shineY, shine, 3);
      }
  });
}

// 아래는 반짝이는 분홍 타일, 위는 크림색 바탕의 굵은 세로줄
function wallTexture(): THREE.CanvasTexture {
  const width = 1480,
    height = 1140,
    tileTop = 560,
    size = 74;
  const tilesTall = height - tileTop,
    tile = size - 4,
    shine = size - 30,
    band = tileTop - 22,
    trim = tileTop - 28;
  const random = randomFrom(21);
  return boardTexture(width, height, (pen) => {
    pen.fillStyle = "#fff0da";
    pen.fillRect(0, 0, width, height);
    pen.fillStyle = "#ffdfd0";
    for (let x = 0; x < width; x += size * 2) pen.fillRect(x, 0, size, tileTop);
    pen.fillStyle = "#f6a3b4";
    pen.fillRect(0, tileTop, width, tilesTall);
    const tints = ["#ffcfd8", "#ffc8d3", "#ffd6dd", "#ffc2cf"];
    for (let y = tileTop; y < height; y += size)
      for (let x = 0; x < width; x += size) {
        pen.fillStyle = pick(tints, random);
        pen.beginPath();
        const tileX = x + 2,
          tileY = y + 2,
          shineX = x + 9,
          shineY = y + 9;
        pen.roundRect(tileX, tileY, tile, tile, 7);
        pen.fill();
        pen.fillStyle = "rgba(255,255,255,.42)";
        pen.beginPath();
        pen.roundRect(shineX, shineY, shine, 6, 3);
        pen.fill();
      }
    pen.fillStyle = "#6fc7ac";
    pen.fillRect(0, band, width, 24);
    pen.fillStyle = "#fff8ec";
    pen.fillRect(0, trim, width, 7);
  });
}

// 진열장의 몸통·선반·간판·골목
function furniture(): Clay {
  const clay = new Clay();
  // 길과 계단
  clay.box([70, 0.4, 18], { color: "#f8cdb4", at: [0, -0.32, -2.2] });
  const stepWide = WIDTH + 0.5,
    stepDeep = DEPTH + 0.4;
  clay.box([stepWide, 0.14, stepDeep], {
    color: "#fff3e6",
    at: [0, -0.075, MIDDLE + 0.1],
  });
  // 기둥과 바깥벽
  for (const side of [-1, 1]) {
    clay.box([0.22, CEILING, 0.26], {
      color: CORAL,
      at: [side * (HALF + 0.02), HALF_HEIGHT, FRONT - 0.1],
    });
    clay.box([0.12, CEILING, DEPTH], {
      color: "#ffd9cc",
      at: [side * (HALF + 0.05), HALF_HEIGHT, MIDDLE],
    });
  }
  // 진열장: 세로 골이 파인 앞판
  for (let i = 0; i < 38; i += 1)
    clay.rod([0.075, 0.075, 0.86, 10], {
      color: "#fff6e8",
      at: [(i - 18.5) * 0.15, 0.5, -0.72],
    });
  clay.box([5.8, 1, 0.7], { color: "#fff6e8", at: [0, 0.5, -1.1] });
  clay.box([5.86, 0.09, 0.86], { color: CORAL, at: [0, 0.06, -1.05] });
  clay.box([5.86, 0.07, 0.86], { color: CORAL, at: [0, 0.98, -1.05] });
  addShelf(clay);
  addMenu(clay);
  return clay;
}

// 오른쪽 벽 선반: 겹쳐 쌓은 콘과 토핑 병
function addShelf(clay: Clay) {
  for (const y of [2.62, 3.5]) {
    clay.box([1.5, 0.07, 0.36], {
      color: "#e2a35f",
      at: [1.55, y, BACK + 0.2],
    });
    for (const x of [1, 2.1])
      clay.box([0.05, 0.18, 0.28], {
        color: "#c98743",
        at: [x, y - 0.11, BACK + 0.17],
      });
  }
  const colors = [FLAVORS[2].bits, FLAVORS[7].bits];
  [1.02, 1.42, 1.85].forEach((x, i) => {
    for (let k = 0; k < 4; k += 1)
      clay.rod([0.125, 0.07, 0.2, 18], {
        color: k % 2 ? "#e6ab63" : "#d3924b",
        at: [x, 2.76 + k * 0.105, BACK + 0.22],
      });
    const [first, second] = colors[i % 2];
    clay.rod([0.13, 0.13, 0.3, 20], {
      color: i % 2 ? first : second,
      at: [x, 3.69, BACK + 0.22],
      gloss: 1,
    });
    clay.rod([0.1, 0.12, 0.07, 20], {
      color: "#fff6e8",
      at: [x, 3.87, BACK + 0.22],
    });
  });
}

// 왼쪽 벽 메뉴: 글자 없이 맛 동그라미와 줄 — 값도 이름도 필요 없다
function addMenu(clay: Clay) {
  const x = -1.18,
    y = 3.18,
    z = BACK + 0.06;
  clay.box([1.06, 1.5, 0.08], { color: "#6fc7ac", at: [x, y, z] });
  const front = z + 0.006;
  clay.box([0.94, 1.38, 0.09], { color: "#2f6f63", at: [x, y, front] });
  for (let row = 0; row < 4; row += 1) {
    const at = y + 0.48 - row * 0.32;
    clay.ball([0.095, 16, 10], {
      color: FLAVORS[(row * 2) % FLAVORS.length].base,
      at: [x - 0.28, at, z + 0.05],
      scale: [1, 1, 0.35],
    });
    for (const [width, down] of [
      [0.44, 0.035],
      [0.28, -0.045],
    ])
      clay.box([width, 0.035, 0.012], {
        color: "#fff3e0",
        at: [x - 0.1 + width / 2, at + down, z + 0.056],
      });
  }
}

// 유약처럼 반짝이는 것: 진열장 통의 테두리와 벽의 동그란 스쿱 간판
function glazed(): Clay {
  const clay = new Clay();
  for (let i = 0; i < 9; i += 1)
    clay.box([0.56, 0.1, 0.56], {
      color: "#dfe8ec",
      at: [(i - 4) * 0.62, 1.05, -1.04],
    });
  return clay;
}

function lampShape(): Clay {
  const clay = new Clay();
  clay.rod([0.012, 0.012, 0.85, 6], {
    color: "#8a5a44",
    at: [0, -0.42, 0],
  });
  const turn = Math.PI * 2,
    quarter = Math.PI / 2;
  const shade = new THREE.SphereGeometry(0.3, 28, 12, 0, turn, 0, quarter);
  clay.add(shade, { color: "#6fc7ac", at: [0, -1.12, 0], scale: [1, 0.95, 1] });
  clay.ball([0.13, 18, 12], { color: "#fff7d6", at: [0, -1.13, 0] });
  clay.rod([0.05, 0.05, 0.09, 12], { color: CORAL, at: [0, -0.84, 0] });
  return clay;
}
