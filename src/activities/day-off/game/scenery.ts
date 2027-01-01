import * as THREE from "three";

import { smooth } from "@/lib/game-kit/maths";

import { hash } from "./motion";
import * as C from "./palette";

// 발아래와 저 멀리의 풍경: 빌딩 숲 → 구름 바다 → 노을 지는 바다. 줄(z)마다 칸을 일정하게 두고, 뒤로 지나간 칸을
// 앞으로 돌려 다시 심는다. 무엇을 심을지는 그 칸이 놓이는 자리(x)가 정한다 — 구간의 경계가 저 앞에서부터 다가온다

/** 구간의 경계(m): city 는 여기까지 빌딩, cloud 는 여기까지 구름 바다, 그 뒤는 바다 */
export interface Borders {
  city: number;
  cloud: number;
}

/** 한 줄의 빌딩 */
interface BlockRow {
  z: number;
  gap: number;
  count: number;
  /** 지붕 높이의 범위(m) */
  low: number;
  high: number;
  /** 너비의 범위와 깊이(m) */
  thin: number;
  wide: number;
  deep: number;
  /** 옥상에 올려 둔 것이 있나 */
  hasRoofBits: boolean;
}

/** 한 줄의 구름 */
interface PuffRow {
  z: number;
  gap: number;
  count: number;
  /** 알 하나의 크기(m)와 구름 위쪽의 높이(m) */
  size: number;
  top: number;
  /** 구름 바다의 줄인가(아니면 어느 구간에나 떠 있는 먼 구름) */
  isDeck: boolean;
}

const BLOCK_ROWS: readonly BlockRow[] = [
  { z: 6, gap: 7, count: 14, low: -12, high: -6.5, thin: 4, wide: 6, deep: 5, hasRoofBits: false },
  { z: 0, gap: 5.6, count: 17, low: -1.9, high: -0.7, thin: 3.6, wide: 5, deep: 4.8, hasRoofBits: true }, // prettier-ignore
  {
    z: -7,
    gap: 6.5,
    count: 16,
    low: -3.5,
    high: 1.2,
    thin: 4,
    wide: 6,
    deep: 5,
    hasRoofBits: true,
  },
  { z: -16, gap: 9, count: 15, low: -2, high: 5.5, thin: 5, wide: 8, deep: 7, hasRoofBits: false },
  { z: -30, gap: 12, count: 14, low: 0, high: 11, thin: 7, wide: 11, deep: 9, hasRoofBits: false },
  { z: -50, gap: 16, count: 13, low: 2, high: 18, thin: 9, wide: 14, deep: 10, hasRoofBits: false },
];
const PUFF_ROWS: readonly PuffRow[] = [
  { z: 7, gap: 5, count: 18, size: 2.1, top: -1.6, isDeck: true },
  { z: 1.5, gap: 4.4, count: 21, size: 1.7, top: -0.75, isDeck: true },
  { z: -4.5, gap: 5, count: 19, size: 2.2, top: -0.6, isDeck: true },
  { z: -12, gap: 6.4, count: 16, size: 3, top: -0.2, isDeck: true },
  { z: -23, gap: 9, count: 14, size: 4.4, top: 0.6, isDeck: true },
  { z: -40, gap: 13, count: 12, size: 6.5, top: 1.6, isDeck: true },
  { z: -46, gap: 21, count: 8, size: 5, top: 17, isDeck: false },
  { z: -78, gap: 30, count: 7, size: 8, top: 24, isDeck: false },
];
/** 구름 하나를 이루는 알의 수 */
const PUFFS_EACH = 3;
/** 발아래에 까는 것들의 높이(m): 구름 바다의 밑판·바다 */
const DECK_Y = -2.6,
  SEA_Y = -0.95;

/** 세워 만든 판을 눕히는 각 */
const LYING = -Math.PI / 2;

const spot = new THREE.Object3D(),
  tint = new THREE.Color(),
  HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

/** 풍경 */
export class Scenery {
  readonly root = new THREE.Group();
  private readonly blocks: THREE.InstancedMesh;
  private readonly puffs: THREE.InstancedMesh;
  private readonly deck: THREE.Mesh;
  private readonly sea: THREE.Mesh;
  private readonly shade: THREE.Mesh;
  private readonly seaMaterial: THREE.ShaderMaterial;
  /** 칸마다 지금 몇 바퀴째인가(다시 심을 때를 안다) */
  private readonly blockLaps: Int32Array;
  private readonly puffLaps: Int32Array;

