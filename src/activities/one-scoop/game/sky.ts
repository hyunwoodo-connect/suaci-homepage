import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { swing } from "@/lib/game-kit/maths";

import { CORAL, FLAVORS } from "./flavors";
import { Clay, clayMaterial, clayMesh, setFloats } from "./clay";
import { randomFrom } from "./noise";
import { plainScoop } from "./scoops";

// 가게 위의 하늘: 높이에 따라 낮 → 노을빛 → 블루베리색 우주. 구름·비행기·열기구·도넛 행성·별, 그리고 사실은 스쿱인 달

/** 하늘 판이 떨어져 있는 거리(m) */
const BACK = 24;
/** 달의 자리 */
const MOON_AT = new THREE.Vector3(1.55, 14.75, -5.5);

const SKY_VERTEX = `varying vec2 vSpot;
void main() {
  vec4 at = modelMatrix * vec4(position, 1.0);
  // 멀리 있는 판의 점이 탑이 선 자리(z = 0)에서는 어느 높이로 보이나
  float share = cameraPosition.z / (cameraPosition.z - at.z);
  vSpot = cameraPosition.xy + (at.xy - cameraPosition.xy) * share;
  gl_Position = projectionMatrix * viewMatrix * at;
}`;
const SKY_FRAGMENT = `varying vec2 vSpot;
uniform vec3 uStops[7];
uniform float uHeights[7];
void main() {
  vec3 color = uStops[0];
  for (int i = 1; i < 7; i++)
    color = mix(color, uStops[i], smoothstep(uHeights[i - 1], uHeights[i], vSpot.y));
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}`;
/** 높이(m)와 그 높이의 하늘색 */
const STOPS: readonly (readonly [number, string])[] = [
  [-1, "#ffe3cf"],
  [5.5, "#ffd9d3"],
  [7.6, "#bfe6f2"],
  [9.8, "#a9d3f6"],
  [11.4, "#c3a9ee"],
  [13, "#6f58b8"],
  [15.5, "#33266f"],
];

/** 하늘과 거기 떠 있는 것 */
export class Sky {
  readonly root = new THREE.Group();
  private readonly backdrop: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly clouds: THREE.Mesh[] = [];
  private readonly plane: THREE.Mesh;
  private readonly propeller: THREE.Mesh;
  private readonly balloon: THREE.Mesh;
  private readonly moon: THREE.Mesh;
  private readonly donut: THREE.Mesh;
  private readonly sweets: THREE.Mesh;
  private readonly stars: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly toy = clayMaterial(0.5);
  private readonly fluff: THREE.MeshStandardMaterial;
  private time = 0;
  private nod = 0;

  constructor(cream: THREE.Material) {
    this.backdrop = createBackdrop();
    this.fluff = clayMaterial(1);
    this.fluff.envMapIntensity = 0.7;
    this.fluff.emissive.set("#fff0f2");
    this.fluff.emissiveIntensity = 0.16;
    for (const [x, y, z, size, seed] of CLOUDS) {
      // 먼 구름은 성기게
      const detail = z > -4 ? 3 : 2;
      const puff = cloudShape(seed, detail);
      const cloud = new THREE.Mesh(puff, this.fluff);
      cloud.position.set(x, y, z);
      cloud.scale.setScalar(size);
      cloud.userData.x = x;
      this.clouds.push(cloud);
    }
    this.plane = clayMesh(planeShape, this.toy);
    this.propeller = clayMesh(propellerShape, this.toy);
    this.propeller.position.set(0.98, 0, 0);
    this.plane.add(this.propeller);
    this.plane.scale.setScalar(0.62);
    this.balloon = clayMesh(balloonShape, this.toy);
    this.balloon.scale.setScalar(0.72);
    const scoop = plainScoop("#fff3d2", "#e9c98d", 4, 64);
    this.moon = new THREE.Mesh(scoop, cream);
    this.moon.scale.setScalar(2.9);
    this.moon.position.copy(MOON_AT);
    this.moon.rotation.set(0.12, 0.4, -0.2);
    this.donut = clayMesh(donutShape, this.toy);
    this.donut.position.set(-1.75, 13.1, -4.5);
    this.donut.rotation.set(1.05, 0.25, 0.3);
    this.sweets = clayMesh(macaronPlanets, this.toy);
    this.stars = createStars();
    // 점의 크기는 기기 픽셀이다 — 화면 배율이 바뀌어도 같은 크기로 보이게
    this.stars.onBeforeRender = (renderer) => {
      this.stars.material.uniforms.uScale.value = renderer.getPixelRatio() / 2;
    };
    this.root.add(this.backdrop, this.plane, this.balloon, this.moon, this.donut, this.stars);
    this.root.add(this.sweets, ...this.clouds);
    for (const c of [this.plane, this.propeller, this.balloon, this.donut, this.sweets])
      c.castShadow = false;
  }

