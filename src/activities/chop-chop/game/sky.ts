import * as THREE from "three";

import { FOREST, SKY_DUSK, SKY_NIGHT, SUN } from "./palette";

// 하늘과 빛: 살구빛 저녁 하늘, 숲 뒤로 지는 큰 해, 세 겹의 숲 실루엣. 다 모아 불이 붙으면 밤이 된다(setNight)

/** 숲 실루엣 세 겹: 깊이(m)·높이(m)·그림의 씨앗 */
const LAYERS = [
  { z: -27, tall: 6.4, seed: 7 },
  { z: -18, tall: 4.9, seed: 3 },
  { z: -11.5, tall: 3.7, seed: 11 },
] as const;
/** 숲 한 겹의 너비(m)와 그림이 되풀이되는 수 */
const FOREST_WIDE = 80,
  FOREST_REPEAT = 4;
/** 모닥불 빛의 깊이(m) — 화덕보다 조금 뒤, 사람 쪽 */
const PIT_LIGHT_Z = 1.6;
/** 그림자가 드는 네모의 반 크기(m) */
const SHADOW_REACH = 3.6;

const SKY_VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.9999, 1.0);
}`;
const SKY_FRAGMENT = `
uniform vec3 uLow; uniform vec3 uMid; uniform vec3 uHigh;
uniform vec3 uNightLow; uniform vec3 uNightMid; uniform vec3 uNightHigh;
uniform float uNight; uniform float uAspect;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 ramp(vec3 low, vec3 mid, vec3 high, float t) {
  return t < 0.5 ? mix(low, mid, t * 2.0) : mix(mid, high, t * 2.0 - 1.0);
}
void main() {
  float t = smoothstep(0.52, 1.08, vUv.y);
  vec3 dusk = ramp(uLow, uMid, uHigh, t);
  vec3 night = ramp(uNightLow, uNightMid, uNightHigh, t);
  vec3 color = mix(dusk, night, uNight);
  vec2 cell = vec2(vUv.x * uAspect, vUv.y) * 46.0;
  vec2 id = floor(cell);
  float lit = step(0.93, hash(id));
  vec2 inside = fract(cell) - 0.5 - (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.6;
  float star = lit * smoothstep(0.09, 0.0, length(inside)) * smoothstep(0.5, 0.75, vUv.y);
  color += star * uNight * 0.9;
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}`;

/** 하늘·해·숲·빛 */
export class Sky {
  readonly root = new THREE.Group();
  /** 모닥불의 빛(불이 붙으면 켠다) */
  readonly fireLight = new THREE.PointLight(0xff9a3c, 0, 9, 1.6);
  private readonly backdrop: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly sun: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly forest: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly hemi = new THREE.HemisphereLight(0xffc9a0, 0x6a4a5e, 1.25);
  private readonly sunLight = new THREE.DirectionalLight(0xffb070, 1.5);
  private readonly fill = new THREE.DirectionalLight(0xffe2d0, 0.75);
  private readonly fog: THREE.Fog;
  private readonly textures: THREE.Texture[] = [];
  private readonly tint = new THREE.Color();
  private readonly dark = new THREE.Color("#0e0c22");

  constructor(scene: THREE.Scene, camera: THREE.Camera) {
    const plane = new THREE.PlaneGeometry(2, 2);
    const material = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uLow: { value: new THREE.Color(SKY_DUSK[0]) },
        uMid: { value: new THREE.Color(SKY_DUSK[1]) },
        uHigh: { value: new THREE.Color(SKY_DUSK[2]) },
        uNightLow: { value: new THREE.Color(SKY_NIGHT[0]) },
        uNightMid: { value: new THREE.Color(SKY_NIGHT[1]) },
        uNightHigh: { value: new THREE.Color(SKY_NIGHT[2]) },
        uNight: { value: 0 },
        uAspect: { value: 1 },
      },
    });
    this.backdrop = new THREE.Mesh(plane, material);
    this.backdrop.frustumCulled = false;
    this.backdrop.renderOrder = -10;
    camera.add(this.backdrop);

    const glow = glowTexture();
    this.textures.push(glow);
    const disc = new THREE.PlaneGeometry(17, 17);
    const sunMaterial = new THREE.MeshBasicMaterial({
      map: glow,
      color: SUN,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    });
    this.sun = new THREE.Mesh(disc, sunMaterial);
    this.sun.position.set(2.6, 4.9, -40);
    this.sun.renderOrder = -9;
    this.root.add(this.sun);

    LAYERS.forEach((layer, i) => this.addForest(layer, i));
    this.addLights();
    this.fog = new THREE.Fog(FOREST[2], 13, 30);
    scene.fog = this.fog;
    scene.add(this.root);
  }

  /** 화면 비율(별이 찌그러지지 않게) */
  setAspect(aspect: number) {
    this.backdrop.material.uniforms.uAspect.value = aspect;
  }

  /** 밤이 된 정도(0 = 해 질 녘, 1 = 밤)와 모닥불의 밝기(0..1) */
  setNight(night: number, fire: number) {
    this.backdrop.material.uniforms.uNight.value = night;
    const dim = night * 0.88;
    this.sun.material.opacity = 1 - night;
    this.forest.forEach((mesh, i) => {
      this.tint.set(FOREST[i]).lerp(this.dark, dim);
      mesh.material.color.copy(this.tint);
    });
    this.tint.set(FOREST[2]).lerp(this.dark, dim);
    this.fog.color.copy(this.tint);
    this.hemi.intensity = 1.25 - 0.93 * night;
    this.sunLight.intensity = 1.5 * (1 - night);
    this.fill.intensity = 0.75 - 0.6 * night;
    this.fireLight.intensity = fire * 11;
  }

  /** 치운다 */
  dispose() {
    this.backdrop.removeFromParent();
    this.backdrop.geometry.dispose();
    this.backdrop.material.dispose();
    this.sun.geometry.dispose();
    this.sun.material.dispose();
    for (const mesh of this.forest) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for (const texture of this.textures) texture.dispose();
    this.sunLight.shadow.map?.dispose();
    this.root.removeFromParent();
  }

  /* ─── 내부 ─────────────────────────── */

  private addForest(layer: (typeof LAYERS)[number], i: number) {
    const map = forestTexture(layer.seed);
    map.wrapS = THREE.RepeatWrapping;
    map.repeat.x = FOREST_REPEAT;
    this.textures.push(map);
    const plane = new THREE.PlaneGeometry(FOREST_WIDE, layer.tall);
    const material = new THREE.MeshBasicMaterial({
      map,
      color: FOREST[i],
      transparent: true,
      alphaTest: 0.5,
      fog: false,
    });
    const mesh = new THREE.Mesh(plane, material);
    const middle = layer.tall / 2 - 0.2;
    const aside = i * 3.1;
    mesh.position.set(aside, middle, layer.z);
    mesh.renderOrder = -8 + i;
    this.forest.push(mesh);
    this.root.add(mesh);
  }

  // 해는 뒤 왼쪽에서 낮게 — 사람과 통나무의 가장자리를 물들이고 그림자를 앞으로 길게 뺀다. 앞에서는 옅은 빛이 얼굴을 채운다
  private addLights() {
    const { sunLight, fill, fireLight } = this;
    sunLight.position.set(-3.2, 4.6, -4.5);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.bias = -0.0006;
    sunLight.shadow.normalBias = 0.03;
    Object.assign(sunLight.shadow.camera, {
      left: -SHADOW_REACH,
      right: SHADOW_REACH,
      top: SHADOW_REACH,
      bottom: -SHADOW_REACH,
      near: 0.5,
      far: 20,
    });
    sunLight.target.position.set(0, 0.4, 0.4);
    fill.position.set(1.5, 3, 6);
    fireLight.position.set(0, 0.7, PIT_LIGHT_Z);
    this.root.add(this.hemi, sunLight, sunLight.target, fill, fireLight);
  }
}

/* ─── 내부 ─────────────────────────── */

// 가운데가 밝고 가장자리로 스러지는 둥근 빛
function glowTexture(): THREE.CanvasTexture {
  const size = 256,
    half = size / 2;
  const pad = document.createElement("canvas");
  pad.width = size;
  pad.height = size;
  const pen = pad.getContext("2d");
  if (pen) {
    const fade = pen.createRadialGradient(half, half, 0, half, half, half);
    fade.addColorStop(0, "rgba(255,255,255,1)");
    fade.addColorStop(0.2, "rgba(255,255,255,1)");
    fade.addColorStop(0.24, "rgba(255,255,255,.42)");
    fade.addColorStop(0.6, "rgba(255,255,255,.1)");
    fade.addColorStop(1, "rgba(255,255,255,0)");
    pen.fillStyle = fade;
    pen.fillRect(0, 0, size, size);
  }
  const map = new THREE.CanvasTexture(pad);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// 침엽수 숲의 실루엣(흰색 — 색은 재질이 입힌다). 좌우가 이어지게 가장자리의 나무는 반대쪽에도 그린다
function forestTexture(seed: number): THREE.CanvasTexture {
  const wide = 1024,
    tall = 256;
  const pad = document.createElement("canvas");
  pad.width = wide;
  pad.height = tall;
  const pen = pad.getContext("2d");
  let state = seed;
  const rand = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  if (pen) {
    pen.fillStyle = "#fff";
    const base = tall * 0.74;
    pen.fillRect(0, base, wide, tall);
    for (let x = 0; x < wide; x += 26 + rand() * 30) {
      const height = tall * (0.42 + rand() * 0.5),
        spread = 20 + rand() * 20;
      for (const shift of [-wide, 0, wide]) {
        const at = x + shift;
        drawPine(pen, at, tall, height, spread);
      }
    }
  }
  const map = new THREE.CanvasTexture(pad);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// 층층이 넓어지는 삼각형으로 침엽수 한 그루
function drawPine(
  pen: CanvasRenderingContext2D,
  x: number,
  ground: number,
  height: number,
  spread: number,
) {
  const tiers = 5,
    top = ground - height;
  for (let i = 0; i < tiers; i += 1) {
    const from = top + (height * i) / (tiers + 1.5),
      to = from + (height / tiers) * 1.5,
      half = (spread * (i + 1.2)) / tiers;
    pen.beginPath();
    pen.moveTo(x, from);
    const right = x + half,
      left = x - half;
    pen.lineTo(right, to);
    pen.lineTo(left, to);
    pen.fill();
  }
  const trunkX = x - 3,
    trunkY = top + height * 0.6,
    trunkTall = height * 0.4;
  pen.fillRect(trunkX, trunkY, 6, trunkTall);
}
