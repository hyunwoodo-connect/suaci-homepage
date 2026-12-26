import type { Kind } from "./items";

// 한 판에 나오는 차례. 무엇이 몇 개 나오는지는 판마다 같고(기록을 운이 가르지 않게) 묶음 안의 순서만 섞인다.
// 통이 늘 때와 새 물건이 처음 나올 때는 묶음의 맨 앞에 세워 손 그림으로 먼저 보여 준다

/** 한 판에 버릴 수 */
export const GOAL = 44;
/** 이 차례부터 위의 통(종이)·아래의 통(일반쓰레기)이 열린다 */
export const UP_FROM = 10,
  DOWN_FROM = 21;
/** 처음 이만큼은 어떻게 밀어도 들어간다 */
const TRAINING = 3;

/** 차례 하나 */
export interface Slot {
  kind: Kind;
  /** 손 그림으로 알려 주고, 틀려도 봐준다(처음 몇 개와 처음 나온 물건) */
  isGuided: boolean;
}

/** 0 이상 1 미만의 수를 차례로 내는 것 */
export type Rand = () => number;

/** 씨앗이 같으면 같은 수를 차례로 낸다(mulberry32) */
export function seeded(seed: number): Rand {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** 한 판의 차례(GOAL 개) */
export function buildQueue(rand: Rand): Slot[] {
  const kinds: Kind[] = [
    // 통 둘: 페트와 캔
    "pet",
    "can",
    "pet",
    ...shuffled(["pet", "pet", "pet", "can", "can", "can", "can"], rand),
    // 위에 종이 통이 생긴다, 그리고 라벨
    "box",
    ...shuffled(["pet", "can", "box", "can"], rand),
    "petLabel",
    ...shuffled(["box", "pet", "can", "petLabel", "can"], rand),
    // 아래에 일반쓰레기, 그리고 고양이
    "pizza",
    ...shuffled(["can", "box", "petLabel", "pizza"], rand),
    "catBox",
    ...shuffled(["cup", "pet", "box", "petLabel", "can"], rand),
    // 다 섞여 나온다
    ...shuffled(
      [
        ...["pet", "petLabel", "petLabel", "can", "can", "box"],
        ...["box", "pizza", "cup", "catBox", "catBox"],
      ] as Kind[],
      rand,
    ),
    "bigBox",
  ];
  const seen = new Set<Kind>();
  return kinds.map((kind, index) => {
    const isGuided = index < TRAINING || !seen.has(kind);
    seen.add(kind);
    return { kind, isGuided };
  });
}

/** 그 차례에 열려 있는 통의 수(2..4) */
export function binsAt(index: number): number {
  if (index >= DOWN_FROM) return 4;
  return index >= UP_FROM ? 3 : 2;
}

/** 끝없이 놀 때의 물건: 마지막 큰 상자만 빼고 고루 */
export function anyKind(rand: Rand): Kind {
  const pool: readonly Kind[] = [
    ...(["pet", "pet", "petLabel", "can", "can", "can"] as const),
    ...(["box", "box", "pizza", "cup", "catBox"] as const),
  ];
  const any = rand() * pool.length,
    at = Math.floor(any);
  return pool[at];
}

/* ─── 내부 ─────────────────────────── */

function shuffled(kinds: readonly Kind[], rand: Rand): Kind[] {
  const out = [...kinds];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const any = rand() * (i + 1),
      j = Math.floor(any);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
