// 아이스크림의 결·구름의 울퉁불퉁함에 쓰는 매끄러운 잡음. 같은 씨앗이면 늘 같은 모양이 나온다

/** 씨앗에서 나오는 0..1 의 수들 */
export function randomFrom(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

/** 시간에 따라 -1..1 로 출렁인다. speed: 빠르기(라디안/초), shift: 어긋난 만큼 */
export function wave(time: number, speed: number, shift = 0): number {
  const phase = time * speed + shift;
  return Math.sin(phase);
}

/** 목록에서 하나를 고른다 */
export function pick<Item>(items: readonly Item[], random: () => number): Item {
  const spot = random() * items.length,
    at = Math.floor(spot);
  return items[at];
}

/** 공간의 한 점의 매끄러운 잡음(0..1) */
export function noise3(x: number, y: number, z: number): number {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    zi = Math.floor(z);
  const fx = x - xi,
    fy = y - yi,
    fz = z - zi;
  const u = smooth(fx),
    v = smooth(fy),
    w = smooth(fz);
  const edge = (dy: number, dz: number) => {
    const xj = xi + 1,
      cy = yi + dy,
      cz = zi + dz;
    const a = hash(xi, cy, cz),
      b = hash(xj, cy, cz);
    return a + (b - a) * u;
  };
  const near = edge(0, 0) + (edge(1, 0) - edge(0, 0)) * v,
    far = edge(0, 1) + (edge(1, 1) - edge(0, 1)) * v;
  return near + (far - near) * w;
}

/** 이어 붙여도 이음새가 없는 평면 잡음(0..1). cells: 한 장에 들어가는 칸 수 */
export function tileNoise(u: number, v: number, cellsU: number, cellsV: number, seed: number) {
  const x = u * cellsU,
    y = v * cellsV,
    xi = Math.floor(x),
    yi = Math.floor(y);
  const fx = x - xi,
    fy = y - yi;
  const s = smooth(fx),
    t = smooth(fy);
  const at = (dx: number, dy: number) => hash((xi + dx) % cellsU, (yi + dy) % cellsV, seed);
  const low = at(0, 0) + (at(1, 0) - at(0, 0)) * s,
    high = at(0, 1) + (at(1, 1) - at(0, 1)) * s;
  return low + (high - low) * t;
}

/* ─── 내부 ─────────────────────────── */

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function hash(x: number, y: number, z: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 1440662683) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
