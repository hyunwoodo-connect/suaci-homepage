import * as THREE from "three";

import { swing } from "@/lib/game-kit/maths";
import { seeded } from "@/lib/game-kit/random";

import * as C from "./palette";
import { Toy } from "./toy";

// 하늘: 파랑이 짙은 한낮의 하늘, 뭉게구름, 휘어진 땅 너머로 겹겹이 앉은 언덕. 사람을 따라다녀 늘 그 거리에 있다

const VERTEX = `varying vec3 vDir;
void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAGMENT = `varying vec3 vDir; uniform vec3 uTop, uMid, uLow, uSun;
void main() {
  vec3 dir = normalize(vDir);
  vec3 c = mix(uLow, uMid, smoothstep(-0.16, 0.1, dir.y));
  c = mix(c, uTop, smoothstep(0.06, 0.62, dir.y));
  float glow = max(0.0, dot(dir, uSun));
  c += vec3(1.0, 0.93, 0.7) * (pow(glow, 12.0) * 0.2 + pow(glow, 220.0) * 0.8);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

const RADIUS = 170;
const CLOUDS = 10;

/** 하늘과 먼 풍경 */
export class Sky {
  readonly root = new THREE.Group();
  private readonly clouds = new THREE.Group();
  private readonly throwaway: (THREE.BufferGeometry | THREE.Material)[] = [];

  constructor() {
    const dome = new THREE.SphereGeometry(RADIUS, 24, 16);
    const paint = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new THREE.Color(C.SKY_TOP) },
        uMid: { value: new THREE.Color(C.SKY_MID) },
        uLow: { value: new THREE.Color(C.SKY_LOW) },
        uSun: { value: new THREE.Vector3(-0.42, 0.42, -0.8).normalize() },
      },
    });
    const sky = new THREE.Mesh(dome, paint);
    sky.renderOrder = -2;
    const far = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    const hillShape = buildHills(),
      hills = new THREE.Mesh(hillShape, far);
    const cloudShape = buildCloud(),
      cloud = new THREE.InstancedMesh(cloudShape, far, CLOUDS);
    scatterClouds(cloud);
    this.clouds.add(cloud);
    for (const mesh of [sky, hills, cloud]) mesh.frustumCulled = false;
    this.root.add(sky, hills, this.clouds);
    this.throwaway.push(dome, paint, far, hillShape, cloudShape);
  }

  /** 사람을 따라가고, 구름은 천천히 흐른다 */
  follow(x: number, s: number, dt: number) {
    const half = x * 0.5;
    this.root.position.set(half, 0, -s);
    this.clouds.position.x = (this.clouds.position.x + dt * 0.5) % 60;
  }

  /** 치운다 */
  dispose() {
    for (const it of this.throwaway) it.dispose();
  }
}

/* ─── 내부 ─────────────────────────── */

function buildHills(): THREE.BufferGeometry {
  const toy = new Toy();
  const rows = [
    { z: -150, y: -34, r: 34, step: 44, paint: ["#8fd3e8", "#bfe9f5"] },
    { z: -132, y: -34, r: 27, step: 36, paint: ["#6fcf9a", "#a9e8bd"] },
    { z: -118, y: -32, r: 20, step: 27, paint: ["#57c04f", "#93e070"] },
  ] as const;
  rows.forEach(({ z, y, r, step, paint }, row) => {
    for (let i = -4; i <= 4; i += 1) {
      const x = i * step + row * 11,
        tall = r * (1 + 0.22 * swing(i, 2.3, row)),
        wide = tall * 1.35,
        deep = tall * 0.5;
      toy.ball(1, paint, { at: [x, y, z], size: [wide, tall, deep] }, 16);
    }
  });
  return toy.build();
}

function buildCloud(): THREE.BufferGeometry {
  const paint = ["#cfeaf9", C.WHITE] as const;
  return new Toy()
    .ball(1.5, paint, { at: [0, 0.4, 0] }, 14)
    .ball(1.1, paint, { at: [1.6, 0, 0.1] }, 11)
    .ball(1.05, paint, { at: [-1.6, 0.05, 0] }, 11)
    .ball(0.75, paint, { at: [2.7, -0.25, 0] }, 9)
    .ball(0.8, paint, { at: [-2.7, -0.25, 0.1] }, 11)
    .build();
}

function scatterClouds(mesh: THREE.InstancedMesh) {
  const rand = seeded(7);
  const spot = new THREE.Object3D();
  for (let i = 0; i < CLOUDS; i += 1) {
    const x = (i / (CLOUDS - 1) - 0.62) * 210,
      y = 16 + rand() * 46,
      z = -100 - rand() * 35,
      size = 2.6 + rand() * 2.8,
      wide = size * 1.15;
    spot.position.set(x, y, z);
    spot.scale.set(wide, size, size);
    spot.updateMatrix();
    mesh.setMatrixAt(i, spot.matrix);
  }
}