  constructor() {
    const blockCount = BLOCK_ROWS.reduce((sum, row) => sum + row.count, 0),
      puffCount = PUFF_ROWS.reduce((sum, row) => sum + row.count, 0);
    const box = new THREE.BoxGeometry(1, 1, 1),
      wall = wallMaterial();
    // 건물 하나에 옥상의 것 하나까지 두 칸을 쓴다
    const blockRoom = blockCount * 2,
      puffRoom = puffCount * PUFFS_EACH;
    this.blocks = new THREE.InstancedMesh(box, wall, blockRoom);
    const ball = new THREE.SphereGeometry(1, 12, 8),
      fluff = new THREE.MeshLambertMaterial({
        color: "#c4cdea",
        emissive: "#aebfe6",
        emissiveIntensity: 0.22,
      });
    this.puffs = new THREE.InstancedMesh(ball, fluff, puffRoom);
    this.blockLaps = new Int32Array(blockCount).fill(-99999);
    this.puffLaps = new Int32Array(puffCount).fill(-99999);
    for (let i = 0; i < blockRoom; i += 1) this.blocks.setColorAt(i, tint);
    const flat = new THREE.PlaneGeometry(420, 240);
    flat.rotateX(LYING);
    const white = new THREE.MeshBasicMaterial({ color: "#e4e6fb", transparent: true, opacity: 0 });
    this.deck = new THREE.Mesh(flat, white);
    this.deck.position.y = DECK_Y;
    this.seaMaterial = seaMaterial();
    this.sea = new THREE.Mesh(flat, this.seaMaterial);
    this.sea.position.y = SEA_Y;
    const disc = new THREE.CircleGeometry(1, 20);
    disc.rotateX(LYING);
    const dark = new THREE.MeshBasicMaterial({
      color: "#1b2f66",
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    });
    this.shade = new THREE.Mesh(disc, dark);
    for (const mesh of [this.blocks, this.puffs]) mesh.frustumCulled = false;
    this.root.add(this.blocks, this.puffs, this.deck, this.sea, this.shade);
  }

  /** 새 판: 모든 칸을 다시 심는다 */
  reset() {
    this.blockLaps.fill(-99999);
    this.puffLaps.fill(-99999);
  }

  /** eye(m)의 카메라 둘레에 풍경을 둔다. mood: 지금의 구간(0..2), 비행기는 (x, y) */
  update(eye: number, borders: Borders, mood: number, x: number, y: number, time: number) {
    this.plantBlocks(eye, borders);
    this.plantPuffs(eye, borders);
    const deck = this.deck.material as THREE.MeshBasicMaterial;
    const deckShown = (mood - 0.35) / 0.45,
      seaRisen = (mood - 1.05) / 0.4;
    deck.opacity = smooth(deckShown);
    this.deck.visible = deck.opacity > 0.01 && mood < 1.5;
    this.deck.position.x = eye + 60;
    const seaShown = smooth(seaRisen);
    this.sea.visible = seaShown > 0.01;
    this.sea.position.x = eye + 60;
    const { uniforms } = this.seaMaterial;
    uniforms.uTime.value = time;
    uniforms.uShown.value = seaShown;
    // 발아래의 그림자: 높이 날수록 옅고 넓다 — 얼마나 떠 있는지 알려 준다
    const ground = groundAt(mood),
      height = y - ground,
      fade = 1 - height / 9.5,
      faint = Math.max(0, fade),
      size = 0.45 + height * 0.06,
      long = size * 1.5;
    this.shade.position.set(x, ground, 0);
    this.shade.scale.set(long, 1, size);
    const dark = this.shade.material as THREE.MeshBasicMaterial;
    dark.opacity = 0.2 * faint;
  }

  /** 안개·햇빛에 맞춰 바다를 물들인다 */
  tintSea(haze: THREE.Color, glow: THREE.Color) {
    const { uniforms } = this.seaMaterial;
    uniforms.uHaze.value.copy(haze);
    uniforms.uGlow.value.copy(glow);
  }

