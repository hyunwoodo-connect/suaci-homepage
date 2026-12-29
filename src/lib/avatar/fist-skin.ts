import * as THREE from "three";

import type { SkinPixels } from "./fist-cloth";

// 주먹의 살색. 손의 그림(텍스처)에는 손가락 사이 그늘과 손톱이 그려져 있어서, 점만 주먹으로 옮기면 그 그늘이 주먹 겉에 얼룩으로 남는다.
// 그래서 주먹이 되는 점들은 그림의 한 자리(손에서 고른 깨끗한 살색)만 읽게 한다.
// 손목 쪽 세모들은 주먹의 점과 손목의 점을 같이 쓰므로, 그 세모가 쓰는 주먹의 점은 따로 베껴 원래 그림 자리를 지키게 한다
// (안 그러면 그 세모가 그림의 엉뚱한 곳을 가로질러 읽는다)

/** 주먹 점들의 그림 자리: 점들, 원래 자리(둘씩), 쥐었을 때 읽을 한 자리 */
export interface FistSkin {
  ids: number[];
  open: Float32Array;
  u: number;
  v: number;
}

/** 살색을 고를 때 그림을 줄여 읽는 크기(px) */
const SAMPLE = 512;
/** 밝기 차례에서 이 자리의 점을 고른다 — 그늘도 가장 밝은 한 점도 아닌 깨끗한 살 */
const CLEAN = 0.7;
/** 점 번호가 이 수를 넘으면 세모의 꼭짓점 줄을 큰 칸으로 바꾼다 */
const SMALL_INDEX = 65535;

/** 메시의 그림을 SAMPLE 크기로 줄여 읽는다(그림이 없거나 읽을 수 없는 환경이면 null) */
export function readSkinPixels(mesh: THREE.SkinnedMesh): SkinPixels | null {
  const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material,
    map = (material as THREE.MeshStandardMaterial).map,
    data = map ? readPixels(map) : null;
  if (!map || !data) return null;
  return { data, size: SAMPLE, isFlipped: map.flipY };
}

/**
 * 주먹의 점(firm)과 그렇지 않은 점을 같이 쓰는 세모에서, 주먹의 점을 베낀 점(next 부터 차례로 매긴 번호)으로 바꾼다(corners 를 고친다).
 * 돌려주는 것은 원래 점 → 베낀 점
 */
export function splitMixedTriangles(
  corners: number[],
  firm: ReadonlySet<number>,
  next: number,
): Map<number, number> {
  const copyOf = new Map<number, number>();
  let free = next;
  for (let t = 0; t + 2 < corners.length; t += 3) {
    const slots = [t, t + 1, t + 2],
      inFist = slots.filter((slot) => firm.has(corners[slot])).length;
    if (inFist === 0 || inFist === 3) continue;
    for (const slot of slots) {
      const corner = corners[slot];
      if (!firm.has(corner)) continue;
      let copy = copyOf.get(corner);
      if (copy === undefined) {
        copy = free;
        free += 1;
        copyOf.set(corner, copy);
      }
      corners[slot] = copy;
    }
  }
  return copyOf;
}

/**
 * 메시의 점 수를 count 로 늘린다 — 값 줄은 모두 따로 떨어진 새 줄로 바뀌고(받은 모델은 여러 값이 한 줄에 섞여 온다),
 * 새 점마다 copies([원래 점, 새 점])의 원래 점 값을 그대로 받는다
 */
export function growPoints(
  geometry: THREE.BufferGeometry,
  count: number,
  copies: readonly (readonly [number, number])[],
) {
  for (const name of Object.keys(geometry.attributes)) grow(geometry, name, count, copies);
}

/** 메시의 세모들을 corners(꼭짓점 셋씩)로 바꾼다. count 는 점 수다 */
export function setTriangles(geometry: THREE.BufferGeometry, corners: number[], count: number) {
  const added = corners.length - (geometry.index?.count ?? 0),
    values = count > SMALL_INDEX ? new Uint32Array(corners) : new Uint16Array(corners),
    index = new THREE.BufferAttribute(values, 1);
  geometry.setIndex(index);
  // 재질을 나눠 그리는 메시면 늘어난 세모를 마지막 묶음에 넣는다
  const last = geometry.groups[geometry.groups.length - 1];
  if (last) last.count += added;
}

/**
 * 주먹으로 옮기는 점(firm)들이 한 가지 살색을 읽게 준비한다. 돌려주는 것은 그 점들의 그림 자리(skin)와,
 * 손목 쪽 세모를 위해 베낀 점들([원래 점, 베낀 점] — 자리는 같이 옮겨야 한다). 그림(pixels)이 없거나 메시 모양이 다르면 null
 */
