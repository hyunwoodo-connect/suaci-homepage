// 색 셈: 16진수와 rgb 사이, 그리고 접시에서 물감처럼 섞기

/** 색 하나(0~255 셋) */
export type Rgb = readonly [number, number, number];

/** 흰색 */
export const WHITE: Rgb = [255, 255, 255];

/** "#rrggbb" → rgb */
export function hexToRgb(hex: string): Rgb {
  const part = (from: number) => parseInt(hex.slice(from, from + 2), 16);
  return [part(1), part(3), part(5)];
}

/** rgb → "#rrggbb" */
export function rgbToHex(color: Rgb): string {
  const part = (value: number) => clampByte(value).toString(16).padStart(2, "0");
  return `#${part(color[0])}${part(color[1])}${part(color[2])}`;
}

/** 캔버스에 쓰는 색 글자 */
export function rgba(color: Rgb, alpha: number): string {
  return `rgba(${color[0]},${color[1]},${color[2]},${alpha})`;
}

/** 색을 흰 쪽으로 share(0~1)만큼 옮긴다 */
export function lighten(color: Rgb, share: number): Rgb {
  const part = (value: number) => value + (255 - value) * share;
  return [part(color[0]), part(color[1]), part(color[2])];
}

/** 채널마다 곱한다(어둡고 따뜻하게) */
export function tone(color: Rgb, by: Rgb): Rgb {
  return [color[0] * by[0], color[1] * by[1], color[2] * by[2]];
}

/** 두 색을 share(0~1)만큼 to 쪽으로 섞는다 */
export function blend(from: Rgb, to: Rgb, share: number): Rgb {
  const part = (i: 0 | 1 | 2) => from[i] * (1 - share) + to[i] * share;
  return [part(0), part(1), part(2)];
}

/** 접시의 색: 물감처럼 섞이게 밝기 평균과 곱 평균을 반씩. 비었으면 null */
export function mixPaint(parts: readonly Rgb[]): Rgb | null {
  if (parts.length === 0) return null;
  const channel = (i: 0 | 1 | 2) => {
    const sum = parts.reduce((total, part) => total + part[i], 0);
    const logSum = parts.reduce((total, part) => total + Math.log(Math.max(part[i], 4)), 0);
    const plain = sum / parts.length,
      logMean = logSum / parts.length,
      deep = Math.exp(logMean),
      mixed = plain * 0.5 + deep * 0.5;
    return Math.round(mixed);
  };
  return [channel(0), channel(1), channel(2)];
}

/* ─── 내부 ─────────────────────────── */

function clampByte(value: number): number {
  const rounded = Math.round(value);
  const capped = Math.min(255, rounded);
  return Math.max(0, capped);
}
