import * as THREE from "three";

import type { Rig } from "@/lib/avatar/rig-body";

// 신발 위에 덧신은 양말(마지막 한 짝, 그리고 다 찾고 누웠을 때의 두 짝). 신발은 몸 색칠의 일부라 숨길 수 없다 — 그래서 신발을 통째로 감싼다.
// 차림마다 신발의 크기가 다르므로(운동화·부츠·슬리퍼) 그 몸의 발을 직접 잰다: 발뼈에 붙은 점들을 앞뒤로 조각내 조각마다의 폭과 높이를 재고,
// 그보다 조금 크게 양말을 뜬다. 앞코는 둥글고 납작하고, 발등은 낮고, 발목으로 올라가 골지 목이 된다(L 자). 앞코와 뒤꿈치에는 색 띠가 있다

/** 발을 앞뒤로 나눈 조각 하나: 발 틀(발뼈가 원점, 앞이 +z, 위가 +y)에서 잰 폭과 높이(m) */
interface Slice {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** 잰 신발: 뒤(back)에서 앞(front)까지의 조각들과, 발목 둘레의 가운데·반지름·높이 */
export interface ShoeShape {
  back: number;
  front: number;
  slices: Slice[];
  ankleX: number;
  ankleZ: number;
  ankleWide: number;
  ankleTop: number;
}

/** 발뼈에 이만큼 넘게 붙은 점을 발(신발)로, 정강이뼈에 이만큼 넘게 붙은 점을 다리로 본다 */
const FOOT_WEIGHT = 0.25,
  SHIN_WEIGHT = 0.5;
/** 앞뒤로 나누는 조각의 수 */
const SLICES = 12;
/** 신발보다 이만큼 크게 뜬다(m): 옆과 위 · 앞뒤 끝 · 바닥 */
const MARGIN = 0.02,
  END_MARGIN = 0.04,
  SOLE_MARGIN = 0.006;
/** 양말을 뜨는 코: 앞뒤 · 둘레 */
const RINGS = 22,
  AROUND = 20;
/** 앞코와 뒤꿈치의 색 띠가 덮는 길이(발 길이에 대한 비), 색 띠가 몸보다 뜬 정도(m) */
const TOE_BAND = 0.26,
  HEEL_BAND = 0.34,
  BAND_LIFT = 0.005;
/** 골지 목: 신발 목 위로 올라온 높이와 아래로 덮는 깊이(m), 골의 수와 골의 깊이(반지름에 대한 비) */
const CUFF_HIGH = 0.075,
  CUFF_DEEP = 0.07,
  CUFF_RIBS = 12,
  RIB_DEEP = 0.018;
/** 골지 목의 옆모습: 신발 목에서 잰 높이(m)와 반지름의 비, 골이 지는 정도 — 아래는 골 없이 발 쪽 통에 묻히고(통과 만나는 금이 매끈하다), 위 끝은 다리 쪽으로 둥글게 말려 닫힌다 */
const CUFF_ROWS: readonly (readonly [number, number, number])[] = [
  [-CUFF_DEEP, 1, 0],
  [CUFF_HIGH * 0.3, 1, 0],
  [CUFF_HIGH * 0.5, 0.97, 1],
  [CUFF_HIGH * 0.86, 0.94, 1],
  [CUFF_HIGH, 0.9, 0.6],
  [CUFF_HIGH + 0.007, 0.8, 0],
  [CUFF_HIGH + 0.003, 0.66, 0],
  [CUFF_HIGH - 0.014, 0.5, 0],
];
/** 앞코 띠가 시작하는 자리(0..1) */
const TOE_FROM = 1 - TOE_BAND;
const FULL_TURN = Math.PI * 2,
  LAST = SLICES - 1;

/** 그 몸의 발(bone)에 신긴 신발을 잰다. origin·turn: 발 틀의 원점과 돌아간 정도(세계). 못 재면 null */
export function measureShoe(
  rig: Rig,
  bone: THREE.Bone,
  origin: THREE.Vector3,
  turn: THREE.Quaternion,
): ShoeShape | null {
  const family = new Set<THREE.Object3D>();
  bone.traverse((each) => family.add(each));
  const points = bonePoints(rig, family, FOOT_WEIGHT, origin, turn);
  if (points.length < 12) return null;
  let back = Infinity,
    front = -Infinity,
    high = -Infinity;
  for (const point of points) {
    back = Math.min(back, point.z);
    front = Math.max(front, point.z);
    high = Math.max(high, point.y);
  }
  const span = front - back,
    slices = sliceUp(points, back, span);
  // 발목: 가장 높은 데 모인 점들의 가운데와 반지름
  const collar = points.filter((point) => point.y > high - 0.03);
  let ankleX = 0,
    ankleZ = 0;
  for (const point of collar) {
    ankleX += point.x / collar.length;
    ankleZ += point.z / collar.length;
  }
  // 반지름은 가장 먼 점이 아니라 대부분이 드는 데까지 — 튀어나온 점 몇이 목을 깔때기로 만들지 않게(신발 목은 발 쪽 통이 덮는다)
  const gaps = collar.map((point) => Math.hypot(point.x - ankleX, point.z - ankleZ));
  gaps.sort((a, b) => a - b);
  const share = gaps.length * 0.7,
    most = Math.floor(share),
    ankleWide = gaps[most] ?? 0.06,
    shape = { back, front, slices, ankleX, ankleZ, ankleWide, ankleTop: high };
  // 골지 목은 신발 목이 아니라 그 위의 다리에 두른다 — 다리가 목 구멍 한가운데로 들어간다
  const shin = new Set<THREE.Object3D>();
  if (bone.parent) shin.add(bone.parent);
  const calf = bonePoints(rig, shin, SHIN_WEIGHT, origin, turn),
    ring = calf.filter((point) => point.y > high - 0.01 && point.y < high + CUFF_HIGH);
  if (ring.length < 6) return shape;
  const box = new THREE.Box3().setFromPoints(ring),
    middleX = (box.min.x + box.max.x) / 2,
    middleZ = (box.min.z + box.max.z) / 2,
    reaches = ring.map((point) => Math.hypot(point.x - middleX, point.z - middleZ)),
    widest = Math.max(...reaches);
  return { ...shape, ankleX: middleX, ankleZ: middleZ, ankleWide: widest };
}

/** 덧신은 양말 한 짝 */
export class Bootie {
  readonly root = new THREE.Group();
  /** 앞코의 끝(발 틀) — 벗길 때 여기를 잡아당긴다 */
  readonly toe = new THREE.Vector3(0, -0.02, 0.2);
  private readonly cloth = new THREE.MeshStandardMaterial({ roughness: 0.82 });
  private readonly band = new THREE.MeshStandardMaterial({ roughness: 0.82 });
  private readonly parts: THREE.Mesh[] = [];
  private isFitted = false;

