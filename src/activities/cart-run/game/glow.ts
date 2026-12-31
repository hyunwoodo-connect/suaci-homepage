import * as THREE from "three";

import type { Snack } from "./course";

// 어두운 가게에서 간식을 알리는 빛: 한쪽 줄에만 있는 간식 밑의 동그란 빛과, 마지막 간식에서 솟는 빛기둥

const DISCS = 8;
const LYING = -Math.PI / 2;
type Light = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

/** 바닥의 빛 */
export class Glow {
  readonly root = new THREE.Group();
  private readonly discs: Light[] = [];
  private readonly beam: Light;
  private readonly ring: Light;
  private used = 0;

  constructor() {
    for (let i = 0; i < DISCS; i += 1) {
      const disc = new THREE.CircleGeometry(0.42, 28);
      disc.rotateX(LYING);
      const light = shine(disc, "#fff2a8", 0.6);
      this.discs.push(light);
      this.root.add(light);
    }
    const tube = new THREE.CylinderGeometry(0.62, 0.5, 5, 28, 1, true),
      loop = new THREE.RingGeometry(0.62, 0.78, 40);
    tube.translate(0, 2.5, 0);
    fadeUp(tube, 5);
    loop.rotateX(LYING);
    this.beam = shine(tube, "#ffc94a", 0.34);
    this.beam.material.vertexColors = true;
    this.beam.material.blending = THREE.AdditiveBlending;
    this.ring = shine(loop, "#ffe27a", 0.95);
    this.root.add(this.beam, this.ring);
  }

  /** 한 장의 처음 */
  begin() {
    this.used = 0;
    this.beam.visible = false;
    this.ring.visible = false;
  }

  /** 간식 하나의 빛. isStar: 마지막 간식 */
  put(snack: Snack, at: THREE.Vector3, isStar: boolean, time: number) {
    if (isStar) {
      const beat = (time * 0.9) % 1,
        size = 0.8 + beat * 1.3;
      this.beam.visible = true;
      this.ring.visible = true;
      this.beam.position.set(at.x, 0.04, at.z);
      this.ring.position.set(at.x, 0.05, at.z);
      this.ring.scale.set(size, 1, size);
      this.ring.material.opacity = 1 - beat;
    }
    const isLit = isStar || snack.lane.line !== 0,
      disc = this.discs[this.used];
    if (!isLit || !disc) return;
    this.used += 1;
    disc.position.set(at.x, 0.042, at.z);
    const wide = isStar ? 1.7 : 1;
    disc.scale.set(wide, 1, wide);
  }

  /** 한 장의 끝 */
  end() {
    for (const [i, disc] of this.discs.entries()) disc.visible = i < this.used;
  }
}

/* ─── 내부 ─────────────────────────── */

function shine(shape: THREE.BufferGeometry, color: string, opacity: number): Light {
  const paint = new THREE.MeshBasicMaterial({
      color,
      opacity,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    light: Light = new THREE.Mesh(shape, paint);
  light.renderOrder = 3;
  light.visible = false;
  return light;
}

// 위로 갈수록 스러진다(더하는 빛이라 검정이 투명이다)
function fadeUp(shape: THREE.BufferGeometry, tall: number) {
  const spots = shape.getAttribute("position"),
    shades: number[] = [];
  for (let i = 0; i < spots.count; i += 1) {
    const left = 1 - spots.getY(i) / tall,
      shade = left * left;
    shades.push(shade, shade, shade);
  }
  const colors = new THREE.Float32BufferAttribute(shades, 3);
  shape.setAttribute("color", colors);
}
