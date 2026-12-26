import * as THREE from "three";

import type { WorldUniforms } from "./bend";
import { bend } from "./bend";
import { portion } from "./motion";
import * as C from "./palette";
import { LANE_WIDTH, SECTION_LENGTH } from "./rules";

// 바닥 한 장: 사람을 따라다니며, 그 자리의 s·x 로 구간마다 다른 무늬를 그린다.
// 흰 산책로 → 벽돌 골목 → 큰 돌 광장 → 나무 데크와 강물

/** 바닥의 너비와 길이(m)·앞뒤로 자른 수(많아야 매끈하게 휜다) */
const WIDTH = 90,
  LENGTH = 112,
  SLICES = 56;
/** 사람 뒤로 남기는 길이(m) */
const BEHIND = 12;
/** 세운 판을 바닥에 눕히는 각 */
const FLAT = -Math.PI / 2;
/** 산책로의 반 너비(m) */
const PATH_HALF = 2.5;
const HALF_LANE = LANE_WIDTH / 2;

const VERTEX_HEAD = `varying vec3 vSpot;
`;
const BEGIN = `vSpot = (modelMatrix * vec4(transformed, 1.0)).xyz;`;

const FRAGMENT_HEAD = `varying vec3 vSpot;
uniform vec3 uGrass, uGrassDark, uCream, uStone, uWater, uWaterLight, uWood, uWoodDark;
uniform vec3 uHero;
float hash(vec2 p) { return fract(sin(dot(mod(p, 289.0), vec2(127.1, 311.7))) * 43758.5453); }
// 선을 화면의 굵기에 맞춰 흐린다 — 멀리서 반짝이지 않게
float line(float v, float period, float half_) {
  float d = abs(fract(v / period + 0.5) - 0.5) * period, w = fwidth(v);
  return (1.0 - smoothstep(half_ - w, half_ + w, d)) * clamp(1.6 - w * 3.0 / period, 0.0, 1.0);
}
float over(float edge, float v) { float w = fwidth(v) + 0.001; return smoothstep(edge - w, edge + w, v); }
float dots(vec2 p, float cell, float r, float chance) {
  vec2 id = floor(p / cell), q = fract(p / cell) - 0.5;
  vec2 off = (vec2(hash(id), hash(id + 7.0)) - 0.5) * 0.6;
  float d = length(q - off) * cell, w = fwidth(p.x) + fwidth(p.y) * 0.4;
  return step(1.0 - chance, hash(id + 3.0)) * (1.0 - smoothstep(r - w, r + w, d)) * clamp(1.4 - w * 9.0, 0.0, 1.0);
}
vec3 grass(float x, float s) {
  float stripe = over(0.0, sin((s + x * 0.35) * 0.9));
  vec3 c = mix(uGrass, uGrassDark, stripe);
  c = mix(c, vec3(1.0), dots(vec2(x, s), 0.9, 0.07, 0.45));
  return mix(c, vec3(1.0, 0.62, 0.78), dots(vec2(x + 40.0, s), 0.75, 0.08, 0.5));
}
vec3 park(float x, float s) {
  float ax = abs(x);
  vec3 path = mix(uCream, uCream * 0.95, line(s, 2.4, 0.03));
  path = mix(path, vec3(1.0, 0.66, 0.8), dots(vec2(x, s), 0.7, 0.06, 0.4));
  vec3 edge = vec3(1.0);
  vec3 c = mix(path, edge, over(${PATH_HALF.toFixed(2)} - 0.05, ax));
  return mix(c, grass(x, s), over(${PATH_HALF.toFixed(2)} + 0.16, ax));
}
vec3 market(float x, float s) {
  float ax = abs(x), row = floor(s / 0.42), bx = x + mod(row, 2.0) * 0.42;
  float tone = hash(vec2(floor(bx / 0.84), row));
  float close = clamp(1.5 - fwidth(s) * 5.0, 0.0, 1.0);
  vec3 brick = mix(vec3(1.0, 0.72, 0.52), vec3(1.0, 0.82, 0.62), mix(0.5, tone, close));
  brick = mix(brick, vec3(1.0, 0.91, 0.78), max(line(s, 0.42, 0.018), line(bx, 0.84, 0.018)) * 0.8);
  vec3 walk = mix(uStone, uStone * 0.9, max(line(s, 1.2, 0.02), line(x, 1.2, 0.02)));
  vec3 c = mix(brick, vec3(1.0), over(${PATH_HALF.toFixed(2)}, ax));
  return mix(c, walk, over(${PATH_HALF.toFixed(2)} + 0.18, ax));
}
vec3 plaza(float x, float s) {
  float ax = abs(x);
  float check = mod(floor(x / 1.5 + 0.5) + floor(s / 1.5), 2.0);
  vec3 tile = mix(vec3(1.0, 0.97, 0.92), vec3(0.62, 0.87, 0.93), check);
  vec3 wide = mix(vec3(1.0, 0.93, 0.8), vec3(1.0, 0.86, 0.68), mod(floor((x + s) / 3.0) + floor((x - s) / 3.0), 2.0));
  vec3 c = mix(tile, vec3(1.0), over(2.25, ax));
  return mix(c, wide, over(2.55, ax));
}
vec3 river(float x, float s) {
  float plank = hash(vec2(floor(s / 0.5), 1.0));
  float close = clamp(1.5 - fwidth(s) * 4.0, 0.0, 1.0);
  vec3 deck = mix(uWood, vec3(1.0, 0.82, 0.58), mix(0.5, plank, close));
  deck = mix(deck, uWoodDark, line(s, 0.5, 0.02) * 0.75);
  float ripple = sin(s * 1.1 + sin(x * 1.3 + uTime * 1.2) * 1.4 + uTime * 0.8) * sin(x * 0.7 - uTime * 0.6);
  vec3 water = mix(uWater, uWaterLight, smoothstep(0.55, 0.95, ripple) * 0.85);
  water = mix(water, vec3(1.0), dots(vec2(x, s + uTime * 0.7), 1.9, 0.09, 0.3));
  vec3 c = mix(deck, water, over(3.45, x));
  c = mix(c, vec3(1.0), over(-${(PATH_HALF + 0.16).toFixed(2)}, x) * (1.0 - over(-${PATH_HALF.toFixed(2)}, x)));
  return mix(grass(x, s), c, over(-${(PATH_HALF + 0.16).toFixed(2)}, x));
}
`;
// 줄을 가르는 두 선, 가려는 줄의 밝은 띠(사람 앞 몇 m), 판정의 자리에 그리는 발밑 고리 — 어느 줄에 있는지가 바닥에서 읽힌다
const LANE_MARKS = `{
  float s = -vSpot.z, x = vSpot.x, ahead = s - uHero.y;
  float edges = line(x - ${HALF_LANE.toFixed(2)}, ${LANE_WIDTH.toFixed(1)}, 0.035) * (1.0 - over(${LANE_WIDTH.toFixed(1)}, abs(x)));
  diffuseColor.rgb *= 1.0 - 0.2 * edges;
  float band = 1.0 - over(${HALF_LANE.toFixed(2)} - 0.04, abs(x - uHero.z));
  float road = 1.0 - over(${(LANE_WIDTH * 1.5).toFixed(2)}, abs(x));
  float reach = smoothstep(-1.5, 0.5, ahead) * (1.0 - smoothstep(6.0, 20.0, ahead));
  // 흰 길에서도 보이게: 가려는 줄은 밝히고 나머지 두 줄은 조금 가라앉힌다
  diffuseColor.rgb *= 1.0 - 0.13 * (1.0 - band) * road * reach;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), band * reach * 0.3);
  float away = length(vec2(x - uHero.x, ahead));
  float rim = 1.0 - smoothstep(0.05, 0.09, abs(away - 0.52)), core = 1.0 - smoothstep(0.02, 0.05, abs(away - 0.46));
  diffuseColor.rgb *= 1.0 - 0.34 * rim;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), core);
}`;
const COLOR = `{
  float s = -vSpot.z, x = vSpot.x, at = mod(floor(max(s, 0.0) / ${SECTION_LENGTH.toFixed(1)}), 4.0);
  diffuseColor.rgb = at < 0.5 ? park(x, s) : at < 1.5 ? market(x, s) : at < 2.5 ? plaza(x, s) : river(x, s);
}
${LANE_MARKS}`;

