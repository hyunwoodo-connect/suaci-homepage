import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { BLUE, COFFEE, PAPER, RED, TYPE, WOOD } from "./palette";

// 코드로 짓는 모양들: 종이 뭉치, 책상 위의 문구, 파라솔. 색은 꼭짓점에 칠해 한 덩이로 합친다(그리는 횟수를 아낀다)

const QUARTER = Math.PI / 2;

/** 종이 뭉치: 폭과 높이가 1 인 상자(윗면이 y=0). 몇 단으로 나뉘어 조금씩 어긋나 있다 */
export function buildStack(seed: number): THREE.BufferGeometry {
  const steps = [0.26, 0.2, 0.24, 0.16, 0.14];
  const parts: THREE.BufferGeometry[] = [];
  let top = 0;
  steps.forEach((height, i) => {
    const phase = seed * 7.3 + i * 2.1,
      otherPhase = seed * 3.1 + i * 4.7;
    const wave = Math.sin(phase),
      other = Math.cos(otherPhase);
    const slab = new THREE.BoxGeometry(1, height, 1);
    // 맨 위 단은 판정에 쓰는 자리와 꼭 같아야 해서 어긋나지 않는다
    if (i > 0) {
      const turn = wave * 0.022,
        shiftX = other * 0.014,
        shiftZ = wave * 0.014;
      slab.rotateY(turn);
      slab.translate(shiftX, 0, shiftZ);
    }
    const middle = top - height / 2;
    slab.translate(0, middle, 0);
    const edgeSeed = seed + i;
    slideEdges(slab, height, edgeSeed);
    parts.push(slab);
    top -= height;
  });
  return merge(parts);
}

/** 빨강·파랑 색연필(길이 4, x 축으로 누웠다) */
export function buildPencil(): THREE.BufferGeometry {
  const radius = 0.2;
  const rod = (color: string, length: number, at: number) => {
    const part = new THREE.CylinderGeometry(radius, radius, length, 6);
    lay(part, at);
    return painted(part, color);
  };
  const tip = (color: string, side: 1 | -1) => {
    const wood = new THREE.CylinderGeometry(0.07, radius, 0.42, 6),
      lead = new THREE.CylinderGeometry(0.012, 0.07, 0.17, 6);
    if (side < 0) {
      wood.rotateX(Math.PI);
      lead.rotateX(Math.PI);
    }
    const woodAt = side * -1.71,
      leadAt = side * -2;
    lay(wood, woodAt);
    lay(lead, leadAt);
    return [painted(wood, WOOD), painted(lead, color)];
  };
  const parts = [rod(RED, 1.5, -0.75), rod(BLUE, 1.5, 0.75), ...tip(RED, 1), ...tip(BLUE, -1)];
  const geometry = merge(parts);
  geometry.translate(0, radius, 0);
  return geometry;
}

/** 클립(바닥에 누웠다) */
export function buildClip(color: string): THREE.BufferGeometry {
  const points: THREE.Vector3[] = [];
  const add = (x: number, z: number) => points.push(new THREE.Vector3(x, 0.05, z));
  const bend = (x: number, radius: number, side: 1 | -1) => {
    for (let i = 1; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI;
      const along = x + side * Math.sin(angle) * radius,
        across = side * -Math.cos(angle) * radius;
      add(along, across);
    }
  };
  add(-0.35, -0.24);
  add(0.55, -0.24);
  bend(0.55, 0.24, 1);
  add(0.55, 0.24);
  add(-0.6, 0.24);
  bend(-0.6, 0.2, -1);
  add(-0.6, -0.12);
  add(0.4, -0.12);
  bend(0.4, 0.12, 1);
  add(-0.25, 0.12);
  const path = new THREE.CatmullRomCurve3(points, false, "catmullrom", 0.12);
  const wire = new THREE.TubeGeometry(path, 90, 0.045, 6);
  return painted(wire, color);
}

