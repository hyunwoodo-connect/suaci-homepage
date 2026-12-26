// 판의 차례(판정): 골 하나마다 휴지통의 자리가 바뀌고, 두 골마다 새 보고서가 반려되어 바람이 바뀌고 변주가 하나씩 는다.
// 바람은 한 보고서 동안 그대로다 — 첫 장으로 읽은 바람을 다음 장에 써먹을 수 있게
// 손을 떠나는 자리는 x 0, z -0.3 — 통은 그 앞(-z)에 놓인다

/** 휴지통이 놓이는 한 자리 */
export interface Spot {
  /** 몇 번째 보고서인가(0 부터) */
  stage: number;
  x: number;
  z: number;
  /** 옆바람의 가속(m/s², +는 오른쪽으로 민다). 0 이면 선풍기가 꺼져 있다 */
  wind: number;
  /** 로봇청소기가 통을 싣고 좌우로 오가는 폭(m)과 한 번 오가는 시간(초). 폭이 0 이면 바닥에 서 있다 */
  sway: number;
  period: number;
  /** 고양이가 통에 들락거리나 */
  hasCat: boolean;
}

const still = { sway: 0, period: 1, hasCat: false } as const;

/** 목표까지의 자리들: 가깝고 바람 없는 데서 시작해 멀어지고, 바람·로봇청소기·고양이가 차례로 낀다 */
export const SPOTS: readonly Spot[] = [
  { stage: 0, x: 0, z: -3.5, wind: 0, ...still },
  { stage: 0, x: -0.4, z: -4.1, wind: 0, ...still },
  { stage: 1, x: 0.4, z: -4.0, wind: 0.6, ...still },
  { stage: 1, x: -0.3, z: -4.7, wind: 0.6, ...still },
  { stage: 2, x: -0.5, z: -4.9, wind: -1.05, ...still },
  { stage: 2, x: 0.45, z: -5.6, wind: -1.05, ...still },
  { stage: 3, x: 0, z: -4.4, wind: 0, sway: 0.6, period: 4.4, hasCat: false },
  { stage: 3, x: 0, z: -5.1, wind: 0, sway: 0.7, period: 3.8, hasCat: false },
  { stage: 4, x: 0.4, z: -4.7, wind: -0.8, sway: 0, period: 1, hasCat: true },
  { stage: 4, x: -0.4, z: -5.5, wind: -0.8, sway: 0, period: 1, hasCat: true },
  { stage: 5, x: 0, z: -5.2, wind: 1.2, sway: 0.65, period: 4, hasCat: false },
  { stage: 5, x: 0, z: -5.9, wind: 1.2, sway: 0.7, period: 3.6, hasCat: false },
];

/** 반려되어 돌아온 보고서의 파일 이름 — 뒤로 갈수록 절박해진다 */
export const REPORTS: readonly string[] = [
  "보고서_최종",
  "보고서_최종2",
  "보고서_진짜최종",
  "보고서_진짜진짜최종",
  "보고서_이게마지막",
  "보고서_제발",
];

/** at 번째 자리. 목표를 넘으면(계속 놀기) 끝없이 지어낸다 — 같은 번호는 늘 같은 자리다 */
export function spotAt(at: number): Spot {
  const known = SPOTS[at];
  if (known) return known;
  const extra = at - SPOTS.length,
    pairs = extra / 2,
    stage = REPORTS.length + Math.floor(pairs);
  const side = noise(at, 1) * 2 - 1,
    depth = noise(at, 2),
    gust = noise(stage, 3),
    kind = noise(stage, 4);
  // 한 보고서 안에서는 선풍기가 한쪽에 서 있다
  const blows = noise(stage, 5) < 0.5 ? -1 : 1;
  const hasRobot = kind < 0.45,
    hasCat = kind > 0.7;
  return {
    stage,
    x: hasRobot ? 0 : side * 0.55,
    z: -4.4 - depth * 1.6,
    wind: blows * (0.5 + gust * 0.9),
    sway: hasRobot ? 0.55 + depth * 0.2 : 0,
    period: 4.2 - gust * 0.7,
    hasCat,
  };
}

/** 그 보고서의 파일 이름(계속 놀면 번호가 붙는다) */
export function reportName(stage: number): string {
  const known = REPORTS[stage];
  if (known) return known;
  const again = stage - REPORTS.length + 2;
  return `보고서_제발${again}`;
}

/* ─── 내부 ─────────────────────────── */

// 번호에서 나오는 0..1 의 값(늘 같다)
function noise(at: number, salt: number): number {
  const seed = at * 127.1 + salt * 311.7,
    mixed = Math.sin(seed) * 43758.5453;
  return mixed - Math.floor(mixed);
}
