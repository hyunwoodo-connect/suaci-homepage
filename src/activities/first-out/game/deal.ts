import { kickOf, reachOf } from "./push";
import type { Ground, Kind } from "./rules";
import { BAY_HALF, CAR_GAP, DAYS, FIRST_REAR, MAKES } from "./rules";

// 닷새 치 판을 짠다: 날마다 치울 차의 차례와 빈 칸까지의 거리가 판마다 다르다

/** 치울 차 한 대: 종류 · 처음 선 자리(차의 가운데, m) · 빈 칸의 가운데 · 사이드가 풀려 굴러오나 */
export interface Job {
  kind: Kind;
  from: number;
  bay: number;
  isRunaway: boolean;
}

/** 하루 치: 차들과 그날의 바닥, 차단기의 자리(마지막 빈 칸의 끝) */
export interface Shift {
  jobs: Job[];
  ground: Ground;
  gate: number;
}

/** 오르막의 빈 칸은 있는 힘껏 한 번 밀어 닿는 거리의 이만큼 안에 둔다(오르막에서는 밀기를 이어 붙일 수 없다) */
const SLOPE_NEAR = 0.45,
  SLOPE_FAR = 0.85;

/** 닷새 치 판 */
export function dealWeek(random: () => number): Shift[] {
  return DAYS.map((day, dayAt) => {
    // 월요일은 배우는 날이라 차례를 섞지 않는다
    const kinds = dayAt === 0 ? [...day.cars] : shuffle(day.cars, random),
      jobs: Job[] = [];
    let rear = FIRST_REAR;
    for (const [at, kind] of kinds.entries()) {
      const make = MAKES[kind],
        chance = random(),
        span = make.near + (make.far - make.near) * chance,
        hardest = kickOf(1, make.mass),
        most = reachOf(hardest, day.ground),
        uphill = most * (SLOPE_NEAR + (SLOPE_FAR - SLOPE_NEAR) * chance),
        gap = day.ground.slope > 0 ? uphill : span,
        from = rear + make.long / 2,
        bay = from + gap,
        // 굴러오는 차는 뒤쪽 차례에만 둔다(첫 차는 손에 닿아 있다)
        isRunaway = at >= kinds.length - day.runaways;
      jobs.push({ kind, from, bay, isRunaway });
      rear = bay + BAY_HALF + make.long / 2 + CAR_GAP;
    }
    return { jobs, ground: day.ground, gate: rear - CAR_GAP };
  });
}

/* ─── 내부 ─────────────────────────── */

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const mixed = [...items];
  for (let at = mixed.length - 1; at > 0; at -= 1) {
    const roll = random() * (at + 1),
      other = Math.floor(roll);
    [mixed[at], mixed[other]] = [mixed[other], mixed[at]];
  }
  return mixed;
}
