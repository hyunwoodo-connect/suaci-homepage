import * as THREE from "three";

import { FLAT } from "./math";

// 눈 천사: 누운 몸의 팔다리가 실제로 쓸고 간 자리를 눈금 없이 눌러 새긴다. 가장자리는 부드럽고, 벽은 빛의 반대쪽이 어둡다

/** 자국을 담는 판의 한 변(m) · 그림의 한 변(px) */
const SIDE = 3.4,
  PIXELS = 256;
/** 한 줄을 이루는 자국의 수 */
const STAMPS = 10;

/** 몸의 한 부분: a 에서 b 까지, 두께의 반(m) */
export interface Limb {
  a: THREE.Vector3;
  b: THREE.Vector3;
  wide: number;
}

/** 눈에 눌린 자국 */
export class SnowAngel {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly pen: CanvasRenderingContext2D | null;
  private readonly map: THREE.CanvasTexture;
  private readonly dot = softDot();

  constructor() {
    const pad = document.createElement("canvas");
    pad.width = PIXELS;
    pad.height = PIXELS;
    this.pen = pad.getContext("2d");
    this.map = new THREE.CanvasTexture(pad);
    const shape = new THREE.PlaneGeometry(SIDE, SIDE);
    shape.rotateX(FLAT);
    const paint = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.map } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(shape, paint);
    this.wipe();
  }

  /** 자국을 지우고 감춘다 */
  wipe() {
    this.pen?.clearRect(0, 0, PIXELS, PIXELS);
    this.map.needsUpdate = true;
    this.mesh.visible = false;
  }

  /** (x, z)를 가운데로 자국을 받을 판을 깐다 */
  lay(x: number, z: number) {
    this.mesh.position.set(x, 0.02, z);
    this.mesh.visible = true;
  }

  /** 닿아 있는 부분만큼 눈이 눌린다. share: 이번에 눌리는 몫(0..1) */
  press(limbs: readonly Limb[], share: number) {
    const { pen, dot } = this,
      { x, z } = this.mesh.position;
    if (!pen) return;
    pen.globalAlpha = share;
    for (const { a, b, wide } of limbs)
      for (let i = 0; i < STAMPS; i += 1) {
        const along = i / (STAMPS - 1),
          atX = a.x + (b.x - a.x) * along - x,
          atZ = a.z + (b.z - a.z) * along - z,
          size = ((wide * 2) / SIDE) * PIXELS,
          left = (atX / SIDE + 0.5) * PIXELS - size / 2,
          top = (atZ / SIDE + 0.5) * PIXELS - size / 2;
        pen.drawImage(dot, left, top, size, size);
      }
    this.map.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.map.dispose();
  }
}

/* ─── 내부 ─────────────────────────── */

const VERTEX = `
  varying vec2 spot;
  void main() {
    spot = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
// 빛은 왼쪽 앞에서 온다: 그쪽 벽은 그늘지고 맞은편 턱은 밝다
const FRAGMENT = `
  uniform sampler2D map;
  varying vec2 spot;
  float deep(vec2 at) { return smoothstep(0.08, 0.9, texture2D(map, at).a); }
  void main() {
    float d = 0.012;
    float here = deep(spot);
    float across = deep(spot + vec2(d, 0.0)) - deep(spot - vec2(d, 0.0));
    float along = deep(spot + vec2(0.0, d)) - deep(spot - vec2(0.0, d));
    float lit = dot(vec2(across, along), normalize(vec2(-0.7, 0.7)));
    vec3 tint = mix(vec3(0.32, 0.50, 0.86), vec3(0.14, 0.27, 0.66), clamp(-lit * 1.3, 0.0, 1.0));
    tint = mix(tint, vec3(1.0), clamp(lit * 1.2, 0.0, 0.85));
    float edge = clamp(abs(lit) * 1.4, 0.0, 0.9);
    gl_FragColor = vec4(tint, max(here * 0.8, edge * here));
    #include <colorspace_fragment>
  }
`;

// 가운데가 진하고 가장자리로 스러지는 점
function softDot(): HTMLCanvasElement {
  const pad = document.createElement("canvas"),
    half = 32;
  pad.width = half * 2;
  pad.height = half * 2;
  const pen = pad.getContext("2d");
  if (!pen) return pad;
  const fade = pen.createRadialGradient(half, half, 0, half, half, half);
  fade.addColorStop(0, "rgba(255,255,255,1)");
  fade.addColorStop(0.5, "rgba(255,255,255,0.8)");
  fade.addColorStop(1, "rgba(255,255,255,0)");
  pen.fillStyle = fade;
  pen.fillRect(0, 0, pad.width, pad.height);
  return pad;
}
