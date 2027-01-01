import { clamp } from "@/lib/game-kit/maths";
import type { Rng } from "@/lib/game-kit/random";

import type { Ground } from "./ground";
import type { Mercy } from "./roll";
import { rollOut, speedOf, TICK } from "./roll";
import type { Links } from "./rules";

// 시험용 자동 손: 규칙만으로 한 판을 논다. 사람처럼 길을 고르고, 겨누고, 때를 보고, 조금 빗나가게 놓는다

/** 손의 솜씨 */
export interface Skill {
  /** 겨눈 각이 빗나가는 정도(라디안, 표준편차). 점선이 안 보여 주는 튕김마다 그만큼 더 빗나간다 */
  blur: number;
  /** 세기가 빗나가는 정도(0..1, 표준편차) */
  force: number;
  /** 길을 찾는 시간 · 당겨서 겨누는 시간(초) */
  think: number;
  pull: number;
  /** 때를 맞춰 놓는 손이 어긋나는 정도(초, 표준편차) */
  late: number;
  /** 다음에 미리 당기나: 공이 날아가는 동안 생각한다 */
  isEarly: boolean;
}

/** 손 모형 넷 */
export const HANDS: Record<"robot" | "good" | "fair" | "poor", Skill> = {
  robot: { blur: 0, force: 0, think: 0.1, pull: 0.35, late: 0, isEarly: true },
  good: { blur: 0.02, force: 0.035, think: 0.8, pull: 0.7, late: 0.05, isEarly: true },
  fair: { blur: 0.05, force: 0.08, think: 1, pull: 0.85, late: 0.11, isEarly: true },
  poor: { blur: 0.085, force: 0.12, think: 1.4, pull: 1.1, late: 0.2, isEarly: false },
};

/** 고른 샷 하나 */
export interface Shot {
  angle: number;
  power: number;
  /** 이 길로 들어가나(0 이면 다음을 위한 샷) · 둘레까지 넣어 본 성공의 몫 */
  isIn: boolean;
  worth: number;
  seconds: number;
  /** 들어가기까지 튕기는 수 */
  bounces: number;
}

const ANGLES = 72,
  POWERS = 9;

/** 티에서 치는 샷은 같은 코스면 늘 같다 — 한 번만 굴려 본다 */
const fromTee = new Map<string, Shot[]>();

/** 그 자리에서 칠 수 있는 샷을 모두 굴려 보고 둘레가 넉넉한 차례로 몇 개를 준다 */
export function shotsFrom(ground: Ground, x: number, y: number, mercy: Mercy): Shot[] {
  const { course } = ground,
    isTee = x === course.tee[0] && y === course.tee[1],
    name = isTee ? JSON.stringify([course, mercy]) : "",
    known = fromTee.get(name);
  if (known) return known;
  const went: ReturnType<typeof rollOut>[][] = [];
  for (let i = 0; i < ANGLES; i += 1) {
    const angle = angleOf(i),
      row = [];
    for (let j = 0; j < POWERS; j += 1) {
      const power = powerOf(j),
        end = launch(ground, x, y, angle, power, mercy);
      row.push(end);
    }
    went.push(row);
  }
  const shots: Shot[] = [];
  for (let i = 0; i < ANGLES; i += 1)
    for (let j = 0; j < POWERS; j += 1) {
      const isIn = went[i][j].end === "sink";
      if (!isIn) continue;
      let worth = 0,
        whole = 0;
      for (let di = -1; di <= 1; di += 1)
        for (let dj = -1; dj <= 1; dj += 1) {
          const near = went[(i + di + ANGLES) % ANGLES][j + dj];
          whole += 1;
          if (near?.end === "sink") worth += 1;
        }
      shots.push({
        angle: angleOf(i),
        power: powerOf(j),
        isIn,
        worth: worth / whole - went[i][j].seconds * 0.05 - went[i][j].bounces * 0.08,
        bounces: went[i][j].bounces,
        seconds: went[i][j].seconds,
      });
    }
  shots.sort((a, b) => b.worth - a.worth);
  if (isTee) fromTee.set(name, shots);
  return shots;
}

