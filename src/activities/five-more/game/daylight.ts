import * as THREE from "three";

// 하루의 빛: 새벽(0) → 동틀 녘 → 아침(1). 알람을 끌수록 시간이 가고, 방의 모든 빛이 여기서 나온 값을 쓴다

/** 그 순간의 빛 */
export interface Daylight {
  sky: THREE.Color;
  ground: THREE.Color;
  ambient: number;
  sun: THREE.Color;
  sunPower: number;
  /** 해의 높이와 옆으로 비낀 각(라디안) */
  elevation: number;
  azimuth: number;
  /** 창밖 하늘의 위와 아래 */
  high: THREE.Color;
  low: THREE.Color;
  stars: number;
  lamp: number;
  /** 천의 가장자리에 도는 빛 */
  rim: THREE.Color;
  beam: number;
}

/** [새벽, 동트기 직전, 해가 든다, 아침] 의 때(0..1) */
const TIMES = [0, 0.3, 0.62, 1] as const;

interface Key {
  colors: Record<"sky" | "ground" | "sun" | "high" | "low" | "rim", string>;
  ambient: number;
  sunPower: number;
  elevation: number;
  azimuth: number;
  stars: number;
  lamp: number;
  beam: number;
}

const KEYS: readonly Key[] = [
  {
    colors: {
      sky: "#6a6fe0",
      ground: "#4a2f78",
      sun: "#8ea8ff",
      high: "#15123f",
      low: "#4b3f96",
      rim: "#8f9cff",
    },
    ambient: 1.5,
    sunPower: 2.0,
    elevation: 0.72,
    azimuth: -0.3,
    stars: 1,
    lamp: 1,
    beam: 0.16,
  },
  {
    colors: {
      sky: "#8d7be0",
      ground: "#7a3f74",
      sun: "#ff9aa0",
      high: "#3a3590",
      low: "#f58ca0",
      rim: "#ffa3c4",
    },
    ambient: 1.75,
    sunPower: 2.7,
    elevation: 0.6,
    azimuth: -0.16,
    stars: 0.35,
    lamp: 0.85,
    beam: 0.26,
  },
  {
    colors: {
      sky: "#e0b4d8",
      ground: "#b0697a",
      sun: "#ffa765",
      high: "#7d8fe0",
      low: "#ffc08e",
      rim: "#ffc29a",
    },
    ambient: 1.9,
    sunPower: 4.0,
    elevation: 0.64,
    azimuth: 0.02,
    stars: 0,
    lamp: 0.4,
    beam: 0.4,
  },
  {
    colors: {
      sky: "#ffe6d6",
      ground: "#d99a86",
      sun: "#ffcf92",
      high: "#6fb4ee",
      low: "#ffe2bd",
      rim: "#fff0d8",
    },
    ambient: 2.3,
    sunPower: 4.1,
    elevation: 0.74,
    azimuth: 0.2,
    stars: 0,
    lamp: 0,
    beam: 0.42,
  },
];

const COLOR_KEYS = ["sky", "ground", "sun", "high", "low", "rim"] as const,
  NUMBER_KEYS = ["ambient", "sunPower", "elevation", "azimuth", "stars", "lamp", "beam"] as const;

const PAINTS = KEYS.map((key) => {
  const paint = {} as Record<(typeof COLOR_KEYS)[number], THREE.Color>;
  for (const name of COLOR_KEYS) paint[name] = new THREE.Color(key.colors[name]);
  return paint;
});

/** 빛을 담을 빈 그릇 */
export function blankDaylight(): Daylight {
  const light = {} as Daylight;
  for (const name of COLOR_KEYS) light[name] = new THREE.Color();
  for (const name of NUMBER_KEYS) light[name] = 0;
  return light;
}

/** 그 때(0..1)의 빛을 out 에 담는다(프레임마다 새로 만들지 않는다) */
export function daylightAt(progress: number, out: Daylight) {
  const next = TIMES.findIndex((time) => progress <= time);
  const to = next <= 0 ? 1 : next,
    from = to - 1;
  const raw = (progress - TIMES[from]) / (TIMES[to] - TIMES[from]);
  const mix = THREE.MathUtils.clamp(raw, 0, 1);
  for (const name of COLOR_KEYS) out[name].lerpColors(PAINTS[from][name], PAINTS[to][name], mix);
  for (const name of NUMBER_KEYS)
    out[name] = THREE.MathUtils.lerp(KEYS[from][name], KEYS[to][name], mix);
}

/** 해가 비추는 쪽(창에서 방으로) */
export function sunDirection(light: Daylight, out: THREE.Vector3) {
  const flat = Math.cos(light.elevation);
  const x = Math.sin(light.azimuth) * flat,
    y = -Math.sin(light.elevation),
    z = Math.cos(light.azimuth) * flat;
  return out.set(x, y, z);
}
