// 섬의 테마들. 섬 하나 = 하늘·땅·떠 있는 것·세 겹의 소품(발치 / 곁 / 먼 곳)과 하늘에 떠 있는 것.
// 먼 곳의 큰 것이 멀리서도 읽히는 표지이고, 발치의 작은 것이 아바타와 표지 사이를 잇는다. 아바타 앞은 늘 비워 둔다

/** 놓은 것 하나: 에셋 키, 자리(x·z — 땅 위 높이는 lift), 가장 긴 변의 길이, 도는 각(도) */
export interface Placed {
  key: string;
  x: number;
  z: number;
  size: number;
  yaw?: number;
  /** 땅에서 띄운 높이. 있으면 둥실거린다 */
  lift?: number;
}

/** 섬의 테마 하나 */
export interface Isle {
  /** 한 벌의 이름과 같다(avatar/sets) — 처음 섬은 빈 값 */
  id: string;
  /** 하늘: 아래·가운데·위 */
  sky: readonly [number, number, number];
  /** 땅의 겉과 속 */
  land: readonly [number, number];
  /** 구름 색 */
  cloud: number;
  /** 밤이면 별이 뜬다 */
  isNight?: boolean;
  things: readonly Placed[];
  /** 뒤의 작은 섬들의 땅 색(없으면 내 섬과 같다) */
  farLand?: readonly [number, number];
  /** 뒤에 따로 떠 있는 작은 섬들 — 큰 표지가 하나씩 선다. y 는 내 섬의 땅보다 높은 만큼 */
  far: readonly (Placed & { y: number })[];
}

/** 처음 섬: 아무것도 없는 라임 땅 */
export const PLAIN: Isle = {
  id: "",
  sky: [0xdcf5ff, 0xb5e8fc, 0x6cc9f2],
  land: [0xb4e23f, 0x6fae3a],
  cloud: 0xffffff,
  things: [],
  far: [],
};

/** 모으는 섬들 */
export const ISLES: readonly Isle[] = [
  {
    id: "moonlight",
    sky: [0xb7a2ff, 0x5a4ac0, 0x17144f],
    land: [0x9a83ea, 0x44347f],
    cloud: 0x9c8be0,
    isNight: true,
    things: [
      { key: "moonswing", x: 0.98, z: -0.75, size: 1.3, yaw: -110 },
      { key: "tent", x: -0.98, z: -0.6, size: 0.85, yaw: -60 },
      { key: "startower", x: -0.5, z: -1.35, size: 1.1, yaw: -90 },
      { key: "moon", x: 1.55, z: -6.4, size: 1.15, yaw: -90, lift: 2 },
      { key: "star", x: 0.55, z: -6, size: 0.34, yaw: -90, lift: 3.15 },
    ],
    far: [{ key: "observatory", x: -1.45, z: -5, y: 1.35, size: 1.7, yaw: 30 }],
  },
  {
    id: "candy",
    sky: [0xffe9c9, 0xffb3d9, 0xff7dbd],
    land: [0xf58cc3, 0xa83f76],
    cloud: 0xffe3f1,
    things: [
      { key: "candycart", x: -0.98, z: -0.55, size: 0.95, yaw: -55 },
      { key: "s_lollipop", x: 1, z: -0.85, size: 1.35, yaw: -110 },
      { key: "macaron", x: 1.02, z: 0.1, size: 0.3 },
      { key: "s_icecream", x: -0.5, z: -1.35, size: 0.95 },
      { key: "s_donut", x: 0.1, z: -7, size: 0.7, yaw: -70, lift: 3.5 },
    ],
    far: [
      { key: "cake", x: -1.45, z: -5, y: 1.3, size: 1.6 },
      { key: "carousel", x: 1.75, z: -6, y: 1.9, size: 1.7 },
    ],
  },
  {
    id: "holiday",
    sky: [0xd9f8ff, 0x86dcff, 0x1f97e6],
    land: [0xf3cf7c, 0x2487bd],
    cloud: 0xffffff,
    things: [
      { key: "parasol", x: 1, z: -0.8, size: 1.15, yaw: -20 },
      { key: "boat", x: -1, z: -0.8, size: 0.95, yaw: -120 },
      { key: "lifering", x: -0.95, z: 0.05, size: 0.42, yaw: -60 },
      { key: "whale", x: 1.45, z: -6.4, size: 1.3, yaw: -120, lift: 1.9 },
    ],
    far: [{ key: "lighthouse", x: -1.4, z: -5, y: 1.25, size: 2.1, yaw: -60 }],
  },
  {
    id: "cloudtop",
    sky: [0xffe6cf, 0xffc4e0, 0x9f9bf5],
    land: [0xc3b4f5, 0x8a78cf],
    cloud: 0xffffff,
    things: [
      { key: "wishtree", x: -0.98, z: -0.85, size: 1.35, yaw: -60 },
      { key: "gumdrops", x: 0.98, z: -0.35, size: 0.5 },
      { key: "hotairballoon", x: -1.35, z: -6.4, size: 1.15, lift: 2.1 },
    ],
    far: [{ key: "castle", x: 1.4, z: -5, y: 1.3, size: 1.9, yaw: -100 }],
  },
];

/** 그 이름의 섬. 모르는 이름이면 처음 섬 */
export function isleById(id: string): Isle {
  return ISLES.find((isle) => isle.id === id) ?? PLAIN;
}

/** 처음 섬 뒤로 보이는 다음 섬: 그 섬의 먼 표지가 모은 만큼(0~1) 다가온다 */
export function plainWith(next: Isle, share: number): Isle {
  const landmark = next.far[0];
  if (!landmark) return PLAIN;
  const near = -9 + share * 4.4,
    side = landmark.x < 0 ? -1 : 1;
  const far = [{ ...landmark, x: side * 1.45, z: near, y: 0.75 }];
  return { ...PLAIN, far, farLand: next.land };
}