  /** 한 프레임. isWon: 깼다 — 달이 까딱 고개를 끄덕인다 */
  update(camera: THREE.Camera, isWon: boolean, dt: number) {
    this.time += dt;
    const t = this.time;
    this.backdrop.position.set(camera.position.x, camera.position.y, -BACK);
    this.clouds.forEach((cloud, i) => {
      const shift = i * 1.7;
      const drift = swing(t, 0.13, shift) * 0.5;
      cloud.position.x = Number(cloud.userData.x) + drift;
    });
    // 비행기는 탑 뒤를 지나갔다가 한참 뒤에 다시 온다
    const across = ((t * 0.9 + 2) % 15) - 6;
    const planeY = 9.75 + swing(t, 1.3) * 0.12,
      bank = swing(t, 0.9) * 0.12,
      pitch = 0.1 + swing(t, 1.3) * 0.05;
    this.plane.position.set(across, planeY, -2.6);
    this.plane.rotation.set(bank, 0, pitch);
    this.propeller.rotation.x = t * 18;
    const balloonY = 10.95 + swing(t, 0.6) * 0.16;
    this.balloon.position.set(-1.35, balloonY, -3.2);
    this.balloon.rotation.y = t * 0.12;
    this.balloon.rotation.z = swing(t, 0.8) * 0.04;
    this.donut.rotation.z = 0.3 + t * 0.08;
    this.nod += (Number(isWon) - this.nod) * ease(2.5, dt);
    this.moon.rotation.z = -0.2 + this.nod * 0.32 + swing(t, 2.4) * 0.05 * this.nod;
    this.stars.material.uniforms.uTime.value = t;
  }

  dispose() {
    this.root.traverse((c) => {
      if (c instanceof THREE.Mesh || c instanceof THREE.Points) c.geometry.dispose();
    });
    this.backdrop.material.dispose();
    this.stars.material.dispose();
    this.toy.dispose();
    this.fluff.dispose();
    this.root.removeFromParent();
  }
}

/* ─── 내부 ─────────────────────────── */

/** 구름의 자리(x, y, z)·크기·씨앗 */
const CLOUDS: readonly (readonly [number, number, number, number, number])[] = [
  [1.55, 8.55, -2.4, 0.95, 1],
  [-1.7, 9.35, -1.9, 1.05, 2],
  [1.75, 10.35, -1.6, 1.2, 3],
  [-2.1, 11.6, -3.4, 1.15, 4],
  [3.9, 9.1, -4.5, 1.5, 5],
  [-4.4, 8.4, -4.2, 1.6, 6],
  [5.6, 10.9, -6, 1.7, 7],
  [-6.2, 10.4, -6.5, 1.8, 8],
  [9.5, 9.8, -7, 2.1, 9],
  [-10.2, 9, -7, 2.2, 10],
];

