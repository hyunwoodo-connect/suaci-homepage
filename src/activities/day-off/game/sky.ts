import * as THREE from "three";

import type { Mood } from "./palette";
import { MOODS } from "./palette";
import type { Stage } from "./stage";

// 하늘: 화면을 덮는 한 장에 위·가운데·아래 세 빛을 풀고 해를 띄운다. 구간(mood)이 바뀌면 빛이 천천히 넘어간다 —
// 맑은 낮 → 구름 위의 연분홍 → 노을. 같은 값으로 햇빛·안개도 물들인다

const VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}`;
const FRAGMENT = `
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uLow;
uniform vec3 uSun;
uniform vec2 uSunAt;
uniform float uAspect;
uniform float uHorizon;
varying vec2 vUv;
void main() {
  float up = smoothstep(uHorizon, 1.0, vUv.y);
  float down = smoothstep(uHorizon, 0.0, vUv.y);
  vec3 color = mix(uMid, uTop, pow(up, 0.8));
  color = mix(color, uLow, pow(down, 0.55));
  vec2 away = (vUv - uSunAt) * vec2(uAspect, 1.0);
  float far = length(away);
  float disc = smoothstep(0.062, 0.055, far);
  float glow = exp(-far * 5.5) * 0.55 + exp(-far * 1.7) * 0.22;
  color = mix(color, uSun, clamp(disc + glow, 0.0, 1.0));
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}`;

const KEYS = ["top", "mid", "low", "haze", "sun", "light", "skyLight", "bounce"] as const;
type ColorKey = (typeof KEYS)[number];

/** 하늘과 그 빛 */
export class Sky {
  readonly mesh: THREE.Mesh;
  /** 지금의 안개 빛 — 구름·바다가 같이 쓴다 */
  readonly haze = new THREE.Color();
  /** 지금의 햇빛 */
  readonly glow = new THREE.Color();
  private readonly material: THREE.ShaderMaterial;
  private readonly keys: Record<ColorKey, THREE.Color>[];
  private readonly mixed: Record<ColorKey, THREE.Color>;

  constructor() {
    this.keys = MOODS.map(toColors);
    this.mixed = toColors(MOODS[0]);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTop: { value: this.mixed.top },
        uMid: { value: this.mixed.mid },
        uLow: { value: this.mixed.low },
        uSun: { value: this.mixed.sun },
        uSunAt: { value: new THREE.Vector2(0.74, 0.8) },
        uAspect: { value: 1 },
        uHorizon: { value: 0.45 },
      },
    });
    const sheet = new THREE.PlaneGeometry(2, 2);
    this.mesh = new THREE.Mesh(sheet, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
  }

  /** mood(0..2)의 빛으로 하늘·햇빛·안개를 물들인다 */
  paint(mood: number, stage: Stage) {
    const last = this.keys.length - 1,
      capped = THREE.MathUtils.clamp(mood, 0, last),
      whole = Math.floor(capped),
      index = whole < last ? whole : last - 1,
      t = capped - index,
      from = this.keys[index],
      to = this.keys[index + 1];
    for (const key of KEYS) this.mixed[key].lerpColors(from[key], to[key], t);
    const { uniforms } = this.material;
    const fromSun = MOODS[index].sunY,
      toSun = MOODS[index + 1].sunY,
      sunY = THREE.MathUtils.lerp(fromSun, toSun, t);
    uniforms.uSunAt.value.set(0.74, sunY);
    uniforms.uAspect.value = stage.aspect;
    // 가로로 넓은 화면은 수평선이 조금 낮다
    uniforms.uHorizon.value = stage.aspect > 1 ? 0.4 : 0.47;
    this.haze.copy(this.mixed.haze);
    this.glow.copy(this.mixed.sun);
    stage.sun.color.copy(this.mixed.light);
    stage.skyLight.color.copy(this.mixed.skyLight);
    stage.skyLight.groundColor.copy(this.mixed.bounce);
    const fog = stage.scene.fog as THREE.Fog;
    fog.color.copy(this.mixed.haze);
  }

  /** 치운다 */
  dispose() {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

/* ─── 내부 ─────────────────────────── */

function toColors(mood: Mood): Record<ColorKey, THREE.Color> {
  const colors = {} as Record<ColorKey, THREE.Color>;
  for (const key of KEYS) colors[key] = new THREE.Color(mood[key]);
  return colors;
}
