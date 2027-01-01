import * as THREE from "three";

import { dropUnusedMaps } from "@/lib/asset-kit/material";
import { ease } from "@/lib/avatar/motion";
import { swing } from "@/lib/game-kit/maths";

// 선글라스 낀 강아지. 받은 모델에는 뼈대가 없다 — 다리·등·귀·꼬리의 점을 셰이더에서 달리는 박자에 맞춰 휘어
// 네 발로 뛰게 만들고, 들썩임과 기울기는 그룹이 한다. 그림자도 같은 셈으로 뛴다

/** 강아지의 키(m) — 큰 강아지다 */
const HEIGHT = 1.22;
/** 1m 달리는 동안 도는 박자의 각(라디안) */
const GAIT = 1.75;
/** 목줄이 걸리는 등의 자리(키를 1 로 보고 잰 것을 키만큼 늘린다) */
const COLLAR = new THREE.Vector3(0, 0.62, 0.1).multiplyScalar(HEIGHT);
const GRAVITY = 30;

interface DogUniforms {
  /** 박자(라디안)·뛰는 정도(0..1)·꼬리의 각·귀가 넘어간 정도 */
  uGait: { value: number };
  uRun: { value: number };
  uWag: { value: number };
  uEar: { value: number };
}

const HEAD = `uniform float uGait; uniform float uRun; uniform float uWag; uniform float uEar;
vec3 dogRun(vec3 p) {
  float front = step(0.0, p.z);
  // 앞발 둘과 뒷발 둘이 번갈아 모였다 펴진다(왼발과 오른발은 조금 어긋난다)
  float beat = uGait + mix(2.7, 0.0, front) + sign(p.x) * 0.38;
  vec2 hip = vec2(0.4, mix(-0.38, 0.27, front));
  // 다리 둘레만 돈다 — 배까지 같이 돌면 배가 땅으로 늘어진다
  float leg = (1.0 - smoothstep(0.1, 0.38, p.y)) * (1.0 - smoothstep(0.13, 0.25, abs(p.z - hip.y))) * uRun;
  float reach = sin(beat) * 1.05 * leg;
  vec2 q = vec2(p.y, p.z) - hip;
  float c = cos(reach), n = sin(reach);
  vec2 swung = vec2(q.x * c + q.y * n, -q.x * n + q.y * c) + hip;
  p.y = mix(p.y, swung.x, step(0.001, leg)) + max(0.0, cos(beat)) * 0.13 * leg;
  p.z = mix(p.z, swung.y, step(0.001, leg));
  // 등: 펴질 때 늘어나고 모일 때 둥글게 만다
  float arch = cos(uGait + 1.3) * uRun;
  p.y += arch * (0.045 - 0.16 * p.z * p.z);
  p.z *= 1.0 - arch * 0.07;
  // 귀: 바람에 뒤로 눕고 박자마다 펄럭인다
  float ear = smoothstep(0.8, 1.0, p.y) * step(0.02, p.z);
  p.z -= ear * uEar * (0.16 + 0.07 * sin(uGait * 2.0));
  p.y -= ear * uEar * (0.05 + 0.03 * sin(uGait * 2.0 + 0.8));
  // 꼬리
  float tail = smoothstep(0.42, 0.68, -p.z) * smoothstep(0.42, 0.62, p.y);
  p.x += sin(uWag) * 0.2 * tail;
  p.y += cos(uWag * 0.5) * 0.04 * tail;
  return p;
}
`;
const BEGIN = `#include <begin_vertex>
  transformed = dogRun(transformed);`;

/** 이번 프레임의 강아지 */
export interface DogFrame {
  dt: number;
  /** 발이 간 길이(m) — 0 이면 서 있다 */
  moved: number;
  s: number;
  x: number;
  /** 서서 바라보는 쪽(라디안, 0 이 사람 쪽). 달리는 중이면 null */
  gaze: number | null;
  isTurbo: boolean;
  /** 앞에 현수막이 있어 낮추나 */
  isLow: boolean;
}

/** 강아지 */
export class Dog {
  readonly root = new THREE.Group();
  /** 목줄이 걸린 자리(세계) */
  readonly collar = new THREE.Vector3();
  private readonly body = new THREE.Group();
  private readonly uniforms: DogUniforms = {
    uGait: { value: 0 },
    uRun: { value: 0 },
    uWag: { value: 0 },
    uEar: { value: 0 },
  };
  private mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null = null;
  private depth: THREE.MeshDepthMaterial | null = null;
  private time = 0;
  private lastX = 0;
  private vy = 0;
  private hopY = 0;
  private low = 0;
  private yaw = Math.PI;
  /** 땅에 닿아 눌린 정도 */
  private squash = 0;

  constructor() {
    this.root.add(this.body);
  }

  /** 받은 모델을 키에 맞춰 구워 끼운다(셰이더가 읽을 자리: 발밑 0, 키 1.05 남짓, 앞이 +z) */
  adopt(scene: THREE.Group) {
    scene.updateMatrixWorld(true);
    let found: THREE.Mesh | null = null;
    scene.traverse((c) => {
      if (c instanceof THREE.Mesh) found = c as THREE.Mesh;
    });
    const source = found as THREE.Mesh | null;
    if (!source) throw new Error("강아지 모델에 몸이 없다");
    const geometry = bake(source);
    const material = source.material as THREE.MeshStandardMaterial;
    dropUnusedMaps(material);
    material.metalness = 0;
    material.roughness = 0.38;
    material.envMapIntensity = 0.45;
    this.animate(material, "dog");
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    this.animate(depth, "dog-depth");
    const mesh = new THREE.Mesh(geometry, material);
    mesh.customDepthMaterial = depth;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.scale.setScalar(HEIGHT);
    this.depth = depth;
    this.mesh = mesh;
    this.body.add(mesh);
  }

