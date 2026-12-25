import { berriesOf } from "./fruits";

// 다음에 떨어뜨릴 과일의 차례. 주머니에서 하나씩 꺼내고 비면 다시 채운다 —
// 운 좋게 큰 것만 나올 수 없어서, 라임 둘에 드는 과일 수의 아래 끝이 정해진다(30초 안에는 깰 수 없다)

/** 처음 다섯은 늘 같다: 떨어뜨리기만 해도 합쳐지고 또 합쳐지는 것을 보여 준다 */
const OPENING: readonly number[] = [0, 0, 1, 2, 1];
/** 주머니 하나에 든 것(단계) */
const BAG: readonly number[] = [0, 0, 1, 1, 1, 2, 2, 2, 2, 3];

/** 떨어뜨릴 과일이 나오는 곳 */
export interface Supply {
  left: number[];
  seed: number;
}

/** 새 판의 차례(seed 가 같으면 같은 차례) */
export function openSupply(seed: number): Supply {
  return { left: [...OPENING], seed };
}

/** 다음 과일의 단계 */
export function takeNext(supply: Supply): number {
  if (supply.left.length === 0) refill(supply);
  return supply.left.shift() ?? 0;
}

/** 0 이상 1 미만의 다음 난수(판의 씨앗에서 나와 같은 판은 늘 같다) */
export function roll(supply: Supply): number {
  supply.seed = (supply.seed + 0x6d2b79f5) | 0;
  let t = supply.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** 블루베리로 쳐서 berries 알을 모으려면 적어도 몇 번 떨어뜨려야 하나(가장 좋은 차례로 나올 때) */
export function fewestDrops(berries: number): number {
  let sum = 0,
    drops = 0;
  for (const tier of OPENING) {
    if (sum >= berries) return drops;
    sum += berriesOf(tier);
    drops += 1;
  }
  const richest = [...BAG].sort((a, b) => b - a);
  while (sum < berries) {
    const tier = richest[(drops - OPENING.length) % richest.length];
    sum += berriesOf(tier);
    drops += 1;
  }
  return drops;
}

/* ─── 내부 ─────────────────────────── */

function refill(supply: Supply) {
  const bag = [...BAG];
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const anywhere = roll(supply) * (i + 1),
      at = Math.floor(anywhere);
    [bag[i], bag[at]] = [bag[at], bag[i]];
  }
  supply.left = bag;
}
