import * as THREE from "three";

import type { Isle, Placed } from "./isles";

// 내 아바타가 사는 떠 있는 섬: 라임 땅과 구름과 하늘, 한 벌을 모아 이사한 섬이면 그 섬의 소품. 처음 섬에는 아바타만 있다(오너 12/30).
// 하늘의 아래쪽은 페이지 아래 칸의 첫 색(--sky-low)이라 무대가 페이지에 이어져 보인다

/** 땅의 반지름과 두께, 땅의 높이(아바타의 발밑) */
const LAND = 1.28,
  WIDE = 1.5,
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

  constructor(private readonly isle: Isle) {
    this.addSky();
    this.addLand();
    this.addClouds();
    if (isle.isNight) this.addStars();
  }

  /** 받은 모델을 제자리마다 놓는다 */
  place(key: string, model: THREE.Object3D) {
    for (const spot of this.isle.things) {
      if (spot.key !== key) continue;
      const node = model.clone(true);
      this.stand(spot, node);
    }
    for (const spot of this.isle.far) {
      if (spot.key !== key) continue;
      const node = model.clone(true);
      this.standFar(spot, node);
    }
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
        uLow: { value: new THREE.Color(this.isle.sky[0]) },
        uMid: { value: new THREE.Color(this.isle.sky[1]) },
        uTop: { value: new THREE.Color(this.isle.sky[2]) },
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
    const land = this.isle.things.length > 0 ? WIDE : LAND;
    const ground = this.ground(land, DEPTH, GROUND, this.isle.land);
    this.group.add(...ground);
  }

  private ground(land: number, depth: number, y: number, colors: Isle["land"]): THREE.Mesh[] {
    const profile = [
      [0, 0],
      [land * 0.94, 0],
      [land, -0.05],
      [land, -0.14],
      [land * 0.93, -0.22],
      [land * 0.72, -depth * 0.62],
      [land * 0.34, -depth * 0.94],
      [0, -depth],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const grassLine = profile.slice(0, 5),
      soilLine = profile.slice(4);
    const grass = this.turned(grassLine, colors[0]),
      soil = this.turned(soilLine, colors[1]);
    grass.position.y = y;
    soil.position.y = y;
    return [grass, soil];
  }

  // 뒤의 작은 섬: 땅과 표지가 한 덩어리로 둥실거린다
  private standFar(spot: Isle["far"][number], node: THREE.Object3D) {
    const holder = this.fitted(spot, node),
      islet = new THREE.Group(),
      y = GROUND + spot.y;
    const wide = spot.size * 0.5,
      colors = this.isle.farLand ?? this.isle.land;
    const ground = this.ground(wide, wide, 0, colors);
    islet.add(...ground, holder);
    islet.position.set(spot.x, y, spot.z);
    const phase = this.floating.length * 1.7;
    this.floating.push({ node: islet, y, drift: 0.07, phase });
    this.group.add(islet);
  }

  // 소품: 가장 긴 변을 size 로 맞추고, 바닥을 땅에 붙인다
  private fitted(spot: Placed, node: THREE.Object3D): THREE.Group {
    const box = new THREE.Box3().setFromObject(node),
      span = new THREE.Vector3(),
      middle = new THREE.Vector3();
    box.getSize(span);
    box.getCenter(middle);
    const longest = Math.max(span.x, span.y, span.z),
      scale = spot.size / longest;
    node.position.set(-middle.x, -box.min.y, -middle.z);
    const holder = new THREE.Group();
    holder.add(node);
    holder.scale.setScalar(scale);
    holder.rotation.y = THREE.MathUtils.degToRad(spot.yaw ?? 0);
    return holder;
  }

  private stand(spot: Placed, node: THREE.Object3D) {
    const holder = this.fitted(spot, node);
    const y = GROUND + (spot.lift ?? -0.02);
    holder.position.set(spot.x, y, spot.z);
    if (spot.lift !== undefined) {
      const phase = this.floating.length * 1.3;
      this.floating.push({ node: holder, y, drift: 0.08, phase });
    }
    this.group.add(holder);
  }

  private addStars() {
    const count = 380,
      size = count * 3,
      at = new Float32Array(size);
    for (let i = 0; i < count; i++) {
      // 같은 자리에 늘 같게, 줄이 서지 않게 흩는다(황금비 두 개를 쓰면 하늘에 점선이 생긴다)
      const up = 0.04 + 0.9 * ((i * 0.7548777) % 1) ** 2,
        round = i * 0.5698403 * Math.PI * 2,
        low = 1 - up * up,
        flat = Math.sqrt(low) * 30,
        slot = i * 3;
      const x = Math.cos(round) * flat,
        z = Math.sin(round) * flat;
      at[slot] = x;
      at[slot + 1] = up * 30;
      at[slot + 2] = z;
    }
    const geometry = new THREE.BufferGeometry();
    const spots = new THREE.BufferAttribute(at, 3);
    geometry.setAttribute("position", spots);
    const material = new THREE.PointsMaterial({
      color: 0xfff6d6,
      size: 2.6,
      sizeAttenuation: false,
    });
    this.trash.push(geometry, material);
    const stars = new THREE.Points(geometry, material);
    this.group.add(stars);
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
      color: this.isle.cloud,
      roughness: 0.9,
      emissive: this.isle.cloud,
      emissiveIntensity: this.isle.isNight ? 0.05 : 0.25,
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
