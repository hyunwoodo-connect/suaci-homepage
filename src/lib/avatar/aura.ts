import * as THREE from "three";

// 전설을 걸친 사람 둘레에 도는 별가루. 몸의 틀(hold)에 한 번 붙여 두고 보이고 숨기기만 한다.
// 시각은 그릴 때 셰이더 값이 스스로 읽는다 — 어느 놀이도 이것을 움직여 줄 필요가 없다

/** 별의 수 */
const COUNT = 26;
/** 몸 둘레의 반지름과 위아래 폭(틀 기준 — 키 1.2) */
const RADIUS = 0.62,
  HEIGHT = 1.35;

const VERTEX = `
attribute vec4 aSeed; uniform float uT; uniform float uPx; varying float vGlow; varying float vGold;
void main() {
  float climb = fract(aSeed.y + uT * (0.035 + 0.03 * aSeed.z)), turn = 6.2832 * aSeed.x + uT * (0.25 + 0.2 * aSeed.w);
  float r = ${RADIUS.toFixed(2)} * (0.8 + 0.45 * aSeed.z);
  vec3 p = vec3(cos(turn) * r, (climb - 0.5) * ${HEIGHT.toFixed(2)}, sin(turn) * r);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float twinkle = 0.5 + 0.5 * sin(uT * (2.0 + 3.0 * aSeed.w) + 40.0 * aSeed.x);
  vGlow = smoothstep(0.0, 0.15, climb) * smoothstep(1.0, 0.75, climb) * (0.35 + 0.65 * twinkle);
  vGold = step(0.5, aSeed.w);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uPx * (0.05 + 0.05 * aSeed.z) * (0.6 + 0.4 * twinkle) / -mv.z;
}`;

// 네 갈래 별: 가운데가 둥글고 십자로 뻗는다
const FRAGMENT = `
varying float vGlow; varying float vGold;
void main() {
  vec2 q = abs(gl_PointCoord * 2.0 - 1.0);
  float star = 1.0 - smoothstep(0.55, 0.75, pow(q.x, 0.5) + pow(q.y, 0.5) - 0.25);
  if (star * vGlow < 0.02) discard;
  gl_FragColor = vec4(mix(vec3(1.0), vec3(1.0, 0.83, 0.3), vGold), star * vGlow);
}`;

/** 별가루 한 무리 */
export class Aura {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor() {
    const seedSize = COUNT * 4,
      placeSize = COUNT * 3;
    const seeds = new Float32Array(seedSize),
      places = new Float32Array(placeSize);
    // 황금비로 흩어 놓는다 — 난수를 쓰지 않아 언제 봐도 고르게 퍼진다
    for (let i = 0; i < COUNT; i++) {
      seeds[i * 4] = (i * 0.618) % 1;
      seeds[i * 4 + 1] = (i * 0.755) % 1;
      seeds[i * 4 + 2] = (i * 0.569) % 1;
      seeds[i * 4 + 3] = (i * 0.414) % 1;
    }
    const geometry = new THREE.BufferGeometry(),
      place = new THREE.BufferAttribute(places, 3),
      seed = new THREE.BufferAttribute(seeds, 4);
    geometry.setAttribute("position", place);
    geometry.setAttribute("aSeed", seed);
    const px = { value: 800 };
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uT: {
          get value() {
            return performance.now() / 1000;
          },
        } as THREE.IUniform<number>,
        uPx: px,
      },
      transparent: true,
      depthWrite: false,
    });
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.visible = false;
    const size = new THREE.Vector2();
    this.points.onBeforeRender = (renderer) => {
      renderer.getDrawingBufferSize(size);
      px.value = size.y;
    };
  }
}