/** 압정(비스듬히 누웠다) */
export function buildPin(color: string): THREE.BufferGeometry {
  const profile = [
    [0, 0.1],
    [0.25, 0.1],
    [0.24, 0.16],
    [0.1, 0.26],
    [0.12, 0.48],
    [0.22, 0.56],
    [0.2, 0.62],
    [0, 0.62],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.LatheGeometry(profile, 20);
  painted(body, color);
  const needle = new THREE.CylinderGeometry(0.018, 0.004, 0.42, 6);
  needle.translate(0, -0.11, 0);
  painted(needle, "#8d99a6");
  const pin = merge([body, needle]);
  pin.rotateZ(1.93);
  pin.translate(0, 0.25, 0);
  return pin;
}

/** 커피 잔: 월요일 곁에 놓인다 */
export function buildMug(): THREE.BufferGeometry {
  const profile = [
    [0, 0],
    [0.36, 0],
    [0.42, 0.06],
    [0.42, 0.8],
    [0.36, 0.8],
    [0.36, 0.62],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const cup = new THREE.LatheGeometry(profile, 28);
  painted(cup, TYPE);
  const coffee = new THREE.CircleGeometry(0.37, 28);
  coffee.rotateX(-QUARTER);
  painted(coffee, COFFEE);
  coffee.translate(0, 0.68, 0);
  const handle = new THREE.TorusGeometry(0.2, 0.06, 8, 18, Math.PI);
  handle.rotateZ(-QUARTER);
  painted(handle, TYPE);
  handle.translate(0.41, 0.42, 0);
  return merge([cup, coffee, handle]);
}

/** 파라솔: 두 색이 번갈아 도는 여덟 쪽 */
export function buildParasol(color: string): THREE.BufferGeometry {
  const wedges = 8,
    radius = 1.12;
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < wedges; i += 1) {
    const slice = (Math.PI * 2) / wedges;
    const profile = [
      [0.001, 0.52],
      [0.4, 0.42],
      [0.8, 0.2],
      [radius, -0.06],
      [radius, -0.2],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const start = i * slice;
    const wedge = new THREE.LatheGeometry(profile, 3, start, slice);
    const shade = i % 2 === 0 ? color : PAPER;
    painted(wedge, shade);
    parts.push(wedge);
  }
  const knob = new THREE.SphereGeometry(0.07, 12, 8);
  knob.translate(0, 0.56, 0);
  painted(knob, color);
  const canopy = merge([...parts, knob]);
  canopy.translate(0, 2.05, 0);
  const pole = new THREE.CylinderGeometry(0.045, 0.045, 2.1, 10);
  pole.translate(0, 1.05, 0);
  painted(pole, "#dfe6ec");
  return merge([canopy, pole]);
}

/* ─── 내부 ─────────────────────────── */

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}

// 꼭짓점을 한 색으로 칠한다
function painted(geometry: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const { r, g, b } = new THREE.Color(color);
  const { count } = geometry.attributes.position;
  const values = count * 3,
    colors = new Float32Array(values);
  for (let i = 0; i < values; i += 3) colors.set([r, g, b], i);
  const attribute = new THREE.BufferAttribute(colors, 3);
  geometry.setAttribute("color", attribute);
  return geometry;
}

// 서 있는 원기둥을 x 축으로 눕혀 at 에 둔다
function lay(part: THREE.BufferGeometry, at: number) {
  part.rotateZ(QUARTER);
  part.translate(at, 0, 0);
}

// 옆면의 결이 단마다 이어지지 않고, 단의 높이만큼만 보이게
function slideEdges(slab: THREE.BufferGeometry, height: number, seed: number) {
  const uv = slab.attributes.uv;
  const start = (seed * 0.37) % 1;
  for (let i = 0; i < uv.count; i += 1) {
    const v = start + uv.getY(i) * height;
    uv.setY(i, v);
  }
}
