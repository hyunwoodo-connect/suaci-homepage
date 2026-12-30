import * as THREE from "three";

// 내 아바타가 사는 떠 있는 섬: 라임 땅과 구름과 하늘. 섬 위에는 아바타만 있다(오너 12/30).
// 하늘의 아래쪽은 페이지 아래 칸의 첫 색(--sky-low)이라 무대가 페이지에 이어져 보인다

/** 땅의 반지름과 두께, 땅의 높이(아바타의 발밑) */
const LAND = 1.28,
  DEPTH = 0.75,
  GROUND = -0.8;

/** 구름: 자리와 크기 */
const CLOUDS: readonly (readonly [number, number, number, number])[] = [
  [-2.4, 0.9, -4.2, 0.85],
  [2.7, 0.7, -3.8, 0.7],
  [0.3, 1.9, -6.5, 1.2],
  [-4.4, 1.9, -7, 1.3],
  [4.8, 1.8, -7.2, 1.2],
  [-1.7, -1.9, -1.6, 0.6],
  [1.9, -2.1, -1.2, 0.7],
];

const SKY_VERTEX = `varying float vUp; void main() { vUp = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKY_FRAGMENT = `
varying float vUp; uniform vec3 uLow; uniform vec3 uMid; uniform vec3 uTop;
void main() {
  vec3 c = mix(uLow, uMid, smoothstep(-0.42, -0.08, vUp));
  gl_FragColor = vec4(mix(c, uTop, smoothstep(-0.08, 0.3, vUp)), 1.0);
  #include <colorspace_fragment>
}`;

/** 섬과 하늘 */
export class Island {
  readonly group = new THREE.Group();
  private readonly floating: { node: THREE.Object3D; y: number; drift: number; phase: number }[] =
    [];
  private readonly trash: { dispose(): void }[] = [];

  constructor() {
    this.addSky();
    this.addLand();
    this.addClouds();
  }

  update(time: number) {
    for (const { node, y, drift, phase } of this.floating) {
      const at = time * 0.5 + phase;
      node.position.y = y + Math.sin(at) * drift;
    }
  }

  dispose() {
    for (const item of this.trash) item.dispose();
    this.group.removeFromParent();
  }

  /* ─── 내부 ─────────────────────────── */

  private addSky() {
    const geometry = new THREE.SphereGeometry(40, 24, 16);
    const material = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      uniforms: {
        uLow: { value: new THREE.Color(0xdcf5ff) },
        uMid: { value: new THREE.Color(0xb5e8fc) },
        uTop: { value: new THREE.Color(0x6cc9f2) },
      },
      side: THREE.BackSide,
      depthWrite: false,
    });
    const sky = new THREE.Mesh(geometry, material);
    sky.renderOrder = -1;
    this.trash.push(geometry, material);
    this.group.add(sky);
  }

  // 땅: 위는 밝은 라임, 아래로 둥글게 좁아지는 흙
  private addLand() {
    const profile = [
      [0, 0],
      [LAND * 0.94, 0],
      [LAND, -0.05],
      [LAND, -0.14],
      [LAND * 0.93, -0.22],
      [LAND * 0.72, -DEPTH * 0.62],
      [LAND * 0.34, -DEPTH * 0.94],
      [0, -DEPTH],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const grassLine = profile.slice(0, 5),
      soilLine = profile.slice(4);
    const grass = this.turned(grassLine, 0xb4e23f),
      soil = this.turned(soilLine, 0x6fae3a);
    grass.position.y = GROUND;
    soil.position.y = GROUND;
    this.group.add(grass, soil);
  }

  private turned(line: THREE.Vector2[], color: number): THREE.Mesh {
    const upward = [...line].reverse();
    const geometry = new THREE.LatheGeometry(upward, 48);
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.55 });
    this.trash.push(geometry, material);
    return new THREE.Mesh(geometry, material);
  }

  private addClouds() {
    const geometry = new THREE.SphereGeometry(0.5, 20, 14);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      emissive: 0xffffff,
      emissiveIntensity: 0.25,
    });
    this.trash.push(geometry, material);
    const puffs = [
      [0, 0, 1],
      [0.52, -0.06, 0.74],
      [-0.55, -0.08, 0.7],
      [0.2, 0.26, 0.66],
    ];
    CLOUDS.forEach(([x, y, z, size], i) => {
      const cloud = new THREE.Group();
      for (const [px, py, scale] of puffs) {
        const puff = new THREE.Mesh(geometry, material);
        puff.position.set(px, py, 0);
        const tall = scale * 0.82,
          deep = scale * 0.8;
        puff.scale.set(scale, tall, deep);
        cloud.add(puff);
      }
      cloud.position.set(x, y, z);
      cloud.scale.setScalar(size);
      const phase = i * 1.9;
      this.floating.push({ node: cloud, y, drift: 0.1, phase });
      this.group.add(cloud);
    });
  }
}