  constructor() {
    this.cloth.envMapIntensity = 0.35;
    this.band.envMapIntensity = 0.35;
    // 뒤꿈치 덧댐은 위가 열린 조각이라 안쪽도 그린다
    this.cloth.side = THREE.DoubleSide;
    this.band.side = THREE.DoubleSide;
  }

  /** 아직 발에 맞춰 뜨지 않았나 */
  get isLoose(): boolean {
    return !this.isFitted;
  }

  /** 잰 신발에 맞춰 뜬다(한 번) */
  fit(shape: ShoeShape) {
    this.isFitted = true;
    const { cloth, band } = this;
    const body = buildFoot(shape, 0, 1, 0, false),
      toe = buildFoot(shape, TOE_FROM, 1, BAND_LIFT, false),
      heel = buildFoot(shape, 0, HEEL_BAND, BAND_LIFT, true),
      cuff = buildCuff(shape);
    const made: [THREE.BufferGeometry, THREE.Material][] = [
      [body, cloth],
      [toe, band],
      [heel, band],
      [cuff, band],
    ];
    for (const [geometry, material] of made) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = true;
      this.parts.push(mesh);
      this.root.add(mesh);
    }
    const last = shape.slices.at(-1);
    if (!last) return;
    const middle = (last.left + last.right) / 2,
      height = last.bottom + (last.top - last.bottom) * 0.45,
      tip = shape.front + END_MARGIN * 0.5;
    this.toe.set(middle, height, tip);
  }

  /** 그 무늬로 갈아입는다. trim: 앞코·뒤꿈치·목 끝의 색 */
  wear(pattern: THREE.MeshStandardMaterial, trim: THREE.ColorRepresentation) {
    this.cloth.map = pattern.map;
    this.cloth.needsUpdate = true;
    this.band.color.set(trim);
  }

  dispose() {
    this.root.removeFromParent();
    for (const part of this.parts) part.geometry.dispose();
    this.cloth.dispose();
    this.band.dispose();
  }
}

/* ─── 내부 ─────────────────────────── */

