import * as THREE from "three";

import { swing } from "./curve";
import type { Daylight } from "./daylight";
import { sunDirection } from "./daylight";
import { ROOM } from "./palette";
import type { PlushUniforms } from "./plush";
import { plushMaterial } from "./plush";
import { Solid } from "./solid";
import { WALL_Z, WINDOW } from "./spots";

// 창: 창밖의 하늘, 창틀, 바람에 흔들리는 커튼, 창에서 침대로 드는 빛줄기와 그 속의 먼지.
// 빛줄기는 해가 비추는 쪽을 따라 기울어서, 이불에 앉은 창 모양의 볕과 늘 이어진다

const SKY_VERTEX = `varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKY_FRAGMENT = `
  varying vec2 vAt; uniform vec3 uHigh; uniform vec3 uLow; uniform vec3 uSun; uniform float uStars; uniform float uTime; uniform float uRise;
  float dice(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float hill(float x, float base, float seed) {
    return base + 0.05 * sin(x * 7.0 + seed) + 0.03 * sin(x * 17.0 + seed * 2.3);
  }
  void main() {
    vec3 color = mix(uLow, uHigh, smoothstep(0.2, 0.95, vAt.y));
    vec2 cell = vAt * vec2(26.0, 20.0);
    float star = dice(floor(cell));
    float dotted = smoothstep(0.16, 0.0, length(fract(cell) - 0.5)) * step(0.9, star);
    color += dotted * uStars * (0.6 + 0.4 * sin(uTime * 2.0 + star * 60.0));
    vec2 sunAt = vec2(0.60, mix(0.05, 0.66, uRise));
    float away = length((vAt - sunAt) * vec2(1.25, 1.0));
    color += uSun * (smoothstep(0.42, 0.0, away) * 0.2) * (1.0 - uStars * 0.8);
    color = mix(color, vec3(1.0, 0.98, 0.9), smoothstep(0.085, 0.075, away) * (1.0 - uStars));
    vec2 moon = (vAt - vec2(0.34, 0.74)) * vec2(1.25, 1.0);
    float crescent = smoothstep(0.085, 0.078, length(moon)) * smoothstep(0.066, 0.074, length(moon - vec2(0.035, 0.02)));
    color = mix(color, vec3(1.0, 0.95, 0.8), crescent * uStars);
    float far = step(vAt.y, hill(vAt.x, 0.27, 1.0));
    color = mix(color, mix(uLow, uHigh, 0.62) * 0.86, far);
    float near = step(vAt.y, hill(vAt.x * 1.3, 0.17, 4.2));
    color = mix(color, mix(uLow, uHigh, 0.85) * 0.6, near);
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }`;

const BEAM_VERTEX = `
  uniform vec3 uFlow; uniform vec3 uFrom; varying vec3 vAt;
  void main() { vAt = position;
    vec3 at = uFrom + vec3(position.x * ${(WINDOW.width / 2).toFixed(2)}, position.y * ${(WINDOW.height / 2).toFixed(2)}, 0.0) + uFlow * position.z * 4.4;
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0); }`;
const BEAM_FRAGMENT = `
  varying vec3 vAt; uniform vec3 uTint; uniform float uPower; uniform float uTime;
  void main() {
    float side = smoothstep(1.0, 0.72, abs(vAt.x)) * smoothstep(0.0, 0.10, abs(vAt.x));
    float streak = 0.75 + 0.25 * sin(vAt.x * 13.0 + sin(vAt.z * 2.0 + uTime * 0.3) * 1.2);
    float fade = smoothstep(0.0, 0.3, vAt.z) * pow(1.0 - vAt.z, 1.3);
    gl_FragColor = vec4(uTint, side * streak * fade * uPower);
    #include <colorspace_fragment>
  }`;
const DUST_VERTEX = `
  uniform vec3 uFlow; uniform vec3 uFrom; uniform float uTime; uniform float uSize; varying float vGlow;
  void main() {
    float along = fract(position.z + uTime * 0.012);
    vec3 at = uFrom + vec3(position.x * ${(WINDOW.width / 2).toFixed(2)}, position.y * ${(WINDOW.height / 2).toFixed(2)}, 0.0) + uFlow * along * 4.0;
    at += 0.09 * vec3(sin(uTime * 0.7 + position.x * 40.0), sin(uTime * 0.5 + position.y * 50.0), cos(uTime * 0.6 + position.z * 60.0));
    vGlow = sin(along * 3.1416) * (0.55 + 0.45 * sin(uTime * 1.7 + position.z * 90.0));
    vec4 seen = viewMatrix * vec4(at, 1.0);
    gl_PointSize = uSize * (0.6 + fract(position.x * 7.7)) / -seen.z;
    gl_Position = projectionMatrix * seen; }`;
const DUST_FRAGMENT = `
  uniform vec3 uTint; uniform float uPower; varying float vGlow;
  void main() {
    float soft = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(uTint, soft * vGlow * uPower);
    #include <colorspace_fragment>
  }`;

/** 커튼이 걸린 자리와 길이(m) */
const CURTAIN_Y = WINDOW.y + 0.11,
  CURTAIN_Z = WALL_Z + 0.37,
  CURTAIN_LENGTH = 1.66;
const QUARTER = Math.PI / 2,
  HALF = WINDOW.width / 2,
  TALL = WINDOW.height / 2;

type Triple = [number, number, number];

/** 창틀: 세로 둘·위·가운데 살 둘, 그리고 알람이 올라앉는 창턱 */
const FRAME: readonly { size: Triple; at: Triple }[] = [
  { size: [0.1, WINDOW.height + 0.2, 0.16], at: [WINDOW.x - HALF, WINDOW.y, WALL_Z] },
  { size: [0.1, WINDOW.height + 0.2, 0.16], at: [WINDOW.x + HALF, WINDOW.y, WALL_Z] },
  { size: [WINDOW.width + 0.2, 0.1, 0.16], at: [WINDOW.x, WINDOW.y + TALL, WALL_Z] },
  { size: [0.06, WINDOW.height, 0.07], at: [WINDOW.x, WINDOW.y, WALL_Z] },
  { size: [WINDOW.width, 0.06, 0.07], at: [WINDOW.x, WINDOW.y + 0.12, WALL_Z] },
  { size: [WINDOW.width + 0.36, 0.09, 0.36], at: [WINDOW.x, WINDOW.y - TALL, WALL_Z + 0.13] },
];

/** 겹쳐 놓는 빛의 장수와 먼지의 수 */
const SHEETS = 9,
  MOTES = 90;

/** 창과 거기서 드는 빛 */
export class WindowView {
  readonly root = new THREE.Group();
  private readonly uniforms = {
    uHigh: { value: new THREE.Color() },
    uLow: { value: new THREE.Color() },
    uSun: { value: new THREE.Color() },
    uTint: { value: new THREE.Color() },
    uStars: { value: 0 },
    uRise: { value: 0 },
    uTime: { value: 0 },
    uPower: { value: 0 },
    uSize: { value: 1 },
    uFlow: { value: new THREE.Vector3(0, -0.6, 0.8) },
    uFrom: { value: new THREE.Vector3(WINDOW.x, WINDOW.y, WALL_Z) },
  };
  private readonly dustPower = { value: 0 };
  private readonly curtains: THREE.Mesh[] = [];
  private readonly rest: Float32Array;

  constructor(plush: PlushUniforms) {
    this.addSky();
    this.addFrame();
    const cloth = plushMaterial(plush, { color: ROOM.curtain, side: THREE.DoubleSide }, true);
    const curtain = new THREE.PlaneGeometry(0.44, CURTAIN_LENGTH, 44, 10);
    this.rest = Float32Array.from(curtain.attributes.position.array);
    for (const side of [-1, 1]) {
      const own = side === 1 ? curtain : curtain.clone();
      const mesh = new THREE.Mesh(own, cloth);
      const x = WINDOW.x + side * (WINDOW.width / 2 + 0.02);
      mesh.position.set(x, CURTAIN_Y, CURTAIN_Z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.curtains.push(mesh);
      this.root.add(mesh);
    }
    this.addBeam();
    this.addDust();
  }

  /** 한 프레임: 하늘과 빛줄기를 그때의 빛으로. rise 는 하루가 간 정도(0..1), pixels 는 1m 거리의 먼지 크기 */
  update(light: Daylight, rise: number, time: number, pixels: number) {
    const { uniforms } = this;
    uniforms.uHigh.value.copy(light.high);
    uniforms.uLow.value.copy(light.low);
    uniforms.uSun.value.copy(light.sun);
    uniforms.uTint.value.copy(light.sun);
    uniforms.uStars.value = light.stars;
    uniforms.uRise.value = rise;
    uniforms.uTime.value = time;
    uniforms.uPower.value = light.beam * 0.24;
    uniforms.uSize.value = pixels;
    this.dustPower.value = 0.25 + light.beam * 1.5;
    sunDirection(light, uniforms.uFlow.value);
    this.curtains.forEach((curtain, i) => this.sway(curtain, i === 0 ? -1 : 1, time));
  }

  /* ─── 내부 ─────────────────────────── */

  // 커튼: 주름이 잡혀 있고, 아래로 갈수록 바람에 안쪽으로 부푼다
  private sway(curtain: THREE.Mesh, side: number, time: number) {
    const { position } = curtain.geometry.attributes;
    for (let i = 0; i < position.count; i += 1) {
      const x = this.rest[i * 3],
        y = this.rest[i * 3 + 1];
      const down = 0.5 - y / CURTAIN_LENGTH;
      const lag = side + down * 2,
        wind = swing(time, 0.9, 0.5, lag) + 0.5;
      const depth = 0.035 + 0.02 * down,
        slant = down * 1.5,
        pleat = swing(x, 50, depth, slant);
      const px = x * (1 - swing(down, 3, 0.12)) - side * wind * down * down * 0.09,
        pz = pleat + wind * down * down * 0.2;
      position.setXYZ(i, px, y, pz);
    }
    position.needsUpdate = true;
    curtain.geometry.computeVertexNormals();
  }

  private addSky() {
    const width = WINDOW.width + 1.6,
      height = WINDOW.height + 1.2;
    const geometry = new THREE.PlaneGeometry(width, height);
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
    });
    const sky = new THREE.Mesh(geometry, material);
    const skyY = WINDOW.y + 0.1,
      skyZ = WALL_Z - 0.7;
    sky.position.set(WINDOW.x, skyY, skyZ);
    this.root.add(sky);
  }

  private addFrame() {
    const solid = new Solid();
    for (const { size, at } of FRAME) solid.box(size, ROOM.trim, { at });
    // 커튼 봉과 그 양 끝의 구슬
    const rodY = WINDOW.y + TALL + 0.2,
      reach = WINDOW.width / 2 + 0.48,
      rodLength = reach * 2;
    const rod = new THREE.CylinderGeometry(0.028, 0.028, rodLength, 12);
    solid.add(rod, ROOM.woodDark, { at: [WINDOW.x, rodY, CURTAIN_Z], turn: [0, 0, QUARTER] });
    for (const side of [-1, 1]) {
      const x = WINDOW.x + side * reach;
      const knob = new THREE.SphereGeometry(0.06, 14, 10);
      solid.add(knob, ROOM.woodDark, { at: [x, rodY, CURTAIN_Z] });
    }
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    const shape = solid.build(),
      frame = new THREE.Mesh(shape, material);
    frame.castShadow = true;
    frame.receiveShadow = true;
    this.root.add(frame);
  }

  private addBeam() {
    const spots: number[] = [],
      index: number[] = [];
    for (let i = 0; i < SHEETS; i += 1) {
      const y = (i / (SHEETS - 1)) * 1.9 - 0.95,
        at = i * 4;
      spots.push(-1, y, 0, 1, y, 0, -1, y, 1, 1, y, 1);
      const right = at + 1,
        far = at + 2,
        farRight = at + 3;
      index.push(at, far, right, right, far, farRight);
    }
    const geometry = new THREE.BufferGeometry();
    const position = new THREE.Float32BufferAttribute(spots, 3);
    geometry.setAttribute("position", position);
    geometry.setIndex(index);
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: BEAM_VERTEX,
      fragmentShader: BEAM_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(geometry, material);
    beam.frustumCulled = false;
    beam.renderOrder = 5;
    this.root.add(beam);
  }

  private addDust() {
    const spots: number[] = [];
    for (let i = 0; i < MOTES; i += 1) {
      const x = Math.random() * 1.9 - 0.95,
        y = Math.random() * 1.9 - 0.95,
        along = Math.random();
      spots.push(x, y, along);
    }
    const geometry = new THREE.BufferGeometry();
    const position = new THREE.Float32BufferAttribute(spots, 3);
    geometry.setAttribute("position", position);
    const material = new THREE.ShaderMaterial({
      uniforms: { ...this.uniforms, uPower: this.dustPower },
      vertexShader: DUST_VERTEX,
      fragmentShader: DUST_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const dust = new THREE.Points(geometry, material);
    dust.frustumCulled = false;
    dust.renderOrder = 6;
    this.root.add(dust);
  }
}
