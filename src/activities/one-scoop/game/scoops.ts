import * as THREE from "three";

import { pick } from "@/lib/game-kit/random";

import { Clay, setFloats } from "./clay";
import type { Flavor } from "./flavors";
import { CHERRY, FLAVORS } from "./flavors";
import { noise3, randomFrom } from "./noise";
import { SCOOP_RADIUS } from "./tower";

// 스쿱의 모양: 둥근 머리에 옆으로 찢긴 결, 아래에는 스쿠퍼에 밀려 나온 치마 주름. 토핑과 시럽까지 한 모양으로 뭉쳐
// 스쿱 하나를 한 번에 그린다. 멀리서 볼 때 쓸 가벼운 모양을 같이 만든다

/** 맛 하나의 모양: 가까이서 볼 것과 멀리서 볼 것 */
export interface ScoopShape {
  near: THREE.BufferGeometry;
  far: THREE.BufferGeometry;
}

/** 옆 모습(반지름 1 기준): 가로·높이·치마인 정도. 머리는 공이라 따로 셈한다 */
const SKIRT: readonly (readonly [number, number, number])[] = [
  [0.985, -0.16, 0.1],
  [1.06, -0.22, 0.7],
  [1.17, -0.29, 1],
  [1.2, -0.38, 1],
  [1.1, -0.46, 0.8],
  [0.85, -0.45, 0.3],
  [0, -0.36, 0],
];
/** 머리가 치마를 만나는 각(라디안) */
const DOME_END = 1.72;
/** 얼마나 곱게 빚나: 둘레·머리·치마(한 마디)의 칸 수. isRough: 멀리서 볼 것 */
interface Mold {
  columns: number;
  domeRows: number;
  skirtRows: number;
  isRough: boolean;
}
const NEAR: Mold = { columns: 48, domeRows: 12, skirtRows: 2, isRough: false },
  FAR: Mold = { columns: 26, domeRows: 9, skirtRows: 1, isRough: true };
/** 한 바퀴·눕힌 각(라디안) */
const TURN = Math.PI * 2,
  LYING = Math.PI / 2;
/** 결이 한 바퀴에 몇 번 도나 */
const GRAIN_TURNS = 3;

/** 맛마다 모양을 짓는다 */
export function createScoopShapes(): ScoopShape[] {
  return FLAVORS.map((flavor, i) => {
    const seed = i + 1;
    return { near: buildScoop(flavor, seed, NEAR), far: buildScoop(flavor, seed, FAR) };
  });
}

/** 토핑 없는 스쿱 하나(달·진열장의 아이스크림) */
export function plainScoop(base: string, deep: string, seed: number, columns = 48) {
  const flavor: Flavor = { base, deep, topping: "none", bits: [], syrup: null };
  const third = columns / 3,
    domeRows = Math.round(third);
  return buildScoop(flavor, seed, { columns, domeRows, skirtRows: 2, isRough: false });
}

/** 마지막에 얹는 체리 */
export function cherryShape(): THREE.BufferGeometry {
  const clay = new Clay();
  const stem = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, 0.1, 0),
    new THREE.Vector3(0.02, 0.3, 0),
    new THREE.Vector3(0.15, 0.42, 0),
  );
  clay.ball([0.135, 24, 16], {
    color: CHERRY,
    scale: [1, 0.94, 1],
    gloss: 1,
  });
  const stalk = new THREE.TubeGeometry(stem, 10, 0.012, 6);
  clay.add(stalk, { color: "#5f7a34" });
  return clay.build();
}

/* ─── 내부 ─────────────────────────── */

function buildScoop(flavor: Flavor, seed: number, mold: Mold): THREE.BufferGeometry {
  const clay = new Clay();
  const body = creamBody(flavor, seed, mold);
  clay.push(body);
  if (flavor.syrup) {
    const cap = syrupCap(flavor.syrup, seed, mold.columns);
    clay.push(cap);
  }
  addToppings(clay, flavor, seed, mold.isRough);
  return clay.build();
}

// 머리의 울퉁불퉁함(반지름 1 기준): 옆으로 길게 찢긴 자리는 들어가고 그 사이는 부푼다
function domeBump(angle: number, y: number, seed: number): { bump: number; torn: number } {
  const x = Math.cos(angle) * 1.5 + seed * 7,
    z = Math.sin(angle) * 1.5;
  const layer = y * 5.2,
    fineX = x * 2.4,
    fineY = y * 13,
    fineZ = z * 2.4;
  const wide = noise3(x, layer, z),
    fine = noise3(fineX, fineY, fineZ);
  const cut = (wide * 0.7 + fine * 0.3 - 0.54) / 0.16,
    torn = THREE.MathUtils.clamp(cut, 0, 1);
  return { bump: (fine - 0.5) * 0.035 - torn * 0.05, torn };
}