  /** 치운다 */
  dispose() {
    for (const mesh of [this.blocks, this.puffs, this.deck, this.sea, this.shade]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this.blocks.dispose();
    this.puffs.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private plantBlocks(eye: number, borders: Borders) {
    const { blocks } = this;
    let slot = 0,
      isChanged = false;
    BLOCK_ROWS.forEach((row, r) => {
      const span = row.gap * row.count,
        behind = eye - reachBehind(row.z);
      for (let i = 0; i < row.count; i += 1, slot += 1) {
        const home = i * row.gap,
          laps = (behind - home) / span,
          lap = Math.ceil(laps);
        if (lap === this.blockLaps[slot]) continue;
        this.blockLaps[slot] = lap;
        isChanged = true;
        const seed = r * 977 + i * 31 + lap * 7919,
          x = home + lap * span + (hash(seed) - 0.5) * row.gap * 0.3;
        if (x >= borders.city) {
          const base = slot * 2,
            roof = base + 1;
          blocks.setMatrixAt(base, HIDDEN);
          blocks.setMatrixAt(roof, HIDDEN);
          continue;
        }
        plantBlock(blocks, slot, row, x, seed);
      }
    });
    if (!isChanged) return;
    blocks.instanceMatrix.needsUpdate = true;
    if (blocks.instanceColor) blocks.instanceColor.needsUpdate = true;
  }

  private plantPuffs(eye: number, borders: Borders) {
    const { puffs } = this;
    let slot = 0,
      isChanged = false;
    PUFF_ROWS.forEach((row, r) => {
      const span = row.gap * row.count,
        behind = eye - reachBehind(row.z);
      for (let i = 0; i < row.count; i += 1, slot += 1) {
        const home = i * row.gap,
          laps = (behind - home) / span,
          lap = Math.ceil(laps);
        if (lap === this.puffLaps[slot]) continue;
        this.puffLaps[slot] = lap;
        isChanged = true;
        const seed = r * 613 + i * 53 + lap * 6007,
          x = home + lap * span + (hash(seed) - 0.5) * row.gap * 0.5;
        // 구름 바다는 구름 구간에만 — 다만 아주 먼 줄은 바다 위에도 남아 수평선에 걸린다
        const isFar = row.z <= -40,
          isOn = !row.isDeck || (x >= borders.city && (x < borders.cloud || isFar));
        plantPuff(puffs, slot, row, x, seed, isOn);
      }
    });
    if (isChanged) puffs.instanceMatrix.needsUpdate = true;
  }
}

/* ─── 내부 ─────────────────────────── */

// 먼 줄일수록 화면에 더 넓게 걸린다 — 그만큼 뒤까지 남겨 둔다
function reachBehind(z: number): number {
  return 24 + Math.abs(z) * 0.55;
}

// 그림자가 떨어지는 바닥의 높이: 옥상 · 구름 바다 · 바다
function groundAt(mood: number): number {
  if (mood < 0.5) return -0.62;
  return mood < 1.5 ? -0.5 : SEA_Y + 0.03;
}

function plantBlock(
  mesh: THREE.InstancedMesh,
  slot: number,
  row: BlockRow,
  x: number,
  seed: number,
) {
  const rolls = [1, 2, 3, 4, 5, 6].map((k) => hash(seed + k)),
    top = THREE.MathUtils.lerp(row.low, row.high, rolls[0]),
    width = THREE.MathUtils.lerp(row.thin, row.wide, rolls[1]),
    tall = 60,
    middle = top - tall / 2,
    which = rolls[2] * C.WALLS.length,
    pick = Math.floor(which),
    wall = C.WALLS[pick],
    base = slot * 2,
    roof = base + 1;
  spot.rotation.set(0, 0, 0);
  spot.position.set(x, middle, row.z);
  spot.scale.set(width, tall, row.deep);
  spot.updateMatrix();
  mesh.setMatrixAt(base, spot.matrix);
  tint.set(wall);
  mesh.setColorAt(base, tint);
  if (!row.hasRoofBits || rolls[3] < 0.3) {
    mesh.setMatrixAt(roof, HIDDEN);
    return;
  }
  // 옥상의 것: 물탱크나 실외기 — 지붕보다 낮게 깔려 비행기 길을 막지 않는다
  const bit = 0.5 + rolls[4] * 0.5,
    aside = (rolls[5] - 0.5) * width * 0.5,
    bitX = x + aside,
    bitY = top + bit * 0.3,
    bitZ = row.z + 0.6;
  spot.position.set(bitX, bitY, bitZ);
  spot.scale.set(1.6, 0.6, 1.3).multiplyScalar(bit);
  spot.updateMatrix();
  mesh.setMatrixAt(roof, spot.matrix);
  tint.set(wall).multiplyScalar(0.86);
  mesh.setColorAt(roof, tint);
}

function plantPuff(
  mesh: THREE.InstancedMesh,
  slot: number,
  row: PuffRow,
  x: number,
  seed: number,
  isOn: boolean,
) {
  for (let k = 0; k < PUFFS_EACH; k += 1) {
    const at = slot * PUFFS_EACH + k;
    if (!isOn) {
      mesh.setMatrixAt(at, HIDDEN);
      continue;
    }
    // 가운데 알이 가장 크고, 양옆의 알은 조금 작게 조금 낮게 붙는다
    const isMain = k === 0,
      share = isMain ? 1 : 0.72,
      sunk = isMain ? 0 : row.size * 0.22,
      sizeSeed = seed + k * 11,
      depthSeed = seed + k,
      size = row.size * (0.7 + hash(sizeSeed) * 0.6) * share,
      aside = (k - 1) * row.size * 0.85,
      puffX = x + aside,
      puffY = row.top - size * 0.8 - sunk,
      puffZ = row.z + (hash(depthSeed) - 0.5) * 2;
    spot.rotation.set(0, 0, 0);
    spot.position.set(puffX, puffY, puffZ);
    spot.scale.set(1.25, 0.8, 1).multiplyScalar(size);
    spot.updateMatrix();
    mesh.setMatrixAt(at, spot.matrix);
  }
}

// 벽: 창은 그림(텍스처) 없이 세계의 자리로 찍는다 — 건물마다 크기가 달라도 창의 크기는 같다
function wallMaterial(): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial();
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vWorldAt;\nvarying vec3 vFace;",
      )
      .replace(
        "#include <project_vertex>",
        "#include <project_vertex>\nvWorldAt = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\nvFace = normal;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vWorldAt;\nvarying vec3 vFace;",
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec2 cell = (abs(vFace.z) > 0.5 ? vWorldAt.xy : vWorldAt.zy) * vec2(0.85, 0.62);
        vec2 pane = fract(cell);
        float glass = step(0.2, pane.x) * step(pane.x, 0.8) * step(0.3, pane.y) * step(pane.y, 0.82);
        glass *= 1.0 - step(0.5, abs(vFace.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.5, 0.66, 0.92), glass * 0.85);`,
      );
  };
  return material;
}

// 바다: 멀수록 안개 빛에 잠기고, 해 쪽으로 윤슬이 반짝인다
function seaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uShown: { value: 0 },
      uDeep: { value: new THREE.Color(C.SEA_DEEP) },
      uShallow: { value: new THREE.Color(C.SEA_SHALLOW) },
      uHaze: { value: new THREE.Color() },
      uGlow: { value: new THREE.Color() },
    },
    vertexShader: `
      varying vec3 vAt;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vAt = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform float uShown;
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform vec3 uHaze;
      uniform vec3 uGlow;
      varying vec3 vAt;
      void main() {
        float far = clamp(length(vAt - cameraPosition) / 110.0, 0.0, 1.0);
        float swell = sin(vAt.x * 0.55 + uTime * 1.1 + sin(vAt.z * 0.4) * 2.2) * sin(vAt.z * 1.5 - uTime * 0.7 + vAt.x * 0.2);
        vec3 color = mix(uShallow, uDeep, smoothstep(-0.6, 0.8, swell) * 0.55 + 0.2);
        float glint = smoothstep(0.82, 1.0, swell) * (0.35 + far * 0.9);
        color += uGlow * glint;
        color = mix(color, uHaze, pow(far, 0.8));
        gl_FragColor = vec4(color, uShown);
        #include <colorspace_fragment>
      }`,
  });
}
