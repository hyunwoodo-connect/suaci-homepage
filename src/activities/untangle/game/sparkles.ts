import * as THREE from "three";

// 튀는 빛 조각: 줄이 풀릴 때, 다 감았을 때 터진다. 점 하나하나가 날아가다 떨어져 사라진다

const MOST = 220,
  SLOTS = MOST * 3;
const GRAVITY = 3.2;

/** 터뜨릴 것 */
export interface Burst {
  x: number;
  y: number;
  z: number;
  count: number;
  color: string;
  /** 퍼지는 빠르기(m/초)와 사는 시간(초) */
  speed: number;
  life: number;
}

/** 빛 조각들 */
export class Sparkles {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly spots = new Float32Array(SLOTS);
  private readonly tints = new Float32Array(SLOTS);
  private readonly speeds = new Float32Array(SLOTS);
  private readonly left = new Float32Array(MOST);
  private readonly span = new Float32Array(MOST);
  private readonly hues = new Float32Array(SLOTS);
  private cursor = 0;
  private readonly tint = new THREE.Color();
  private readonly map: THREE.CanvasTexture;

  constructor() {
    const shape = new THREE.BufferGeometry();
    const places = new THREE.BufferAttribute(this.spots, 3),
      colors = new THREE.BufferAttribute(this.tints, 3);
    shape.setAttribute("position", places);
    shape.setAttribute("color", colors);
    this.map = roundDot();
    const material = new THREE.PointsMaterial({
      size: 0.085,
      map: this.map,
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.points = new THREE.Points(shape, material);
    this.points.frustumCulled = false;
    this.spots.fill(-99);
  }

  /** 한 자리에서 터뜨린다 */
  burst({ x, y, z, count, color, speed, life }: Burst) {
    this.tint.set(color);
    for (let n = 0; n < count; n += 1) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % MOST;
      const around = Math.random() * Math.PI * 2,
        up = 0.3 + Math.random() * 0.9,
        fast = speed * (0.4 + Math.random() * 0.6);
      const at = i * 3,
        { spots, speeds, hues, tint } = this;
      spots[at] = x;
      spots[at + 1] = y;
      spots[at + 2] = z;
      speeds[at] = Math.cos(around) * fast;
      speeds[at + 1] = up * fast;
      speeds[at + 2] = Math.sin(around) * fast;
      hues[at] = tint.r;
      hues[at + 1] = tint.g;
      hues[at + 2] = tint.b;
      this.span[i] = life * (0.6 + Math.random() * 0.4);
      this.left[i] = this.span[i];
    }
  }

  /** 한 프레임 */
  update(dt: number) {
    const { spots, speeds, left, tints, hues } = this;
    for (let i = 0; i < MOST; i += 1) {
      if (left[i] <= 0) continue;
      left[i] -= dt;
      const at = i * 3;
      speeds[at + 1] -= GRAVITY * dt;
      spots[at] += speeds[at] * dt;
      spots[at + 1] += speeds[at + 1] * dt;
      spots[at + 2] += speeds[at + 2] * dt;
      // 탁자에 닿으면 한 번 튄다
      if (spots[at + 1] < 0.01 && speeds[at + 1] < 0) speeds[at + 1] *= -0.4;
      const ratio = left[i] / this.span[i],
        fade = Math.max(0, ratio);
      tints[at] = hues[at] * fade;
      tints[at + 1] = hues[at + 1] * fade;
      tints[at + 2] = hues[at + 2] * fade;
      if (left[i] <= 0) spots[at + 1] = -99;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }

  /** 떠 있는 것을 모두 치운다 */
  clear() {
    this.left.fill(0);
    this.spots.fill(-99);
    this.tints.fill(0);
  }

  dispose() {
    this.points.geometry.dispose();
    this.points.material.dispose();
    this.map.dispose();
  }
}

/* ─── 내부 ─────────────────────────── */

function roundDot(): THREE.CanvasTexture {
  const pad = document.createElement("canvas");
  pad.width = 64;
  pad.height = 64;
  const pen = pad.getContext("2d");
  if (pen) {
    const glow = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, "#ffffff");
    glow.addColorStop(0.4, "rgba(255,255,255,.8)");
    glow.addColorStop(1, "rgba(255,255,255,0)");
    pen.fillStyle = glow;
    pen.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(pad);
}