function creamBody(
  flavor: Flavor,
  seed: number,
  { columns, domeRows, skirtRows }: Mold,
): THREE.BufferGeometry {
  const rows = profile(domeRows, skirtRows);
  const stride = columns + 1,
    total = rows.length * stride;
  const room = total * 3,
    flatRoom = total * 2;
  const positions = new Float32Array(room),
    colors = new Float32Array(room),
    uvs = new Float32Array(flatRoom),
    wet = new Float32Array(total);
  const base = new THREE.Color(flavor.base),
    deep = new THREE.Color(flavor.deep),
    color = new THREE.Color();
  rows.forEach(([out, up, frill], r) => {
    for (let c = 0; c <= columns; c += 1) {
      const angle = ((c % columns) / columns) * Math.PI * 2,
        ax = Math.cos(angle),
        az = Math.sin(angle);
      const { bump, torn } = domeBump(angle, up, seed);
      const lobeX = ax * 3.2 + seed * 3,
        lobeY = up * 2,
        lobeZ = az * 3.2,
        curlX = ax * 8 + seed * 5,
        curlY = up * 9,
        curlZ = az * 8;
      const lobe = noise3(lobeX, lobeY, lobeZ),
        curl = noise3(curlX, curlY, curlZ);
      const ruffle = ((lobe - 0.45) * 0.3 + (curl - 0.5) * 0.2) * frill,
        droop = (lobe - 0.5) * -0.3 * frill;
      const isPole = r === 0 || r === rows.length - 1;
      const reach = isPole ? 0 : out * (1 + bump * (1 - frill)) + ruffle;
      const y = up + bump * up * (1 - frill) + droop;
      const i = r * stride + c;
      positions[i * 3] = ax * reach * SCOOP_RADIUS;
      positions[i * 3 + 1] = y * SCOOP_RADIUS;
      positions[i * 3 + 2] = az * reach * SCOOP_RADIUS;
      uvs[i * 2] = (c / columns) * GRAIN_TURNS;
      uvs[i * 2 + 1] = up * 0.55;
      const fold = 0.55 - curl;
      const crease = Math.max(0, fold) * 1.1 * frill;
      const under = up < -0.4 ? 0.35 : 0;
      const shade = torn * 0.42 * (1 - frill) + crease + under,
        depth = Math.min(1, shade);
      color.copy(base).lerp(deep, depth);
      const at = i * 3;
      color.toArray(colors, at);
    }
  });
  const index: number[] = [];
  for (let r = 0; r < rows.length - 1; r += 1)
    for (let c = 0; c < columns; c += 1) {
      const a = r * stride + c,
        next = a + 1,
        b = a + stride,
        nextB = b + 1;
      index.push(a, next, b, next, nextB, b);
    }
  const shape = new THREE.BufferGeometry();
  setFloats(shape, "position", positions, 3);
  setFloats(shape, "uv", uvs, 2);
  setFloats(shape, "color", colors, 3);
  setFloats(shape, "aGloss", wet, 1);
  shape.setIndex(index);
  shape.computeVertexNormals();
  closeSeam(shape, rows.length, stride);
  return ordered(shape);
}

// 머리(공)와 치마를 위에서 아래로 잇는 옆 모습
function profile(domeRows: number, skirtRows: number): [number, number, number][] {
  const rows: [number, number, number][] = [];
  for (let i = 0; i <= domeRows; i += 1) {
    const angle = (i / domeRows) * DOME_END;
    const row: [number, number, number] = [Math.sin(angle), Math.cos(angle), 0];
    rows.push(row);
  }
  for (let k = 0; k < SKIRT.length - 1; k += 1) {
    const from = SKIRT[k],
      to = SKIRT[k + 1];
    for (let s = 1; s <= skirtRows; s += 1) {
      const t = s / skirtRows;
      rows.push([
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t,
        from[2] + (to[2] - from[2]) * t,
      ]);
    }
  }
  return rows;
}

// 처음과 끝 줄은 같은 자리의 두 점 — 법선을 맞춰야 세로 금이 안 보인다
function closeSeam(shape: THREE.BufferGeometry, rows: number, stride: number) {
  const { normal } = shape.attributes;
  const a = new THREE.Vector3(),
    b = new THREE.Vector3();
  for (let r = 0; r < rows; r += 1) {
    const first = r * stride,
      last = first + stride - 1;
    a.fromBufferAttribute(normal, first);
    b.fromBufferAttribute(normal, last);
    a.add(b).normalize();
    normal.setXYZ(first, a.x, a.y, a.z);
    normal.setXYZ(last, a.x, a.y, a.z);
  }
}

