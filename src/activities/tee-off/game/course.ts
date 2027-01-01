import { pick, type Rng, shuffled } from "@/lib/game-kit/random";

// 아홉 홀의 코스. 위에서 내려다본 평면(m)이다: x 는 오른쪽, y 는 공이 나아가는 쪽. 공은 늘 (0, 0) 둘레에서 시작한다.
// 규칙(rules)과 그림(island)이 같은 값을 읽는다 — 보이는 벽과 튕기는 벽이 어긋날 수 없다

/** 평면의 자리 */
export type Spot = readonly [number, number];

/** 책 더미: 가운데 · 가로세로 · 돌린 각 */
interface Book {
  at: Spot;
  size: Spot;
  turn?: number;
}
/** 통 튕기는 머그컵 */
interface Mug {
  at: Spot;
  r: number;
}
/** 파쇄 종이 더미: 공이 푹 느려진다 */
interface Shreds {
  at: Spot;
  /** 가로·세로 반지름 */
  half: Spot;
}
/** 무빙워크: 네모 안의 공을 push(m/s²) 쪽으로 민다 */
interface Belt {
  at: Spot;
  half: Spot;
  push: Spot;
}
/** 여닫는 서랍: at 을 가운데로 x 축을 sway 만큼 오간다 */
interface Drawer {
  at: Spot;
  /** 반 길이 */
  half: number;
  sway: number;
  /** 한 번 오가는 시간(초) */
  period: number;
}
/** 도는 회전의자: 다리 arms 개 */
interface Chair {
  at: Spot;
  arm: number;
  arms: number;
  /** 1초에 도는 라디안(음수면 거꾸로) */
  rate: number;
}
/** 쿵 찍는 도장 */
interface Stamp {
  at: Spot;
  r: number;
  period: number;
  /** 시작을 늦추는 몫(0..1) */
  late?: number;
}

/** 코스 하나 */
export interface Course {
  /** 파: 잘 치면 이만에 넣는다 */
  par: number;
  tee: Spot;
  cup: Spot;
  /** 바닥의 둘레(시계 반대 방향) */
  floor: readonly Spot[];
  /** 난간이 없는 변(둘레의 몇째 점에서 시작하나) — 여기로 나가면 물이다 */
  open?: readonly number[];
  /** 첫 공이 서면 난간이 물로 떨어지는 변 — 마지막 홀에만 있다 */
  drops?: readonly number[];
  books?: readonly Book[];
  mugs?: readonly Mug[];
  shreds?: readonly Shreds[];
  belts?: readonly Belt[];
  drawers?: readonly Drawer[];
  chairs?: readonly Chair[];
  stamps?: readonly Stamp[];
}

/** 네모난 바닥 */
function lane(half: number, end: number): Spot[] {
  return [
    [-half, -1.2],
    [half, -1.2],
    [half, end],
    [-half, end],
  ];
}

/** 첫 홀: 곧게 */
const STRAIGHT: readonly Course[] = [
  { par: 1, tee: [0, 0], cup: [0, 4.4], floor: lane(2, 5.9) },
  { par: 1, tee: [0.5, 0], cup: [-0.3, 4.6], floor: lane(2, 6) },
];

/** 벽 튕기기 */
const BANKS: readonly Course[] = [
  // 책이 막고 있다: 오른쪽 벽에 튕겨 뒤로 돌아간다
  {
    par: 1,
    tee: [-0.9, 0],
    cup: [-1, 6],
    floor: lane(2.35, 7.4),
    books: [{ at: [-1, 2.85], size: [2.7, 0.55] }],
  },
  // 모서리를 깎은 꺾인 길: 비스듬한 벽이 옆으로 보내 준다
  {
    par: 1,
    tee: [-1.1, 0],
    cup: [1.3, 5],
    floor: [
      [-2.4, -1.2],
      [0.2, -1.2],
      [0.2, 3.5],
      [2.4, 3.5],
      [2.4, 6.5],
      [-1, 6.5],
      [-2.4, 5.1],
    ],
  },
];

