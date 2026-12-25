import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// 널빤지로 짓기: 색이 다른 널빤지 여럿을 한 덩어리로 합쳐 한 번에 그린다. 결은 모두 같은 그림 한 장이고 긴 쪽을 따라 흐른다

/** 널빤지 하나: 크기와 가운데의 자리(m) */
export interface Plank {
  size: readonly [number, number, number];
  at: readonly [number, number, number];
  color: string;
  /** x 축으로 기울인 각(라디안) */
  tilt?: number;
}

/** 널빤지의 재질(결 그림 한 장). 쓰는 쪽이 disposeTimber 로 치운다 */
export function timberMaterial(): THREE.MeshStandardMaterial {
  const map = grain();
  const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.72 });
  material.envMapIntensity = 0.35;
  return material;
}

/** 널빤지들을 한 덩어리로 */
export function joinPlanks(
  planks: readonly Plank[],
  material: THREE.MeshStandardMaterial,
): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const parts = planks.map((plank, i) => shape(plank, i));
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** 재질과 그 그림을 치운다 */
export function disposeTimber(material: THREE.MeshStandardMaterial) {
  material.map?.dispose();
  material.dispose();
}

/* ─── 내부 ─────────────────────────── */

/** 결 그림 한 장이 덮는 길이(m) */
const GRAIN_SPAN = 1.6;

function shape(plank: Plank, order: number): THREE.BufferGeometry {
  const [w, h, d] = plank.size;
  const thin = Math.min(w, h, d),
    third = thin * 0.3,
    radius = Math.min(0.025, third);
  const geometry = new RoundedBoxGeometry(w, h, d, 2, radius);
  const { position, uv } = geometry.attributes;
  const isWide = w >= h && w >= d,
    isTall = !isWide && h >= d;
  // 널마다 결의 다른 자리를 읽는다
  const shift = (order * 0.37) % 1;
  const color = new THREE.Color(plank.color),
    shade = 0.94 + ((order * 0.61) % 1) * 0.1;
  color.multiplyScalar(shade);
  const channels = position.count * 3,
    colors = new Float32Array(channels);
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    const along = isWide ? x : isTall ? y : z,
      across = isWide ? y + z : isTall ? x + z : x + y;
    const u = along / GRAIN_SPAN + shift,
      v = across / GRAIN_SPAN + shift * 3;
    uv.setXY(i, u, v);
    const slot = i * 3;
    color.toArray(colors, slot);
  }
  const attribute = new THREE.BufferAttribute(colors, 3);
  geometry.setAttribute("color", attribute);
  if (plank.tilt) geometry.rotateX(plank.tilt);
  geometry.translate(...plank.at);
  return geometry;
}

// 나뭇결: 흰 바탕에 옅은 줄과 옹이 — 색은 널빤지마다의 색이 곱해진다
function grain(): THREE.CanvasTexture {
  const size = 256;
  const pad = document.createElement("canvas");
  pad.width = size;
  pad.height = size;
  const pen = pad.getContext("2d");
  if (pen) {
    pen.fillStyle = "#ffffff";
    pen.fillRect(0, 0, size, size);
    for (let i = 0; i < 46; i += 1) {
      const y = (i * 61.8) % size,
        alpha = 0.05 + ((i * 0.37) % 1) * 0.13,
        wave = 2 + (i % 5);
      pen.strokeStyle = `rgba(120,58,16,${alpha})`;
      pen.lineWidth = 1 + (i % 3);
      pen.beginPath();
      for (let x = 0; x <= size; x += 8) {
        const phase = (x / size) * Math.PI * 2 + i,
          bend = y + Math.sin(phase) * wave;
        pen.lineTo(x, bend);
      }
      pen.stroke();
    }
    const round = Math.PI * 2;
    for (const [x, y] of [
      [70, 60],
      [190, 180],
    ]) {
      for (let r = 9; r > 1; r -= 3) {
        pen.strokeStyle = "rgba(110,50,14,.22)";
        pen.beginPath();
        const wide = r * 1.8;
        pen.ellipse(x, y, wide, r, 0, 0, round);
        pen.stroke();
      }
    }
  }
  const map = new THREE.CanvasTexture(pad);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}