// 뭉치려면 모든 조각의 속성 이름이 같아야 한다
function ordered(shape: THREE.BufferGeometry): THREE.BufferGeometry {
  const flat = shape.toNonIndexed();
  shape.dispose();
  return flat;
}

// 시럽: 머리 위를 덮고 몇 갈래로 흘러내린다
function syrupCap(syrup: string, seed: number, columns: number): THREE.BufferGeometry {
  const rows = 9;
  const shape = new THREE.SphereGeometry(1, columns, rows, 0, TURN, 0, 1);
  const { position } = shape.attributes;
  const point = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 1) {
    point.fromBufferAttribute(position, i);
    const angle = Math.atan2(point.z, point.x),
      height = Math.min(1, point.y),
      down = Math.acos(height);
    const dripX = Math.cos(angle) * 2.6 + seed * 9,
      dripZ = Math.sin(angle) * 2.6,
      drip = noise3(dripX, 0, dripZ);
    const long = 0.62 + Math.pow(drip, 1.6) * 1.35,
      polar = down * long;
    // 흘러내린 끝은 도톰하게 맺힌다
    const swell = Math.min(1, down) * Math.PI * 0.92,
      bead = Math.sin(swell) * 0.022,
      far = down > 0.99 ? 0.97 : 1.018 + bead;
    aim(point, polar, angle).multiplyScalar(far);
    position.setXYZ(i, point.x, point.y, point.z);
  }
  shape.computeVertexNormals();
  shape.scale(SCOOP_RADIUS, SCOOP_RADIUS, SCOOP_RADIUS);
  const clay = new Clay();
  clay.add(shape, { color: syrup, gloss: 1 });
  return clay.build();
}

function addToppings(clay: Clay, flavor: Flavor, seed: number, isRough: boolean) {
  const { topping, bits } = flavor;
  if (topping === "none") return;
  const mixed = seed * 97;
  const random = randomFrom(mixed);
  const wet = topping === "berries" ? 0.75 : 0.35;
  const count = { sprinkles: 34, chips: 20, berries: 16, cookie: 16 }[topping];
  const spot = new THREE.Object3D(),
    spin = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0),
    away = new THREE.Vector3();
  for (let i = 0; i < count; i += 1) {
    // 해바라기 씨처럼 고르게 흩되 조금씩 어긋난다
    const share = (i + 0.5) / count,
      angle = i * 2.39996 + random() * 0.5,
      polar = 0.35 + Math.sqrt(share) * 1.2;
    aim(away, polar, angle);
    const { bump } = domeBump(angle, away.y, seed);
    const sunk = topping === "sprinkles" ? 1.004 : 0.985;
    const reach = SCOOP_RADIUS * (sunk + bump);
    spot.position.copy(away).multiplyScalar(reach);
    spot.quaternion.setFromUnitVectors(up, away);
    const twist = random() * TURN;
    spin.setFromAxisAngle(up, twist);
    spot.quaternion.multiply(spin);
    spot.updateMatrix();
    const color = pick(bits, random);
    const bit = bitShape(topping, random, isRough);
    clay.place(bit, spot.matrix, color, wet);
  }
}

// 공 위의 한 곳을 가리킨다(반지름 1). polar: 꼭대기에서 내려온 각, angle: 둘레의 각
function aim(point: THREE.Vector3, polar: number, angle: number): THREE.Vector3 {
  const out = Math.sin(polar);
  point.x = Math.cos(angle) * out;
  point.y = Math.cos(polar);
  point.z = Math.sin(angle) * out;
  return point;
}

function bitShape(topping: string, random: () => number, isRough: boolean): THREE.BufferGeometry {
  if (topping === "sprinkles") {
    const rod = isRough
      ? new THREE.BoxGeometry(0.02, 0.058, 0.02)
      : new THREE.CapsuleGeometry(0.0105, 0.042, 1, 6);
    rod.rotateZ(LYING);
    return rod;
  }
  const size = 0.022 + random() * (topping === "cookie" ? 0.034 : 0.018);
  const detail = topping === "berries" && !isRough ? 1 : 0;
  const chunk = new THREE.IcosahedronGeometry(size, detail);
  chunk.scale(1.3, 0.7, 1);
  return chunk;
}