export function pinFistSkin(
  mesh: THREE.SkinnedMesh,
  firm: ReadonlySet<number>,
  pixels: SkinPixels | null,
): { skin: FistSkin; copies: [number, number][] } | null {
  const geometry = mesh.geometry,
    index = geometry.index;
  if (!index || !geometry.attributes.uv || firm.size === 0 || !pixels) return null;
  const spot = cleanSpot(geometry.attributes.uv, firm, pixels),
    corners = Array.from(index.array),
    before = geometry.attributes.position.count,
    copyOf = splitMixedTriangles(corners, firm, before),
    count = before + copyOf.size,
    copies = [...copyOf.entries()];
  growPoints(geometry, count, copies);
  setTriangles(geometry, corners, count);
  const uv = geometry.attributes.uv,
    ids = [...firm],
    pairs = ids.length * 2,
    open = new Float32Array(pairs);
  ids.forEach((i, k) => {
    open[k * 2] = uv.getX(i);
    open[k * 2 + 1] = uv.getY(i);
  });
  return { skin: { ids, open, u: spot[0], v: spot[1] }, copies };
}

/** 주먹 점들이 읽는 그림 자리를 바꾼다: 쥐었으면 한 가지 살색, 폈으면 원래 자리 */
export function paintFistSkin(mesh: THREE.SkinnedMesh, skin: FistSkin, isShut: boolean) {
  const uv = mesh.geometry.attributes.uv;
  skin.ids.forEach((i, k) => {
    const u = isShut ? skin.u : skin.open[k * 2],
      v = isShut ? skin.v : skin.open[k * 2 + 1];
    uv.setXY(i, u, v);
  });
  uv.needsUpdate = true;
}

/* ─── 내부 ─────────────────────────── */

// 점 수를 count 로 늘린 새 값 줄로 바꾸고, 베낀 점마다 원래 점의 값을 옮긴다.
// 값은 담긴 그대로 옮긴다(여러 값이 한 줄에 섞인 것은 stride·offset 으로 찾는다)
function grow(
  geometry: THREE.BufferGeometry,
  name: string,
  count: number,
  copies: readonly (readonly [number, number])[],
) {
  const old = geometry.attributes[name],
    size = old.itemSize,
    isMixed = old instanceof THREE.InterleavedBufferAttribute,
    stride = isMixed ? old.data.stride : size,
    offset = isMixed ? old.offset : 0,
    Kind = old.array.constructor as new (length: number) => THREE.TypedArray,
    length = count * size,
    values = new Kind(length);
  for (let i = 0; i < old.count; i++)
    for (let k = 0; k < size; k++) values[i * size + k] = old.array[i * stride + offset + k];
  for (const [from, to] of copies)
    for (let k = 0; k < size; k++) values[to * size + k] = values[from * size + k];
  const grown = new THREE.BufferAttribute(values, size, old.normalized);
  geometry.setAttribute(name, grown);
}

// 손의 그림에서 깨끗한 살색 자리 하나: 주먹 점들이 읽는 색을 밝기 차례로 세워 CLEAN 자리의 점을 고른다
function cleanSpot(
  uv: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  firm: ReadonlySet<number>,
  pixels: SkinPixels,
): [number, number] {
  const { data, size } = pixels,
    last = size - 1;
  const lit: { u: number; v: number; light: number }[] = [];
  for (const i of firm) {
    const u = uv.getX(i),
      v = uv.getY(i),
      down = pixels.isFlipped ? 1 - v : v,
      across = THREE.MathUtils.clamp(u, 0, 1) * last,
      below = THREE.MathUtils.clamp(down, 0, 1) * last,
      x = Math.round(across),
      y = Math.round(below),
      o = (y * size + x) * 4,
      light = data[o] * 0.3 + data[o + 1] * 0.59 + data[o + 2] * 0.11;
    lit.push({ u, v, light });
  }
  lit.sort((a, b) => a.light - b.light);
  const rank = (lit.length - 1) * CLEAN,
    at = Math.floor(rank),
    pick = lit[at];
  return [pick.u, pick.v];
}

// 그림을 SAMPLE 크기로 줄여 읽는다(읽을 수 없는 그림·환경이면 null)
function readPixels(map: THREE.Texture): Uint8ClampedArray | null {
  if (typeof document === "undefined") return null;
  const image = map.image as CanvasImageSource | null;
  if (!image) return null;
  const canvas = document.createElement("canvas");
  canvas.width = SAMPLE;
  canvas.height = SAMPLE;
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen) return null;
  try {
    pen.drawImage(image, 0, 0, SAMPLE, SAMPLE);
    return pen.getImageData(0, 0, SAMPLE, SAMPLE).data;
  } catch {
    return null;
  }
}