/** 자리를 이만한 칸(m)으로 묶어, 칸마다 넣기 좋은 정도를 한 번만 잰다 */
const CELL = 0.8;
const maps = new Map<string, Map<string, number>>();

/** 한 번에 못 넣는 자리: 다음에 넣기 좋은 데로 보내는 샷을 고른다 */
function setUp(ground: Ground, x: number, y: number, mercy: Mercy): Shot {
  const name = JSON.stringify(ground.course);
  const map = maps.get(name) ?? new Map<string, number>();
  maps.set(name, map);
  let best: Shot = { angle: 0, power: 0.4, isIn: false, worth: -9, seconds: 1, bounces: 0 };
  for (let i = 0; i < ANGLES; i += 2)
    for (let j = 0; j < POWERS; j += 1) {
      const angle = angleOf(i),
        power = powerOf(j),
        went = launch(ground, x, y, angle, power, mercy);
      if (went.end !== "still") continue;
      const column = went.x / CELL,
        row = went.y / CELL,
        cx = Math.round(column),
        cy = Math.round(row),
        midX = cx * CELL,
        midY = cy * CELL,
        key = `${cx},${cy}`;
      let worth = map.get(key);
      if (worth === undefined) {
        worth = 0;
        if (isInside(ground, midX, midY))
          for (let k = 0; k < 48; k += 1)
            for (let m = 0; m < 5; m += 1) {
              const turn = (k / 48) * Math.PI * 2,
                force = m / 4,
                sunk = launch(ground, midX, midY, turn, force, mercy).end === "sink";
              worth += sunk ? 1 : 0;
            }
        map.set(key, worth);
      }
      const value = worth - went.seconds * 2;
      if (value > best.worth)
        best = { angle, power, isIn: false, worth: value, seconds: 1, bounces: went.bounces };
    }
  return best;
}

function launch(
  ground: Ground,
  x: number,
  y: number,
  angle: number,
  power: number,
  mercy: Mercy,
  time?: number,
) {
  const speed = speedOf(power),
    ball = { x, y, vx: Math.sin(angle) * speed, vy: Math.cos(angle) * speed };
  return rollOut(ground, ball, mercy, time);
}
function angleOf(i: number): number {
  return (i / ANGLES) * Math.PI * 2;
}
function powerOf(j: number): number {
  return j / (POWERS - 1);
}

/** 가운데가 0 이고 표준편차가 1 인 수 */
function bell(rng: Rng): number {
  const first = 1 - rng(),
    far = -2 * Math.log(first),
    angle = Math.PI * 2 * rng();
  return Math.sqrt(far) * Math.cos(angle);
}

/** 한 판을 끝까지(또는 limit 초까지) 논다. 샷마다의 홀 번호를 돌려준다 */
export function play(links: Links, skill: Skill, rng: Rng, limit = 300): number[] {
  const holes: number[] = [];
  while (!links.isClear && links.time < limit) {
    const { phase } = links;
    if (phase !== "rest") {
      links.advance(TICK);
      continue;
    }
    const { ball, ground, mercy } = links,
      first = links.strokes === 0,
      saved = first && skill.isEarly && links.hole > 0 ? 0.4 : 0,
      thinking = skill.think * (0.7 + rng() * 0.6) - saved,
      ready = Math.max(0, thinking) + skill.pull;
    const shots = shotsFrom(ground, ball.x, ball.y, mercy);
    wait(links, ready);
    if (links.phase !== "rest") continue;
    const shot = choose(links, shots) ?? setUp(ground, ball.x, ball.y, mercy);
    // 움직이는 것이 있으면 때를 본다: 넉넉히 지나는 때에 놓는다
    const { angle, power } = refine(links, shot, skill);
    let waited = 0;
    while (waited < 4 && !isOpen(links, shot, angle, power, skill.late)) {
      wait(links, 0.05);
      waited += 0.05;
    }
    const slip = bell(rng),
      lateness = Math.abs(slip) * skill.late;
    wait(links, lateness);
    if (links.phase !== "rest") continue;
    holes.push(links.hole);
    const wanted = power + bell(rng) * skill.force,
      force = clamp(wanted, 0, 1),
      hidden = shot.bounces - 0.6,
      unseen = 0.8 + Math.max(0, hidden) * 1.1,
      aimed = angle + bell(rng) * skill.blur * unseen;
    links.shoot(aimed, force);
  }
  return holes;
}