// 그 뼈들(family)에 least 넘게 붙은 몸의 점들을 발 틀로 옮겨 모은다
function bonePoints(
  rig: Rig,
  family: Set<THREE.Object3D>,
  least: number,
  origin: THREE.Vector3,
  turn: THREE.Quaternion,
): THREE.Vector3[] {
  const back = turn.clone().invert(),
    points: THREE.Vector3[] = [],
    at = new THREE.Vector3();
  for (const mesh of rig.skins) {
    const { skinIndex, skinWeight, position } = mesh.geometry.attributes,
      isFoot = mesh.skeleton.bones.map((each) => family.has(each));
    if (!skinIndex || !skinWeight) continue;
    const bones = skinIndex.array,
      weights = skinWeight.array;
    for (let i = 0; i < position.count; i += 1) {
      let weight = 0;
      for (let slot = 0; slot < 4; slot += 1) {
        const index = bones[i * 4 + slot];
        if (isFoot[index]) weight += weights[i * 4 + slot];
      }
      if (weight < least) continue;
      mesh.getVertexPosition(i, at).applyMatrix4(mesh.matrixWorld);
      at.sub(origin).applyQuaternion(back);
      const point = at.clone();
      points.push(point);
    }
  }
  return points;
}

// 점들을 앞뒤로 조각내 조각마다의 폭·높이를 잰다. 빈 조각과 들쭉날쭉한 것은 이웃의 가장 큰 값으로 메운다(신발이 삐져나오지 않게 넉넉한 쪽으로)
function sliceUp(points: THREE.Vector3[], back: number, span: number): Slice[] {
  const raw: Slice[] = [];
  for (let k = 0; k < SLICES; k += 1)
    raw.push({ left: Infinity, right: -Infinity, top: -Infinity, bottom: Infinity });
  for (const point of points) {
    const along = ((point.z - back) / span) * SLICES,
      cell = Math.floor(along),
      k = Math.min(LAST, cell),
      slice = raw[k];
    slice.left = Math.min(slice.left, point.x);
    slice.right = Math.max(slice.right, point.x);
    slice.top = Math.max(slice.top, point.y);
    slice.bottom = Math.min(slice.bottom, point.y);
  }
  return raw.map((_, k) => {
    const before = k - 1,
      after = k + 2,
      from = Math.max(0, before),
      to = Math.min(SLICES, after),
      near = raw.slice(from, to).filter((each) => each.left < each.right);
    return {
      left: Math.min(...near.map((each) => each.left)),
      right: Math.max(...near.map((each) => each.right)),
      top: Math.max(...near.map((each) => each.top)),
      bottom: Math.min(...near.map((each) => each.bottom)),
    };
  });
}

// 조각들 사이를 이어 그 자리(0..1, 뒤에서 앞으로)의 폭과 높이를 낸다
function sliceAt(slices: Slice[], along: number): Slice {
  const spot = along * SLICES - 0.5,
    held = THREE.MathUtils.clamp(spot, 0, LAST),
    k = Math.floor(held),
    after = k + 1,
    next = Math.min(LAST, after),
    mix = held - k,
    a = slices[k],
    b = slices[next];
  return {
    left: a.left + (b.left - a.left) * mix,
    right: a.right + (b.right - a.right) * mix,
    top: a.top + (b.top - a.top) * mix,
    bottom: a.bottom + (b.bottom - a.bottom) * mix,
  };
}

const ROUND_POWER = 2.4,
  ROUND_ROOT = 1 / ROUND_POWER,
  CORNER_ROOT = -1 / 3;

// 끝으로 갈수록 둥글게 오므라드는 정도(0..1): 끝에서 잰 거리의 비(0 = 끝)
function rounded(near: number): number {
  if (near >= 1) return 1;
  const rest = 1 - near,
    cut = 1 - Math.pow(rest, ROUND_POWER);
  return Math.pow(cut, ROUND_ROOT);
}

