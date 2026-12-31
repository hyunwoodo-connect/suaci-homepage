import type { Ground, Kind, Stop } from "./rules";
import { CAR_GAP, DAYS, FIRST_REAR, FIRST_TWIST, MAKES, OVER, TWISTS } from "./rules";

// 닷새 치 판을 짠다: 날마다 치울 차의 종류·차례와 빈 칸까지의 거리, 어느 요일에 무슨 일이 있는지가 판마다 다르다.
// 하루에 미는 거리의 합은 판마다 같다(기록이 운이 아니라 손으로 갈린다)

/** 치울 차 한 대: 종류 · 처음 선 자리(차의 가운데, m) · 빈 칸의 가운데와 너그러움(가운데에서 이만큼 안에 서면 주차) · 바퀴 턱 · 사이드가 풀려 굴러오나 */
export interface Job {
  kind: Kind;
  from: number;
  bay: number;
  half: number;
  stop: Stop;
  isRunaway: boolean;
}

/** 하루 치: 차들과 그날의 바닥, 건네는 한 줄, 차단기의 자리(마지막 빈 칸의 끝) */
export interface Shift {
  jobs: Job[];
  ground: Ground;
  says: string;
  gate: number;
}

/** 오르막의 빈 칸은 이만큼 가깝다(밀고 올라가야 한다) */
const SLOPE_NEAR = 0.8;

/** 닷새 치 판 */
export function dealWeek(random: () => number): Shift[] {
  const twists = [FIRST_TWIST, ...shuffle(TWISTS, random)];
  return DAYS.map((day, dayAt) => {
    const { pool, must, count, ground, stops, runaways, says } = twists[dayAt],
      kinds = pick(pool, must, count, random),
      shrink = ground.slope > 0 ? SLOPE_NEAR : 1,
      gaps = spread(kinds, random).map((gap) => gap * shrink),
      jobs: Job[] = [];
    let rear = FIRST_REAR;
    for (const [at, kind] of kinds.entries()) {
      const make = MAKES[kind],
        from = rear + make.long / 2,
        bay = from + gaps[at],
        stop = stops[at] ?? "none",
        // 굴러오는 차는 뒤쪽 차례에만 둔다(첫 차는 손에 닿아 있다)
        isRunaway = at >= kinds.length - runaways;
      jobs.push({ kind, from, bay, half: day.bay, stop, isRunaway });
      rear = bay + day.bay + OVER + make.long / 2 + CAR_GAP;
    }
    return { jobs, ground, says, gate: rear - CAR_GAP };
  });
}

/**
 * 길 건너편의 주차 칸(너비 pitch): 치운 차가 굴러 들어갈 칸(bays)을 먼저 잡고, 그 사이의 남는 길이에 다른 칸을 채운다.
 * 그래서 어느 차도 흰 줄을 밟지 않는다. 돌려주는 것은 다른 칸들의 가운데다
 */
export function spareSlots(
  bays: readonly number[],
  from: number,
  until: number,
  pitch: number,
): number[] {
  const half = pitch / 2,
    spare: number[] = [];
  let start = from;
  for (const bay of [...bays, until + half]) {
    const room = bay - half - start,
      pitches = room / pitch + 1e-6,
      fits = Math.floor(pitches),
      count = Math.max(0, fits),
      first = bay - half - count * pitch + half;
    for (let k = 0; k < count; k += 1) {
      const slot = first + k * pitch;
      spare.push(slot);
    }
    start = bay + half;
  }
  return spare;
}

/* ─── 내부 ─────────────────────────── */

// 그날의 차들: 꼭 끼는 차에 나머지를 뽑아 채우고 차례를 섞는다
function pick(
  pool: readonly Kind[],
  must: readonly Kind[],
  count: number,
  random: () => number,
): Kind[] {
  const kinds = [...must];
  while (kinds.length < count) {
    const roll = random() * pool.length,
      at = Math.floor(roll);
    kinds.push(pool[at]);
  }
  return shuffle(kinds, random);
}

// 차마다 빈 칸까지의 거리: 범위 안에서 뽑되, 합이 늘 범위의 한가운데 값들의 합이 되게 고른다
function spread(kinds: readonly Kind[], random: () => number): number[] {
  const makes = kinds.map((kind) => MAKES[kind]),
    drawn = makes.map((make) => make.near + (make.far - make.near) * random()),
    total = drawn.reduce((sum, gap) => sum + gap, 0),
    wanted = makes.reduce((sum, make) => sum + (make.near + make.far) / 2, 0),
    scale = wanted / total;
  return drawn.map((gap) => gap * scale);
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const mixed = [...items];
  for (let at = mixed.length - 1; at > 0; at -= 1) {
    const roll = random() * (at + 1),
      other = Math.floor(roll);
    [mixed[at], mixed[other]] = [mixed[other], mixed[at]];
  }
  return mixed;
}