/** 물이 보이기 시작한다 */
const SHORES: readonly Course[] = [
  // 컵 사이로: 옆과 뒤는 물이다
  {
    par: 1,
    tee: [0, 0],
    cup: [0.9, 5.9],
    floor: lane(2.2, 7.1),
    open: [1, 2],
    mugs: [
      { at: [0.45, 3], r: 0.45 },
      { at: [-1.6, 4.4], r: 0.45 },
    ],
  },
  // 꺾인 길의 안쪽이 물이다: 왼쪽 벽에 튕긴다
  {
    par: 1,
    tee: [1, 0],
    cup: [1, 5.9],
    floor: [
      [-2.2, -1.2],
      [2.2, -1.2],
      [2.2, 1.4],
      [-0.3, 2.4],
      [-0.3, 3.9],
      [2.2, 4.7],
      [2.2, 7],
      [-2.2, 7],
    ],
    open: [2, 3, 4, 6],
  },
];

/** 여닫는 서랍 */
const DRAWERS: readonly Course[] = [
  // 서랍에 맞으면 옆의 물로 밀려난다
  {
    par: 1,
    tee: [0, 0],
    cup: [0, 6.1],
    floor: lane(2, 7.2),
    open: [1, 2],
    drawers: [{ at: [0, 3.2], half: 0.42, sway: 1.35, period: 2.4 }],
  },
  {
    par: 1,
    tee: [-1, 0],
    cup: [1, 6.2],
    floor: lane(2.3, 7.3),
    open: [2],
    drawers: [
      { at: [0, 2.3], half: 0.35, sway: 1.5, period: 2.9 },
      { at: [0, 4.4], half: 0.35, sway: 1.5, period: 2.9 },
    ],
  },
  // 책 사이의 문
  {
    par: 1,
    tee: [0.8, 0],
    cup: [-0.8, 6.2],
    floor: lane(2.3, 7.3),
    open: [2],
    books: [
      { at: [-1.75, 2.05], size: [1.1, 0.55] },
      { at: [1.75, 2.05], size: [1.1, 0.55] },
    ],
    drawers: [{ at: [0, 4], half: 0.45, sway: 1.5, period: 2.3 }],
  },
];

/** 종이 더미와 물 */
const PAPERS: readonly Course[] = [
  // 좁은 다리
  {
    par: 1,
    tee: [0, 0],
    cup: [0, 6.6],
    floor: [
      [-2.1, -1.2],
      [2.1, -1.2],
      [2.1, 1.5],
      [0.3, 2],
      [0.3, 4.5],
      [2.1, 5],
      [2.1, 7.7],
      [-2.1, 7.7],
      [-2.1, 5],
      [-0.3, 4.5],
      [-0.3, 2],
      [-2.1, 1.5],
    ],
    open: [2, 3, 4, 6, 8, 9, 10],
  },
  // 종이가 가운데를 덮었다: 물가로 돌거나 세게 뚫는다
  {
    par: 1,
    tee: [-0.6, 0],
    cup: [-0.5, 6.4],
    floor: lane(2, 7.5),
    open: [1, 2],
    shreds: [{ at: [-0.8, 3.1], half: [1.4, 1.2] }],
    mugs: [{ at: [0.85, 4.8], r: 0.4 }],
  },
  // 구멍이 종이 너머 물가에
  {
    par: 1,
    tee: [-0.4, 0],
    cup: [0.8, 6],
    floor: lane(2, 7.1),
    open: [1, 2],
    shreds: [{ at: [0.7, 3.4], half: [1.3, 1] }],
    books: [{ at: [-1.2, 4.6], size: [1.6, 0.5], turn: 0.35 }],
  },
];