// 발을 감싸는 통: 뒤꿈치에서 앞코까지 조각마다 모서리가 둥근 네모로 두르고 두 끝을 둥글게 막는다.
// from..to: 뜨는 구간(0..1), lift: 몸보다 뜬 정도.
// isHeelPatch: 둥근 뒤꿈치 덧댐 — 맨 뒤에서는 한 바퀴를 다 두르고 앞으로 갈수록 밑창 쪽으로 좁아져, 옆에서도 뒤에서도 둥글게 보인다
function buildFoot(
  shape: ShoeShape,
  from: number,
  to: number,
  lift: number,
  isHeelPatch: boolean,
): THREE.BufferGeometry {
  const start = shape.back - END_MARGIN,
    end = shape.front + END_MARGIN,
    length = end - start,
    cap = END_MARGIN * 1.7,
    spots: number[] = [],
    uvs: number[] = [],
    index: number[] = [];
  for (let ring = 0; ring <= RINGS; ring += 1) {
    const part = from + ((to - from) * ring) / RINGS,
      z = start + length * part,
      inShoe = (z - shape.back) / (shape.front - shape.back),
      slice = sliceAt(shape.slices, inShoe),
      fromBack = (z - start) / cap,
      fromFront = (end - z) / cap,
      nearEnd = Math.min(fromBack, fromFront),
      shut = rounded(nearEnd),
      middle = (slice.left + slice.right) / 2,
      half = (slice.right - slice.left) / 2 + MARGIN + lift,
      floor = slice.bottom - SOLE_MARGIN - lift,
      roof = slice.top + MARGIN + lift,
      waist = floor + (roof - floor) * 0.4,
      gone = ring / RINGS,
      left = 1 - gone * gone,
      // 뒤쪽 절반은 한 바퀴를 다 두른다(뒤에서 봤을 때 위가 갈라지지 않는다)
      narrowing = Math.sqrt(left) * 1.3,
      sweep = isHeelPatch ? Math.min(1, narrowing) : 1;
    for (let step = 0; step <= AROUND; step += 1) {
      const turn = step / AROUND,
        // 바닥 가운데에서 시작해 한 바퀴 — 무늬의 이음매가 밑창에 온다. 덧댐은 바닥 가운데를 중심으로 sweep 만큼만 두른다
        side = turn * 2 - 1,
        around = isHeelPatch ? side * Math.PI * sweep : turn * FULL_TURN,
        angle = around - Math.PI / 2,
        dx = Math.cos(angle),
        dy = Math.sin(angle),
        wideX = Math.abs(dx),
        wideY = Math.abs(dy),
        corner = wideX * wideX * wideX + wideY * wideY * wideY,
        reach = Math.pow(corner, CORNER_ROOT),
        up = dy > 0 ? roof - waist : waist - floor,
        x = middle + dx * reach * half * shut,
        y = waist + dy * reach * up * shut;
      spots.push(x, y, z);
      // 무늬 그림의 아래 절반이 발이다(왼쪽이 뒤꿈치, 오른쪽이 발끝). 둘레로는 접어 입혀 이음매가 없다
      const fold = 1 - Math.abs(side),
        u = 0.06 + part * 0.88,
        v = 0.06 + fold * 0.46;
      uvs.push(u, v);
      if (ring === RINGS || step === AROUND) continue;
      const id = ring * (AROUND + 1) + step,
        beside = id + 1,
        next = id + AROUND + 1,
        across = next + 1;
      index.push(id, beside, next, beside, across, next);
    }
  }
  return finish(spots, uvs, index);
}

// 골지 목: 발목을 감싸는 닫힌 띠 하나. 세로 골이 얕게 지고, 위 끝은 다리 쪽으로 둥글게 말려 들어가 속이 비어 보이지 않는다
function buildCuff(shape: ShoeShape): THREE.BufferGeometry {
  const spots: number[] = [],
    uvs: number[] = [],
    index: number[] = [],
    around = CUFF_RIBS * 4,
    wide = shape.ankleWide + MARGIN,
    last = CUFF_ROWS.length - 1;
  for (const [row, [rise, taper, ribbed]] of CUFF_ROWS.entries()) {
    const y = shape.ankleTop + rise;
    for (let step = 0; step <= around; step += 1) {
      const turn = step / around,
        angle = turn * FULL_TURN,
        ribPhase = angle * CUFF_RIBS,
        rib = 1 + Math.cos(ribPhase) * RIB_DEEP * ribbed,
        reach = wide * taper * rib,
        x = shape.ankleX + Math.cos(angle) * reach,
        z = shape.ankleZ + Math.sin(angle) * reach;
      spots.push(x, y, z);
      const climb = row / last;
      uvs.push(turn, climb);
      if (row === last || step === around) continue;
      const id = row * (around + 1) + step,
        beside = id + 1,
        next = id + around + 1,
        across = next + 1;
      index.push(id, next, beside, beside, next, across);
    }
  }
  return finish(spots, uvs, index);
}

function finish(spots: number[], uvs: number[], index: number[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry(),
    position = new THREE.Float32BufferAttribute(spots, 3),
    uv = new THREE.Float32BufferAttribute(uvs, 2);
  geometry.setAttribute("position", position);
  geometry.setAttribute("uv", uv);
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