function createBackdrop() {
  const heights = STOPS.map(([y]) => y),
    colors = STOPS.map(([, color]) => new THREE.Color(color));
  const material = new THREE.ShaderMaterial({
    vertexShader: SKY_VERTEX,
    fragmentShader: SKY_FRAGMENT,
    uniforms: { uStops: { value: colors }, uHeights: { value: heights } },
    depthWrite: false,
  });
  const sheet = new THREE.PlaneGeometry(140, 90);
  const mesh = new THREE.Mesh(sheet, material);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

// 구름: 공 여러 개를 뭉친다. 아래는 분홍으로 물든다
function cloudShape(seed: number, detail: number): THREE.BufferGeometry {
  const mixedSeed = seed * 31;
  const random = randomFrom(mixedSeed);
  const clay = new Clay();
  const count = 9;
  for (let i = 0; i < count; i += 1) {
    const side = (i / (count - 1)) * 2 - 1,
      size = 0.44 * (1 - Math.abs(side) * 0.55) + random() * 0.12;
    const up = size * 0.62 + random() * 0.1;
    const ball = new THREE.IcosahedronGeometry(size, detail);
    const at = [side * 0.92, up, (random() - 0.5) * 0.3] as const;
    clay.add(ball, { color: "#ffffff", at });
  }
  const shape = clay.build();
  const { position, color, normal } = shape.attributes;
  const point = new THREE.Vector3(),
    soft = new THREE.Vector3();
  const pink = new THREE.Color("#ffc2d3"),
    white = new THREE.Color("#ffffff"),
    mixed = new THREE.Color();
  for (let i = 0; i < position.count; i += 1) {
    // 바닥은 납작하게
    const height = position.getY(i),
      y = Math.max(0, height);
    position.setY(i, y);
    // 공과 공 사이의 금이 보이지 않게 법선을 구름 전체의 둥긂으로 섞는다
    point.fromBufferAttribute(position, i);
    point.x *= 0.55;
    point.y -= 0.1;
    point.z += 0.15;
    point.normalize();
    soft.fromBufferAttribute(normal, i).lerp(point, 0.6).normalize();
    normal.setXYZ(i, soft.x, soft.y, soft.z);
    const rise = y * 2.1,
      pale = Math.min(1, rise);
    mixed.copy(pink).lerp(white, pale);
    color.setXYZ(i, mixed.r, mixed.g, mixed.b);
  }
  return shape;
}

function planeShape(): Clay {
  const clay = new Clay();
  const cream = "#fff3e0";
  clay.pill([0.24, 1.2, 8, 24], {
    color: cream,
    turn: [0, 0, Math.PI / 2],
    scale: [1, 1, 1],
  });
  clay.rod([0.247, 0.247, 0.2, 24], {
    color: CORAL,
    at: [0.5, 0, 0],
    turn: [0, 0, Math.PI / 2],
  });
  clay.ball([1, 24, 12], {
    color: CORAL,
    at: [0.1, -0.04, 0],
    scale: [0.27, 0.045, 1.15],
  });
  clay.ball([1, 20, 10], {
    color: CORAL,
    at: [-0.74, 0.08, 0],
    scale: [0.15, 0.035, 0.42],
  });
  clay.ball([1, 20, 12], {
    color: CORAL,
    at: [-0.78, 0.26, 0],
    turn: [0, 0, 0.35],
    scale: [0.13, 0.27, 0.035],
  });
  clay.ball([0.17, 20, 12], {
    color: "#7fc6e8",
    at: [0.16, 0.2, 0],
    scale: [1.25, 0.9, 0.9],
    gloss: 1,
  });
  for (const x of [-0.42, -0.2])
    clay.ball([0.05, 12, 8], { color: "#7fc6e8", at: [x, 0.07, 0.215] });
  return clay;
}

function propellerShape(): Clay {
  const clay = new Clay();
  clay.ball([0.075, 14, 10], { color: "#ffd166", at: [-0.1, 0, 0] });
  for (const side of [-1, 1])
    clay.ball([0.2, 14, 8], {
      color: "#8a5a44",
      at: [-0.08, side * 0.2, 0],
      scale: [0.09, 1.1, 0.28],
    });
  return clay;
}

// 열기구: 줄무늬 풍선에 와플 바구니
function balloonShape(): Clay {
  const clay = new Clay();
  const colors = [FLAVORS[0].base, "#fff3e0", FLAVORS[4].base, "#fff3e0"];
  const slices = 12,
    width = (Math.PI * 2) / slices;
  for (let i = 0; i < slices; i += 1) {
    const start = i * width;
    const slice = new THREE.SphereGeometry(0.72, 5, 20, start, width);
    const { position } = slice.attributes;
    // 아래로 갈수록 오므라든다
    for (let k = 0; k < position.count; k += 1) {
      const y = position.getY(k);
      if (y >= 0) continue;
      const pinch = 1 + (y / 0.72) * 0.18;
      const x = position.getX(k) * pinch,
        z = position.getZ(k) * pinch,
        low = y * 1.22;
      position.setXYZ(k, x, low, z);
    }
    slice.computeVertexNormals();
    const color = colors[i % colors.length];
    clay.add(slice, { color });
  }
  for (const [x, z] of [
    [-0.13, 0.13],
    [0.13, 0.13],
    [-0.13, -0.13],
    [0.13, -0.13],
  ])
    clay.rod([0.008, 0.008, 0.5, 5], {
      color: "#8a5a44",
      at: [x, -1, z],
    });
  clay.rod([0.2, 0.15, 0.24, 18], { color: "#d9964f", at: [0, -1.3, 0] });
  clay.ring([0.2, 0.028, 8, 22], {
    color: "#a8673a",
    at: [0, -1.18, 0],
    turn: [Math.PI / 2, 0, 0],
  });
  return clay;
}

// 도넛 행성: 분홍 아이싱에 스프링클
function donutShape(): Clay {
  const clay = new Clay();
  const random = randomFrom(77);
  clay.ring([0.62, 0.29, 12, 36], { color: "#e2a35f" });
  clay.ring([0.62, 0.295, 12, 36], {
    color: FLAVORS[0].base,
    at: [0, 0, 0.055],
    scale: [1, 1, 0.94],
  });
  const colors = ["#fff3e0", "#ffd166", "#7ee0c3", "#8f86ff"];
  for (let i = 0; i < 46; i += 1) {
    const angle = random() * Math.PI * 2,
      around = (random() - 0.5) * 1.9;
    const reach = 0.62 + Math.sin(around) * 0.3;
    clay.pill([0.018, 0.075, 1, 5], {
      color: colors[i % colors.length],
      at: [Math.cos(angle) * reach, Math.sin(angle) * reach, 0.06 + Math.cos(around) * 0.285],
      turn: [0, 0, random() * Math.PI],
    });
  }
  return clay;
}

/** 마카롱 행성의 자리(x, y, z)·크기·맛 — 계속 놀기로 우주를 더 올라가는 사람이 만난다 */
const MACARONS: readonly (readonly [number, number, number, number, number])[] = [
  [-1.5, 18.9, -4, 0.62, 1],
  [1.75, 22.6, -5, 0.95, 0],
  [-1.7, 26.5, -4.5, 0.8, 4],
  [1.5, 31, -4, 0.6, 3],
  [-2, 36, -6, 1.2, 6],
];

function macaronPlanets(): Clay {
  const clay = new Clay();
  MACARONS.forEach(([x, y, z, size, flavor], i) => {
    const { base } = FLAVORS[flavor];
    const turn = [0.35, 0, i % 2 ? 0.4 : -0.35] as const,
      tilt = new THREE.Euler(...turn),
      up = new THREE.Vector3(0, 1, 0).applyEuler(tilt);
    for (const side of [-1, 1]) {
      const gap = side * 0.3 * size;
      const away = up.clone().multiplyScalar(gap);
      const dome = new THREE.SphereGeometry(size, 32, 18);
      const at = [x + away.x, y + away.y, z + away.z] as const;
      clay.add(dome, { color: base, at, turn, scale: [1, 0.42, 1] });
    }
    const wide = size * 0.93,
      thick = size * 0.3;
    const cream = new THREE.CylinderGeometry(wide, wide, thick, 32);
    clay.add(cream, { color: "#fff3e0", at: [x, y, z], turn });
  });
  return clay;
}

function createStars() {
  const count = 420;
  const random = randomFrom(5);
  const positions: number[] = [],
    looks: number[] = [];
  for (let i = 0; i < count; i += 1) {
    // 아래쪽에 조금 더 촘촘하다
    const share = random(),
      y = 12.4 + share ** 0.9 * 56,
      x = (random() - 0.5) * 60,
      z = -14 - random() * 6;
    positions.push(x, y, z);
    const size = random(),
      phase = random() * Math.PI * 2;
    looks.push(size, phase);
  }
  const shape = new THREE.BufferGeometry();
  const spots = new Float32Array(positions),
    faces = new Float32Array(looks);
  setFloats(shape, "position", spots, 3);
  setFloats(shape, "aLook", faces, 2);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uScale: { value: 1 },
    },
    vertexShader: `attribute vec2 aLook; uniform float uTime, uScale; varying float vGlow;
    void main() {
      float blink = 0.65 + 0.35 * sin(uTime * (1.0 + aLook.x * 2.0) + aLook.y);
      vGlow = blink * smoothstep(12.2, 15.5, position.y);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = uScale * (9.0 + aLook.x * aLook.x * 22.0);
    }`,
    fragmentShader: `varying float vGlow;
    void main() {
      vec2 p = abs(gl_PointCoord - 0.5) * 2.0;
      // 네 갈래로 빛나는 별
      float star = 1.0 - smoothstep(0.7, 1.05, pow(p.x, 0.55) + pow(p.y, 0.55));
      gl_FragColor = vec4(1.0, 0.95, 0.82, star * vGlow);
      #include <colorspace_fragment>
    }`,
  });
  const points = new THREE.Points(shape, material);
  points.frustumCulled = false;
  return points;
}