/** 무빙워크 */
const BELTS: readonly Course[] = [
  // 거꾸로 오는 길: 약하면 되돌아온다
  {
    par: 1,
    tee: [0, 0],
    cup: [0.7, 6.6],
    floor: lane(2.2, 7.7),
    open: [2],
    belts: [{ at: [0, 2.9], half: [2.2, 1.2], push: [0, -5] }],
    mugs: [{ at: [-0.4, 5], r: 0.45 }],
  },
  // 옆으로 흐르는 길: 흐르는 반대쪽을 겨눈다
  {
    par: 1,
    tee: [-0.8, 0],
    cup: [0, 6.3],
    floor: lane(2.2, 7.4),
    open: [1, 2],
    belts: [{ at: [0, 3.2], half: [2.2, 1.3], push: [7, 0] }],
  },
  // 한쪽은 거꾸로, 한쪽은 앞으로: 밀어 주는 쪽으로 돌아간다
  {
    par: 1,
    tee: [-0.9, 0],
    cup: [-0.9, 6.4],
    floor: lane(2.2, 7.5),
    open: [1, 2],
    belts: [
      { at: [-1.1, 3.3], half: [1.04, 1.3], push: [0, -6] },
      { at: [1.1, 3.3], half: [1.04, 1.3], push: [0, 5] },
    ],
  },
];

/** 회전의자 */
const CHAIRS: readonly Course[] = [
  {
    par: 1,
    tee: [-1.2, 0],
    cup: [-1, 6.4],
    floor: lane(2.2, 7.5),
    open: [2],
    chairs: [{ at: [-0.2, 3.2], arm: 1.1, arms: 2, rate: 1.7 }],
  },
  {
    par: 1,
    tee: [0.6, 0],
    cup: [0.5, 6.4],
    floor: lane(2.35, 7.6),
    open: [2],
    chairs: [{ at: [0.5, 3.3], arm: 1, arms: 3, rate: -1.2 }],
  },
  {
    par: 1,
    tee: [0, 0],
    cup: [0.6, 6.4],
    floor: lane(2.3, 7.5),
    open: [1, 2, 3],
    chairs: [
      { at: [-1.2, 3.2], arm: 0.95, arms: 2, rate: 1.6 },
      { at: [1.2, 3.2], arm: 0.95, arms: 2, rate: -1.6 },
    ],
  },
];

/** 도장 */
const STAMPS: readonly Course[] = [
  // 구멍 앞을 지키는 도장: 느린 공이 걸린다
  {
    par: 1,
    tee: [0, 0],
    cup: [0, 6.3],
    floor: lane(2.2, 7.4),
    open: [2],
    books: [
      { at: [-1.7, 4.2], size: [1, 0.6] },
      { at: [1.7, 4.2], size: [1, 0.6] },
    ],
    stamps: [{ at: [0, 4.1], r: 1.1, period: 1.3 }],
  },
  // 둘이 번갈아 찍는다: 앞의 것을 지나면 뒤의 것이 내려온다
  {
    par: 1,
    tee: [-0.9, 0],
    cup: [0.8, 6.5],
    floor: lane(2, 7.6),
    open: [2],
    stamps: [
      { at: [-0.8, 2.2], r: 0.9, period: 1.6 },
      { at: [0.5, 4.5], r: 1, period: 1.6, late: 0.4 },
    ],
  },
  // 벽에 튕겨 도장 밑을 지난다
  {
    par: 1,
    tee: [-1, 0],
    cup: [-1.1, 6.3],
    floor: lane(2.35, 7.6),
    books: [{ at: [-1, 2.8], size: [2.7, 0.55] }],
    stamps: [{ at: [0.6, 4.5], r: 1.1, period: 1.35 }],
  },
];

/** 두 번 꺾이는 길 */
const ZIGZAG: readonly Spot[] = [
  [-2.4, -1.2],
  [0.2, -1.2],
  [0.2, 3.3],
  [2.4, 3.3],
  [2.4, 9.3],
  [-0.2, 9.3],
  [-0.2, 6],
  [-2.4, 6],
];
const BENDS: readonly Course[] = [
  // 꺾고 난 길의 안쪽이 물이다
  { par: 2, tee: [-1.1, 0], cup: [1.1, 8], floor: ZIGZAG, open: [5] },
  // 꺾이는 데에 도장이 있다
  {
    par: 2,
    tee: [-1.1, 0],
    cup: [1.1, 8],
    floor: ZIGZAG,
    stamps: [{ at: [0.3, 4.65], r: 0.8, period: 2.1 }],
  },
  // 꺾인 뒤로 길이 거꾸로 흐른다
  {
    par: 2,
    tee: [-1.1, 0],
    cup: [1.1, 8],
    floor: ZIGZAG,
    belts: [{ at: [1.1, 5.6], half: [1.17, 0.9], push: [0, -5] }],
  },
];