/** 바닥 */
export class Ground {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshLambertMaterial>;
  /** 사람의 x·s 와 가려는 줄의 x */
  private readonly hero = new THREE.Vector3();

  constructor(world: WorldUniforms) {
    const geometry = new THREE.PlaneGeometry(WIDTH, LENGTH, 12, SLICES);
    geometry.rotateX(FLAT);
    const middle = BEHIND - LENGTH / 2;
    geometry.translate(0, 0, middle);
    const material = new THREE.MeshLambertMaterial();
    const uniforms = {
      uGrass: { value: new THREE.Color(C.GRASS) },
      uGrassDark: { value: new THREE.Color(C.GRASS_DARK) },
      uCream: { value: new THREE.Color(C.CREAM) },
      uStone: { value: new THREE.Color(C.STONE) },
      uWater: { value: new THREE.Color(C.WATER) },
      uWaterLight: { value: new THREE.Color(C.WATER_LIGHT) },
      uWood: { value: new THREE.Color(C.WOOD) },
      uWoodDark: { value: new THREE.Color(C.WOOD_DARK) },
      uHero: { value: this.hero },
    };
    bend(material, world, {
      key: "ground",
      vertexHead: VERTEX_HEAD,
      begin: BEGIN,
      fragmentHead: FRAGMENT_HEAD,
      color: COLOR,
      uniforms,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  /** 사람(판정의 x·s)을 따라가고, 가려는 줄(laneX)을 밝힌다 */
  follow(x: number, s: number, lane: number, dt: number) {
    this.mesh.position.z = -s;
    const glide = this.hero.z + (lane - this.hero.z) * portion(dt, 22);
    this.hero.set(x, s, glide);
  }

  /** 치운다 */
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
