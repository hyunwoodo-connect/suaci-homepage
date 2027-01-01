import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { REDUCED_MOTION } from "@/lib/game-kit/theme";

// 하늘과 빛과 내리는 눈: 눈사람을 세울수록 날이 저물고 눈이 굵어지다가, 셋이 다 서면 해가 비껴 든다

const FLAKES = 170;
/** 세운 수에 따라 바뀌는 하늘과 빛: 푸른 새벽 · 파란 낮 · 눈 펑펑 오는 짙푸른 저녁 · 비껴드는 주황 해 */
const MOODS = [
  { sky: "#cfe6ff", sun: "#f1f6ff", air: "#f4f9ff", low: "#c6dcff", power: 1.8, fill: 1.5 },
  { sky: "#aed6ff", sun: "#eaf3ff", air: "#eaf4ff", low: "#b4d2ff", power: 1.75, fill: 1.45 },
  { sky: "#8fb2ee", sun: "#d6e4ff", air: "#d8e6ff", low: "#9dbbf5", power: 1.6, fill: 1.5 },
  { sky: "#ffc08a", sun: "#ffb271", air: "#eef0ff", low: "#c3ceff", power: 3.2, fill: 1.5 },
] as const;
const LAST = MOODS.length - 1;

/** 하늘 */
export class Sky {
  readonly flakes = flakes();
  readonly color = new THREE.Color();
  private readonly tint = new THREE.Color();
  /** 해가 낮아진 정도(0..1) */
  private low = 0;

  constructor(
    private readonly sun: THREE.DirectionalLight,
    private readonly air: THREE.HemisphereLight,
  ) {}

  /** 세운 눈사람 수(stage)의 빛으로 다가간다. (x, z): 카메라가 보는 자리. dt 가 1 이상이면 바로 바꾼다 */
  update(dt: number, time: number, stage: number, x: number, z: number) {
    const at = Math.min(LAST, stage),
      mood = MOODS[at],
      isOut = at === LAST,
      { sun, air, tint, color } = this,
      quick = isOut ? 3.2 : 1.6,
      share = dt >= 1 ? 1 : ease(quick, dt);
    const blend = (paint: THREE.Color, to: string) => {
      tint.set(to);
      paint.lerp(tint, share);
    };
    blend(color, mood.sky);
    blend(sun.color, mood.sun);
    blend(air.color, mood.air);
    blend(air.groundColor, mood.low);
    sun.intensity += (mood.power - sun.intensity) * share;
    air.intensity += (mood.fill - air.intensity) * share;
    // 해가 낮게 비껴들면 그림자가 길어진다
    this.low += ((isOut ? 1 : 0) - this.low) * share;
    const left = x - 5 - this.low * 4,
      high = 11 - this.low * 3.4,
      front = z + 5 - this.low * 1.5;
    sun.position.set(left, high, front);
    sun.target.position.set(x, 0, z);
    const thick = isOut ? 0 : 0.35 + at * 0.2,
      { material } = this.flakes;
    material.opacity += (thick - material.opacity) * share;
    this.blow(dt, time, at, x, z);
  }

  /* ─── 내부 ─────────────────────────── */

  private blow(dt: number, time: number, stage: number, x: number, z: number) {
    const { flakes } = this;
    flakes.position.set(x, 0, z);
    if (REDUCED_MOTION || dt >= 1) return;
    const at = flakes.geometry.attributes.position,
      fall = dt * (0.9 + stage * 0.6);
    for (let i = 0; i < FLAKES; i += 1) {
      const y = at.getY(i) - fall * (0.7 + (i % 5) * 0.15),
        next = y < 0 ? y + 9 : y,
        phase = time + i,
        drift = at.getX(i) + Math.sin(phase) * dt * 0.3;
      at.setY(i, next);
      at.setX(i, drift);
    }
    at.needsUpdate = true;
    const many = FLAKES * (0.3 + stage * 0.35),
      shown = Math.min(FLAKES, many),
      count = Math.floor(shown);
    flakes.geometry.setDrawRange(0, count);
  }
}

/* ─── 내부 ─────────────────────────── */

function flakes(): THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> {
  const numbers = FLAKES * 3,
    at = new Float32Array(numbers);
  for (let i = 0; i < FLAKES; i += 1) {
    const x = (Math.random() - 0.5) * 15,
      y = Math.random() * 9,
      z = (Math.random() - 0.5) * 15,
      from = i * 3;
    at.set([x, y, z], from);
  }
  const shape = new THREE.BufferGeometry(),
    spots = new THREE.BufferAttribute(at, 3);
  shape.setAttribute("position", spots);
  const pad = document.createElement("canvas");
  pad.width = 32;
  pad.height = 32;
  const pen = pad.getContext("2d");
  if (pen) {
    pen.fillStyle = "#ffffff";
    pen.arc(16, 16, 14, 0, 7);
    pen.fill();
  }
  const map = new THREE.CanvasTexture(pad),
    paint = new THREE.PointsMaterial({
      map,
      size: 0.09,
      transparent: true,
      depthWrite: false,
      color: "#ffffff",
    });
  const points = new THREE.Points(shape, paint);
  points.frustumCulled = false;
  return points;
}
