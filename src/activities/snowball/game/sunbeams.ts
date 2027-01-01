import * as THREE from "three";

import { ease } from "@/lib/avatar/motion";

// 구름이 갈라지며 비껴드는 해 기둥: 처음 1초에 확 들었다가 옅게 남는다

const BEAMS = [
  { x: -2.6, z: -1.6, wide: 1.1 },
  { x: -0.7, z: -2.6, wide: 1.9 },
  { x: 1.5, z: -1.9, wide: 0.8 },
  { x: 3, z: -3, wide: 1.5 },
] as const;
/** 기둥의 길이(m) · 기운 각(rad) */
const LONG = 13,
  SLANT = -0.6;
/** 가장 밝을 때 · 남아 있을 때 */
const BRIGHT = 0.75,
  FAINT = 0.26;

/** 해 기둥들 */
export class Sunbeams {
  readonly root = new THREE.Group();
  private readonly paint: THREE.MeshBasicMaterial;
  private readonly map = fadeMap();

  constructor() {
    this.paint = new THREE.MeshBasicMaterial({
      map: this.map,
      color: "#ffc27a",
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const half = LONG / 2;
    for (const { x, z, wide } of BEAMS) {
      const shape = new THREE.PlaneGeometry(wide, LONG);
      shape.translate(0, half, 0);
      const beam = new THREE.Mesh(shape, this.paint);
      beam.position.set(x, 0, z);
      beam.rotation.z = -SLANT;
      this.root.add(beam);
    }
  }

  /** 끈다 */
  clear() {
    this.paint.opacity = 0;
    this.root.visible = false;
  }

  /** (x, z) 둘레에 비춘다. since: 해가 난 뒤 지난 시간(초). 아직이면 -1 */
  update(dt: number, x: number, z: number, since: number) {
    const isOut = since >= 0,
      late = since > 1.3 ? FAINT : BRIGHT,
      aim = isOut ? late : 0,
      rate = since > 1.3 ? 1.6 : 3.4;
    this.paint.opacity += (aim - this.paint.opacity) * ease(rate, dt);
    this.root.visible = this.paint.opacity > 0.01;
    this.root.position.set(x, 0, z);
  }

  dispose() {
    for (const each of this.root.children) if (each instanceof THREE.Mesh) each.geometry.dispose();
    this.paint.dispose();
    this.map.dispose();
  }
}

/* ─── 내부 ─────────────────────────── */

// 양옆과 두 끝이 스러지는 띠
function fadeMap(): THREE.CanvasTexture {
  const pad = document.createElement("canvas");
  pad.width = 64;
  pad.height = 128;
  const pen = pad.getContext("2d");
  if (pen) {
    const across = pen.createLinearGradient(0, 0, 64, 0);
    across.addColorStop(0, "rgba(255,255,255,0)");
    across.addColorStop(0.3, "rgba(255,255,255,1)");
    across.addColorStop(0.7, "rgba(255,255,255,1)");
    across.addColorStop(1, "rgba(255,255,255,0)");
    pen.fillStyle = across;
    pen.fillRect(0, 0, 64, 128);
    pen.globalCompositeOperation = "destination-in";
    const along = pen.createLinearGradient(0, 0, 0, 128);
    along.addColorStop(0, "rgba(255,255,255,1)");
    along.addColorStop(0.6, "rgba(255,255,255,0.7)");
    along.addColorStop(1, "rgba(255,255,255,0)");
    pen.fillStyle = along;
    pen.fillRect(0, 0, 64, 128);
  }
  return new THREE.CanvasTexture(pad);
}