  /** 껑충(height m 높이로) */
  hop(height: number) {
    if (this.hopY > 0) return;
    const energy = 2 * GRAVITY * height;
    this.vy = Math.sqrt(energy);
    this.hopY = 0.001;
  }

  /** 새 판: 사람을 돌아보고 선다 */
  reset() {
    this.hopY = 0;
    this.vy = 0;
    this.lastX = 0;
    this.uniforms.uRun.value = 0;
  }

  /** 한 프레임 */
  update({ dt, moved, s, x, gaze, isTurbo, isLow }: DogFrame) {
    this.time += dt;
    const { uGait, uRun, uWag, uEar } = this.uniforms;
    const isRunning = moved > 0.001;
    uRun.value += (Number(isRunning) - uRun.value) * ease(12, dt);
    uGait.value += moved * GAIT;
    uWag.value += dt * (gaze === null ? 24 : 15);
    uEar.value += ((isTurbo ? 1.7 : uRun.value) - uEar.value) * ease(8, dt);
    this.fall(dt);

    this.low += (Number(isLow) - this.low) * ease(18, dt);
    this.squash *= 1 - ease(12, dt);
    const wanted = gaze ?? Math.PI;
    this.yaw += (wanted - this.yaw) * ease(11, dt);
    const drift = dt > 0 ? (x - this.lastX) / dt : 0;
    this.lastX = x;
    const pulled = drift * 0.055,
      steer = THREE.MathUtils.clamp(pulled, -0.5, 0.5);
    const run = uRun.value,
      beat = uGait.value;
    const bounce = swing(beat, 1, 0.4) * 0.5 + 0.5,
      pant = swing(this.time, 11) * 0.012 * (1 - run);
    const height = this.hopY + (bounce * 0.13 - 0.045) * run;
    this.root.position.set(x, height, -s);
    this.root.rotation.y = this.yaw - steer;
    // 앞뒤로 들썩인다: 앞발이 닿을 때 머리가 숙고, 뒷발이 밀 때 든다
    const nose = swing(beat, 1, -0.7) * 0.15 * run - this.vy * 0.03,
      lean = steer * 0.7;
    this.body.rotation.set(nose, 0, lean);
    const flat = 1 - 0.3 * this.low - 0.22 * this.squash + pant,
      wide = 1 + 0.12 * this.low + 0.14 * this.squash;
    this.body.scale.set(wide, flat, wide);

    this.root.updateMatrixWorld(true);
    this.collar.copy(COLLAR);
    this.body.localToWorld(this.collar);
  }

  /** 치운다 */
  dispose() {
    this.mesh?.geometry.dispose();
    this.mesh?.material.map?.dispose();
    this.mesh?.material.dispose();
    this.depth?.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  private fall(dt: number) {
    if (this.hopY === 0) return;
    this.vy -= GRAVITY * dt;
    this.hopY += this.vy * dt;
    if (this.hopY > 0) return;
    this.hopY = 0;
    this.vy = 0;
    this.squash = 1;
  }

  private animate(material: THREE.Material, key: string) {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = HEAD + shader.vertexShader.replace("#include <begin_vertex>", BEGIN);
    };
    material.customProgramCacheKey = () => `walkies-${key}`;
  }
}

/* ─── 내부 ─────────────────────────── */

// 압축된(정수) 점을 풀어 세계의 자리로 굽고, 발밑이 0·키가 1 이 되게 맞춘다
function bake(source: THREE.Mesh): THREE.BufferGeometry {
  const packed = source.geometry;
  const geometry = new THREE.BufferGeometry();
  const { position, normal, uv } = packed.attributes;
  const spots = unpack(position, 3),
    normals = unpack(normal, 3),
    uvs = unpack(uv, 2);
  geometry.setAttribute("position", spots);
  geometry.setAttribute("normal", normals);
  geometry.setAttribute("uv", uvs);
  geometry.setIndex(packed.index);
  geometry.applyMatrix4(source.matrixWorld);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox ?? new THREE.Box3();
  const tall = box.max.y - box.min.y,
    middleX = (box.max.x + box.min.x) / 2,
    middleZ = (box.max.z + box.min.z) / 2,
    unit = 1 / tall;
  geometry.translate(-middleX, -box.min.y, -middleZ);
  geometry.scale(unit, unit, unit);
  packed.dispose();
  return geometry;
}

function unpack(
  from: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  size: number,
): THREE.BufferAttribute {
  const length = from.count * size,
    room = new Float32Array(length),
    out = new THREE.BufferAttribute(room, size);
  for (let i = 0; i < from.count; i += 1) {
    const x = from.getX(i),
      y = from.getY(i);
    out.setXY(i, x, y);
    if (size < 3) continue;
    const z = from.getZ(i);
    out.setZ(i, z);
  }
  return out;
}
