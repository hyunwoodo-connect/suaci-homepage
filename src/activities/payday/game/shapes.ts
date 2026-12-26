import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { MAGNET, MAGNET_TIP } from "./palette";

// 떨어지는 것의 모양. 받을 것은 둥글고(동전·말굽자석), 피할 것은 모난 종이다 — 색을 못 봐도 테두리로 갈린다

const QUARTER = Math.PI / 2;

/** 동전의 반지름(m) — 금화는 이것을 키워 그린다 */
export const COIN_RADIUS = 0.17;

/** 동전: 앞뒤가 보는 쪽(z)을 향한 납작한 원기둥. 재질 차례는 [옆, 앞, 뒤] */
export function coinShape(): THREE.BufferGeometry {
  const coin = new THREE.CylinderGeometry(COIN_RADIUS, COIN_RADIUS, 0.05, 28);
  coin.rotateX(QUARTER);
  return coin;
}

/** 지폐·봉투 같은 네모 종이(가운데가 원점) */
export function sheetShape(width: number, height: number): THREE.BufferGeometry {
  return new THREE.PlaneGeometry(width, height);
}

/** 고지서: 아래가 톱니로 찢긴 영수증 */
export function billShape(width: number, height: number): THREE.BufferGeometry {
  const teeth = 6,
    bite = 0.09;
  const outline = new THREE.Shape();
  outline.moveTo(0, 1);
  outline.lineTo(0, bite);
  for (let i = 0; i < teeth; i += 1) {
    const tip = (i + 0.5) / teeth,
      right = (i + 1) / teeth;
    outline.lineTo(tip, 0);
    outline.lineTo(right, bite);
  }
  outline.lineTo(1, 1);
  outline.closePath();
  return fit(outline, width, height);
}

/** 구독료 카드: 모서리가 둥근 네모 */
export function cardShape(width: number, height: number): THREE.BufferGeometry {
  // 모서리의 둥글기: 가로로 x, 세로로 y(종이가 넓적해서 다르다) — far 는 맞은편 모서리가 시작하는 자리
  const x = 0.14,
    y = (x * width) / height,
    farX = 1 - x,
    farY = 1 - y;
  const outline = new THREE.Shape();
  outline.moveTo(x, 0);
  outline.lineTo(farX, 0);
  outline.quadraticCurveTo(1, 0, 1, y);
  outline.lineTo(1, farY);
  outline.quadraticCurveTo(1, 1, farX, 1);
  outline.lineTo(x, 1);
  outline.quadraticCurveTo(0, 1, 0, farY);
  outline.lineTo(0, y);
  outline.quadraticCurveTo(0, 0, x, 0);
  return fit(outline, width, height);
}

/** 말굽자석: 하늘색 몸통에 흰 두 끝(꼭짓점 색으로 칠한다) */
export function magnetShape(): THREE.BufferGeometry {
  const arch = new THREE.TorusGeometry(0.13, 0.055, 10, 18, Math.PI);
  const body = new THREE.Color(MAGNET),
    tip = new THREE.Color(MAGNET_TIP);
  tint(arch, body);
  const parts: THREE.BufferGeometry[] = [arch];
  for (const side of [-1, 1]) {
    const x = side * 0.13;
    const leg = new THREE.CylinderGeometry(0.055, 0.055, 0.09, 10);
    leg.translate(x, -0.045, 0);
    tint(leg, body);
    const end = new THREE.CylinderGeometry(0.057, 0.057, 0.08, 10);
    end.translate(x, -0.13, 0);
    tint(end, tip);
    parts.push(leg, end);
  }
  const whole = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  whole.translate(0, 0.02, 0);
  whole.scale(1.25, 1.25, 1.25);
  return whole;
}

/* ─── 내부 ─────────────────────────── */

// 0..1 로 그린 테두리를 그 크기의 종이로(겉그림 자리도 0..1 그대로 남는다)
function fit(outline: THREE.Shape, width: number, height: number): THREE.BufferGeometry {
  const sheet = new THREE.ShapeGeometry(outline, 6);
  sheet.translate(-0.5, -0.5, 0);
  sheet.scale(width, height, 1);
  return sheet;
}

function tint(part: THREE.BufferGeometry, color: THREE.Color) {
  const count = part.attributes.position.count,
    size = count * 3;
  const colors = new Float32Array(size);
  for (let at = 0; at < size; at += 3) color.toArray(colors, at);
  const attribute = new THREE.BufferAttribute(colors, 3);
  part.setAttribute("color", attribute);
}