// 넉넉한 길 몇 개 가운데 움직이는 것에 덜 막히는 길을 고른다
function choose(links: Links, shots: readonly Shot[]): Shot | undefined {
  if (!hasMovers(links) || shots.length === 0) return shots[0];
  const { ball, ground, mercy, clock } = links,
    ways: Shot[] = [];
  for (const shot of shots) {
    if (ways.some((way) => Math.abs(way.angle - shot.angle) < 0.13)) continue;
    ways.push(shot);
    if (ways.length === 7) break;
  }
  let best: Shot | undefined,
    most = -9;
  for (const way of ways) {
    let open = 0;
    for (let t = 0; t < 3; t += 0.25) {
      const then = clock + t,
        went = launch(ground, ball.x, ball.y, way.angle, way.power, mercy, then);
      if (went.end === "sink") open += 1 / 12;
    }
    const value = open > 0.07 ? way.worth + Math.min(0.5, open) : way.worth - 2;
    if (value <= most) continue;
    most = value;
    best = way;
  }
  return best;
}

// 난간 밖의 자리는 다음 샷을 놓을 데가 아니다
function isInside({ course }: Ground, x: number, y: number): boolean {
  const xs = course.floor.map(([fx]) => fx),
    ys = course.floor.map(([, fy]) => fy);
  return x > Math.min(...xs) && x < Math.max(...xs) && y > Math.min(...ys) && y < Math.max(...ys);
}

function hasMovers({ course }: Links): boolean {
  return Boolean(course.drawers || course.chairs || course.stamps);
}

// 칸 사이를 마저 좁힌다: 성공하는 둘레의 한가운데를 고른다
function refine({ ball, ground, mercy }: Links, shot: Shot, skill: Skill) {
  if (!shot.isIn) return shot;
  let sumA = 0,
    sumP = 0,
    count = 0;
  const span = skill.blur + 0.03;
  for (let i = -4; i <= 4; i += 1)
    for (let j = -2; j <= 2; j += 1) {
      const angle = shot.angle + (i / 4) * span,
        wanted = shot.power + j * 0.04,
        power = clamp(wanted, 0, 1);
      if (launch(ground, ball.x, ball.y, angle, power, mercy).end !== "sink") continue;
      sumA += angle;
      sumP += power;
      count += 1;
    }
  const middle = { angle: sumA / count, power: sumP / count },
    isGood = launch(ground, ball.x, ball.y, middle.angle, middle.power, mercy).end === "sink";
  return isGood ? middle : shot;
}

function isOpen(links: Links, shot: Shot, angle: number, power: number, slack: number): boolean {
  if (!hasMovers(links)) return true;
  const { ball, ground, mercy, clock } = links;
  return [0.02, slack].every((after) => {
    const then = clock + after,
      went = launch(ground, ball.x, ball.y, angle, power, mercy, then);
    return shot.isIn ? went.end === "sink" : went.end === "still" && went.y > ball.y + 1;
  });
}

function wait(links: Links, seconds: number) {
  for (let t = 0; t < seconds; t += TICK) links.advance(TICK);
}

/** 꼼수: 보지 않고 round 초마다 aim 이 주는 쪽으로 친다 */
export function mash(
  links: Links,
  aim: (rng: Rng) => { angle: number; power: number },
  round: number,
  rng: Rng,
  limit: number,
): number {
  while (!links.isClear && links.time < limit) {
    const { angle, power } = aim(rng);
    links.shoot(angle, power);
    wait(links, round);
  }
  return links.time;
}
