import * as THREE from "three";

import { REDUCED_MOTION } from "@/lib/game-kit/theme";

import type { Pass } from "./rope";

// 언제 무엇을 하나를 알리는 고리: 줄이 올 자리(발밑이나 머리 높이)로 조여 들다가, 지금이면 확 밝아진다

const PAD = 0.46,
  FAR = 0.62;
const TONES = { low: "#ffffff", double: "#ff8a3d", high: "#ff4f8b", now: "#caf15e" } as const;
/** 엎드리라는 고리가 뜨는 높이(m)와 넓이 — 얼굴을 가로지르지 않게 머리 위다 */
const HEAD = { tall: 1.78, wide: 1.52 } as const,
  HIGH_FAR = 0.14,
  HIGH_PAD = 0.38;

/** 고리 표시 */
export class Marks {
  readonly root = new THREE.Group();
  private readonly pad: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly rings: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private glow = 0;

  constructor() {
    const disc = new THREE.CircleGeometry(PAD, 40),
      chalk = paint("#ffffff", 0.35);
    this.pad = new THREE.Mesh(disc, chalk);
    this.pad.rotation.x = -Math.PI / 2;
    this.pad.position.y = 0.008;
    this.root.add(this.pad);
    for (let i = 0; i < 2; i += 1) {
      const hoop = new THREE.TorusGeometry(1, 0.045, 6, 48),
        glowing = paint("#ffffff", 0.9),
        ring = new THREE.Mesh(hoop, glowing);
      ring.rotation.x = Math.PI / 2;
      this.rings.push(ring);
      this.root.add(ring);
    }
  }

  /** x: 서 있는 자리. cue: 볼 줄과 남은 정도(없으면 감춘다) */
  update(
    dt: number,
    time: number,
    x: number,
    cue: { pass: Pass; left: number } | null,
    isWide: boolean,
  ) {
    this.root.position.x = x;
    // 눕힌 화면은 위가 좁다: 위 표시줄에 가리지 않게 낮춘다
    const high = isWide ? HEAD.wide : HEAD.tall;
    const faded = this.glow - dt * 5;
    this.glow = Math.max(0, faded);
    const isSoon = cue !== null && cue.left < 1 && cue.left > -0.7,
      kind = cue?.pass.kind === "high" ? "high" : cue?.pass.double ? "double" : "low",
      left = isSoon ? Math.max(0, cue.left) : 1,
      isNow = isSoon && cue.left < 0.22;
    if (isNow) this.glow = 1;
    const tone = this.glow > 0 && kind !== "high" ? TONES.now : TONES.low;
    this.pad.material.color.set(tone);
    this.pad.material.opacity = 0.35 + this.glow * 0.6;
    for (const [i, ring] of this.rings.entries()) {
      const isUsed = isSoon && (i === 0 || kind === "double");
      ring.visible = isUsed;
      if (!isUsed) continue;
      const beatPhase = time * 9,
        beat = isNow && !REDUCED_MOTION ? Math.sin(beatPhase) * 0.03 : 0,
        far = kind === "high" ? HIGH_FAR : FAR,
        near = kind === "high" ? HIGH_PAD : PAD,
        size = near + 0.04 + left * far + i * 0.17 + beat;
      ring.scale.set(size, size, 1.4);
      ring.position.y = kind === "high" ? high : 0.03;
      const color = isNow ? TONES.now : TONES[kind];
      ring.material.color.set(color);
      const shown = (1 - left) * 3;
      ring.material.opacity = Math.min(0.95, shown);
    }
  }

  hide() {
    this.root.visible = false;
  }

  show() {
    this.root.visible = true;
    this.glow = 0;
  }
}

/* ─── 내부 ─────────────────────────── */

function paint(color: string, opacity: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false });
}