/** 막판: 길고, 다 나온다 */
const FINALES: readonly Course[] = [
  {
    par: 2,
    tee: [-1.1, 0],
    cup: [1.1, 9.9],
    floor: [
      [-2.4, -1.2],
      [2.4, -1.2],
      [2.4, 8.4],
      [2.4, 11.2],
      [-2.4, 11.2],
      [-2.4, 8.4],
    ],
    books: [
      { at: [-1.3, 2.9], size: [2.2, 0.55] },
      { at: [1.35, 7.5], size: [2.1, 0.55] },
    ],
    drops: [2, 3, 4],
    drawers: [{ at: [0, 5.2], half: 0.45, sway: 1.5, period: 2.6 }],
  },
  {
    par: 2,
    tee: [1.1, 0],
    cup: [-1.1, 10],
    floor: [
      [-2.4, -1.2],
      [2.4, -1.2],
      [2.4, 4],
      [2.4, 5.8],
      [2.4, 8.5],
      [2.4, 11.3],
      [-2.4, 11.3],
      [-2.4, 8.5],
    ],
    open: [2],
    books: [
      { at: [1.35, 2.9], size: [2.1, 0.55] },
      { at: [-1.35, 7.7], size: [2.1, 0.55] },
    ],
    drops: [4, 5, 6],
    chairs: [{ at: [1.35, 5.5], arm: 0.8, arms: 2, rate: 1.3 }],
  },
];

/** 좌우로 뒤집은 코스 */
export function mirrored(course: Course): Course {
  const flip = ([x, y]: Spot): Spot => [-x, y],
    moved = <T extends { at: Spot }>(items: readonly T[] | undefined) =>
      items?.map((item) => ({ ...item, at: flip(item.at) })),
    count = course.floor.length,
    edge = (i: number) => (2 * count - 2 - i) % count;
  return {
    ...course,
    tee: flip(course.tee),
    cup: flip(course.cup),
    // 도는 방향을 지키게 거꾸로 늘어놓는다. i 번째 변은 뒤집으면 count - 2 - i 번째다
    floor: course.floor.map(flip).reverse(),
    open: course.open?.map(edge),
    drops: course.drops?.map(edge),
    books: moved(course.books)?.map((book) => ({ ...book, turn: -(book.turn ?? 0) })),
    mugs: moved(course.mugs),
    shreds: moved(course.shreds),
    belts: moved(course.belts)?.map((belt) => ({ ...belt, push: flip(belt.push) })),
    drawers: moved(course.drawers),
    chairs: moved(course.chairs)?.map((chair) => ({ ...chair, rate: -chair.rate })),
    stamps: moved(course.stamps),
  };
}

/** 모든 설계(테스트가 하나씩 들여다본다) */
export const DESIGNS: Readonly<Record<string, readonly Course[]>> = {
  straight: STRAIGHT,
  bank: BANKS,
  shore: SHORES,
  drawer: DRAWERS,
  paper: PAPERS,
  belt: BELTS,
  chair: CHAIRS,
  stamp: STAMPS,
  bend: BENDS,
  finale: FINALES,
};

/** 한 판의 아홉 홀. 배우는 앞 셋과 두 번에 넣는 끝 둘은 제자리이고 그 사이를 섞는다 */
export function layRound(rng: Rng): Course[] {
  const early = shuffled([DRAWERS, PAPERS], rng),
    // 도장은 판마다 한 번은 만난다
    mover = pick([BELTS, CHAIRS], rng),
    late = shuffled([mover, STAMPS], rng);
  return [STRAIGHT, BANKS, SHORES, ...early, ...late, BENDS, FINALES].map((designs) => {
    const course = pick(designs, rng);
    return rng() < 0.5 ? mirrored(course) : course;
  });
}
