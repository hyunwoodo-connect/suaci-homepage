import type { Ground, Kind, Stop } from "./rules";
import { CAR_GAP, DAYS, FIRST_REAR, MAKES, OVER } from "./rules";

// 닷새 치 판을 짠다: 날마다 치울 차의 종류·차례와 빈 칸까지의 거리, 비 오는 날이 판마다 다르다.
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

/** 하루 치: 차들과 그날의 바닥, 차단기의 자리(마지막 빈 칸의 끝) */
export interface Shift {
  jobs: Job[];
  ground: Ground;
  gate: number;
}

/** 오르막의 빈 칸은 이만큼 가깝다(밀고 올라가야 한다) */
const SLOPE_NEAR = 0.8;

/** 닷새 치 판 */
export function dealWeek(random: () => number): Shift[] {
  // 수요일과 목요일의 바닥(오르막·빗길)은 판마다 자리를 바꾼다
  const isSwapped = random() < 0.5;
  return DAYS.map((day, dayAt) => {
    const twin = dayAt === 2 ? 3 : 2,
      ground = isSwapped && (dayAt === 2 || dayAt === 3) ? DAYS[twin].ground : day.ground,
      kinds = pick(day.pool, day.must, day.count, random),
      shrink = ground.slope > 0 ? SLOPE_NEAR : 1,
      gaps = spread(kinds, random).map((gap) => gap * shrink),
      jobs: Job[] = [];
    let rear = FIRST_REAR;
    for (const [at, kind] of kinds.entries()) {
      const make = MAKES[kind],
        from = rear + make.long / 2,
        bay = from + gaps[at],
        stop = day.stops[at] ?? "none",
        // 굴러오는 차는 뒤쪽 차례에만 둔다(첫 차는 손에 닿아 있다)
        isRunaway = at >= kinds.length - day.runaways;
      jobs.push({ kind, from, bay, half: day.bay, stop, isRunaway });
      rear = bay + day.bay + OVER + make.long / 2 + CAR_GAP;
    }
    return { jobs, ground, gate: rear - CAR_GAP };
  });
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
