import * as THREE from "three";

import { drawTexture, Solid as Toy, toyMaterial as shiny } from "@/lib/game-kit/solid";
import type { Place } from "@/lib/game-kit/solid";

/** 색 있는 조각을 모으는 그릇 */
export class Solid extends Toy {
  constructor() {
    super({ corner: 2, radius: 0.06, sides: 20, ball: [14, 10] });
  }

  /** 뿔 */
  cone(radius: number, height: number, color: string, place: Place = {}) {
    const geometry = new THREE.ConeGeometry(radius, height, 12);
    return this.add(geometry, color, place);
  }
}

/** 이 방의 재질 — 창이 밝아 반사를 조금 덜 받는다 */
export function toyMaterial(roughness: number): THREE.MeshStandardMaterial {
  return shiny(roughness, 0.4);
}

/** 글자판(256)에 테까지 다 들어가는 글자 폭 */
const WORD_WIDTH = 226;

/** 글자 한 마디를 그린 가로로 긴(2:1) 텍스처(둥근 굵은 글씨에 짙은 테) */
export function wordTexture(text: string, fill: string, edge: string): THREE.CanvasTexture {
  return drawTexture(256, 128, (pen) => {
    pen.font = "900 84px system-ui, sans-serif";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.lineJoin = "round";
    pen.lineWidth = 14;
    pen.strokeStyle = edge;
    pen.strokeText(text, 128, 68, WORD_WIDTH);
    pen.fillStyle = fill;
    pen.fillText(text, 128, 68, WORD_WIDTH);
  });
}
