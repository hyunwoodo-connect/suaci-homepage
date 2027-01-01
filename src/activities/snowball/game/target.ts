import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";
import { INK, LIME, REDUCED_MOTION } from "@/lib/game-kit/theme";

import { LIVELY } from "./math";

// 눈덩이 둘레의 점선 테: 눈사람이 바라는 크기. 눈덩이가 커져 테를 채우면 이어진 테가 되어 뛴다.
// 눈덩이가 더 크면 주황 테가 눈덩이 안쪽에 이어져 보인다. 박아서 눈이 떨어지면 옛 크기의 테가 새 크기로 오므라든다

const DASHES = 14;
/** 눈덩이가 너무 클 때의 테 */
const ORANGE = "#ff7a1a";
/** 그리는 차례: 바닥 바로 다음(눈덩이와 사람이 그 위를 덮는다) · 맨 나중 */
const UNDER = -3,
  OVER = 3;

/** 테를 그릴 때 보는 것 */
export interface Fit {
  /** 눈덩이의 가운데와 반지름 */
  x: number;
  y: number;
  z: number;
  r: number;
  /** 바라는 반지름 */
  wish: number;
  isFit: boolean;
}

/** 바라는 크기의 테 */
export class SizeRing {
  readonly root = new THREE.Group();
  private readonly paints: THREE.MeshBasicMaterial[] = [];
  private readonly dashes: THREE.Group;
  private readonly whole: THREE.Group;
  private readonly lost: THREE.Group;
  private readonly face = new THREE.Color();
  private shown = 0;
  private lostR = 0;

  constructor() {
    this.dashes = this.hoop(true);
    this.whole = this.hoop(false);
    this.lost = this.hoop(false);
    this.root.add(this.dashes, this.whole, this.lost);
  }

  reset(wish: number) {
    this.shown = wish;
    this.lostR = 0;
  }

  /** 반지름 r 이던 눈덩이에서 눈이 떨어졌다 */
  shrink(r: number) {
    this.lostR = r;
  }

  update(dt: number, time: number, fit: Fit, camera: THREE.Camera) {
    const { root, dashes, whole, lost } = this;
    this.shown += (fit.wish - this.shown) * ease(8, dt);
    const isOver = !fit.isFit && fit.r > fit.wish,
      // 눈덩이가 더 크면 테가 속에 묻히므로 맨 앞에 그린다
      order = isOver ? OVER : UNDER;
    root.position.set(fit.x, fit.y, fit.z);
    root.quaternion.copy(camera.quaternion);
    for (const paint of this.paints) paint.transparent = isOver;
    for (const group of [dashes, whole, lost])
      for (const mesh of group.children) mesh.renderOrder = order + (mesh.userData.isFace ? 1 : 0);
    const beat = time * 8,
      pulse = 1.05 + Math.sin(beat) * 0.05 * LIVELY,
      hugging = Math.max(fit.r, this.shown) * pulse,
      size = fit.isFit ? hugging : this.shown;
    const isWhole = fit.isFit || isOver,
      color = isOver ? ORANGE : LIME;
    this.face.set(color);
    dashes.visible = !isWhole;
    whole.visible = isWhole;
    for (const mesh of whole.children)
      if (mesh.userData.isFace && mesh instanceof THREE.Mesh) mesh.material.color.copy(this.face);
    dashes.scale.setScalar(size);
    whole.scale.setScalar(size);
    if (!REDUCED_MOTION) dashes.rotation.z = time * 0.25;
    this.lostR += (fit.r * 0.98 - this.lostR) * ease(4, dt);
    lost.visible = this.lostR > fit.r * 1.015;
    lost.scale.setScalar(this.lostR);
  }

  dispose() {
    this.root.traverse((each) => {
      if (each instanceof THREE.Mesh) each.geometry.dispose();
    });
    for (const paint of this.paints) paint.dispose();
  }

  /* ─── 내부 ─────────────────────────── */

  // 짙은 테 위에 라임 테 — 흰 눈 위에서도 읽히게
  private hoop(isDashed: boolean): THREE.Group {
    const group = new THREE.Group();
    const layers = [
      { color: INK, half: 0.062, trim: 0, isFace: false },
      { color: LIME, half: 0.034, trim: 0.035, isFace: true },
    ];
    for (const { color, half, trim, isFace } of layers) {
      const paint = new THREE.MeshBasicMaterial({
        color,
        depthTest: false,
        depthWrite: false,
        fog: false,
      });
      this.paints.push(paint);
      const inner = 1 - half,
        outer = 1 + half,
        count = isDashed ? DASHES : 1,
        turn = (Math.PI * 2) / count,
        from = isDashed ? trim : 0,
        long = isDashed ? turn * 0.62 - trim * 2 : turn;
      for (let i = 0; i < count; i += 1) {
        const at = i * turn + from,
          steps = isDashed ? 6 : 72,
          arc = new THREE.RingGeometry(inner, outer, steps, 1, at, long),
          mesh = new THREE.Mesh(arc, paint);
        mesh.userData.isFace = isFace;
        group.add(mesh);
      }
    }
    return group;
  }
}
