import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import { TAG_PAPER, TAG_TEXT } from "./palette";

// 두꺼운 가격표 조각: 도톰한 판에 굵은 글씨 한 줄

/** 가격표 한 장 */
export type PriceTag = THREE.Mesh<RoundedBoxGeometry, THREE.MeshStandardMaterial>;

/** 판의 가로세로 비(글씨 그림이 같은 비로 그려져야 눌리지 않는다) */
const ratios = new WeakMap<PriceTag, number>();

/** 가격표를 만든다. 크기는 m */
export function createPriceTag(text: string, width: number, height: number): PriceTag {
  const geometry = new RoundedBoxGeometry(width, height, 0.07, 3, 0.03);
  const ratio = width / height,
    map = drawTag(text, ratio);
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.6 });
  material.envMapIntensity = 0.3;
  const tag = new THREE.Mesh(geometry, material);
  tag.castShadow = true;
  ratios.set(tag, ratio);
  return tag;
}

/** 글씨를 바꾼다 */
export function rewriteTag(tag: PriceTag, text: string) {
  tag.material.map?.dispose();
  const ratio = ratios.get(tag) ?? 1;
  tag.material.map = drawTag(text, ratio);
}

/** 치운다 */
export function disposeTag(tag: PriceTag) {
  tag.geometry.dispose();
  tag.material.map?.dispose();
  tag.material.dispose();
}

/* ─── 내부 ─────────────────────────── */

function drawTag(text: string, ratio: number): THREE.CanvasTexture {
  const tall = 128,
    stretched = tall * ratio,
    wide = Math.round(stretched);
  const pad = document.createElement("canvas");
  pad.width = wide;
  pad.height = tall;
  const pen = pad.getContext("2d");
  if (pen) {
    pen.fillStyle = TAG_PAPER;
    pen.fillRect(0, 0, wide, tall);
    const family = getComputedStyle(document.body).fontFamily || "sans-serif";
    pen.fillStyle = TAG_TEXT;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.font = `800 80px ${family}`;
    const room = wide * 0.84,
      written = pen.measureText(text).width,
      shrink = (room / written) * 80,
      fit = Math.min(80, shrink),
      size = Math.floor(fit);
    pen.font = `800 ${size}px ${family}`;
    const x = wide / 2,
      y = tall * 0.54;
    pen.fillText(text, x, y);
  }
  const map = new THREE.CanvasTexture(pad);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
