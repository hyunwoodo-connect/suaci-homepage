// 손의 살 가운데 주먹으로 옮길 점을 고른다. 소매 끝동은 손뼈에도 묶여 있고, 옷인지 살인지는 그림(텍스처)의 색이 정한다
// (옷 셰이더가 스웨터 색인 자리에만 무늬를 입힌다). 끝동 색이 걸친 세모를 주먹으로 끌어오면 끝동이 주먹 위로 톱니처럼 늘어난다.
// 그래서 끝동 색이 조금이라도 걸친 세모는 세 점을 모두 제자리에 둔다 — 그 세모들은 편 손일 때와 똑같이 그려진다

/** 줄여 읽은 그림: 한 변 size 의 RGBA 값, 위아래가 뒤집혀 담겼나(isFlipped) */
export interface SkinPixels {
  data: Uint8ClampedArray | Uint8Array;
  size: number;
  isFlipped: boolean;
}

/** 세모 하나에서 색을 읽는 자리(세 점의 몫): 세 꼭짓점 · 세 변의 가운데 · 한가운데 */
const SPOTS: readonly (readonly [number, number, number])[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
  [0.5, 0.5, 0],
  [0, 0.5, 0.5],
  [0.5, 0, 0.5],
  [1 / 3, 1 / 3, 1 / 3],
];

/**
 * 그 색(화면 색 0~255)이 윗옷 자리인가. 옷 셰이더(outfit-shader 의 topM)와 같은 식이다 — 셰이더는 빛 값(linear)으로 재므로 먼저 바꾼다.
 * 분홍·라임 스웨터와 그 둘의 경계색이 옷이고, 살색은 파랑이 가장 센 색의 0.2 를 넘어서 옷이 아니다
 */
export function isTopCloth(red: number, green: number, blue: number): boolean {
  const r = toLinear(red),
    g = toLinear(green),
    b = toLinear(blue),
    most = Math.max(r, g, b),
    least = Math.min(r, g, b),
    spread = most - least,
    floor = Math.max(most, 0.001),
    saturation = spread / floor;
  const isPink = r >= 0.1 && g <= r * 0.4 && b <= r * 0.7,
    isLime = g >= 0.25 && r <= g * 0.85 && b <= g * 0.35,
    isBetween = saturation >= 0.25 && b <= most * 0.2;
  return isPink || isLime || isBetween;
}

/** 그 색(0~255)이 옷인가 */
export type ClothTest = (red: number, green: number, blue: number) => boolean;

/** 전신 의상의 끝동: 옷 색이 의상마다 달라 살색이 아닌 것을 옷으로 본다. 살색은 붉은 쪽이 가장 세고 푸른 쪽이 가장 여리며, 흰 옷처럼 고르지 않다 */
export function isNotSkin(red: number, green: number, blue: number): boolean {
  const isWarm = red >= 150 && red > green && green >= blue,
    tilt = red - blue;
  return !(isWarm && tilt >= 28 && tilt <= 130 && red - green <= 85);
}

/** 그림의 (u, v) 자리가 옷 색인가 */
export function isClothAt(
  pixels: SkinPixels,
  u: number,
  v: number,
  test: ClothTest = isTopCloth,
): boolean {
  const last = pixels.size - 1,
    down = pixels.isFlipped ? 1 - v : v,
    across = inside(u) * last,
    below = inside(down) * last,
    x = Math.round(across),
    y = Math.round(below),
    o = (y * pixels.size + x) * 4,
    green = o + 1,
    blue = o + 2;
  return test(pixels.data[o], pixels.data[green], pixels.data[blue]);
}

/** 세모(세 점의 그림 자리 u,v 여섯 값)에 윗옷 색이 걸쳤나 — 꼭짓점·변 가운데·한가운데 일곱 자리 중 하나라도 옷이면 걸친 것이다 */
export function isClothTriangle(
  pixels: SkinPixels,
  uvs: readonly number[],
  test: ClothTest = isTopCloth,
): boolean {
  return SPOTS.some(([a, b, c]) => {
    const u = uvs[0] * a + uvs[2] * b + uvs[4] * c,
      v = uvs[1] * a + uvs[3] * b + uvs[5] * c;
    return isClothAt(pixels, u, v, test);
  });
}

/**
 * 손의 살(hand) 가운데 주먹으로 옮길 점들. corners 는 세모들의 꼭짓점(셋씩)이고, isCloth 는 그 세모(첫 꼭짓점의 자리 t)에 옷 색이 걸쳤는지,
 * isNearCuff 는 그 점이 끝동 언저리인지다. 옷이 걸친 세모의 점 가운데 끝동 언저리의 점은 손의 살이어도 옮기지 않는다
 */
export function pickFistPoints(
  corners: ArrayLike<number>,
  hand: ReadonlySet<number>,
  isCloth: (t: number) => boolean,
  isNearCuff: (i: number) => boolean,
): Set<number> {
  const kept = new Set<number>();
  for (let t = 0; t + 2 < corners.length; t += 3) {
    const a = corners[t],
      b = corners[t + 1],
      c = corners[t + 2];
    if (!hand.has(a) && !hand.has(b) && !hand.has(c)) continue;
    if (!isCloth(t)) continue;
    for (const i of [a, b, c]) if (isNearCuff(i)) kept.add(i);
  }
  const picked = new Set<number>();
  for (const i of hand) if (!kept.has(i)) picked.add(i);
  return picked;
}

/* ─── 내부 ─────────────────────────── */

// 0~1 안으로
function inside(value: number): number {
  if (value < 0) return 0;
  return Math.min(value, 1);
}

// 화면 색(sRGB 0~255) → 빛 값(0~1)
function toLinear(value: number): number {
  const c = value / 255;
  if (c <= 0.04045) return c / 12.92;
  return ((c + 0.055) / 1.055) ** 2.4;
}
