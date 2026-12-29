import * as THREE from "three";

// 저녁이 오는 빛깔: 낮 → 노을 → 보랏빛 → 밤. 상자를 뜯을 때마다 한 칸씩 간다

/** stops(같은 간격으로 놓인 빛깔들) 위에서 level(0..1)의 빛깔을 out 에 담는다 */
export function rampColor(
  stops: readonly THREE.Color[],
  level: number,
  out: THREE.Color,
): THREE.Color {
  const last = stops.length - 1,
    at = THREE.MathUtils.clamp(level, 0, 1) * last,
    low = Math.floor(at),
    most = last - 1,
    from = Math.min(low, most),
    to = from + 1,
    mix = at - from;
  return out.lerpColors(stops[from], stops[to], mix);
}
