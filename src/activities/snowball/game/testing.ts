import type { Rng } from "@/lib/game-kit/random";
import { seeded } from "@/lib/game-kit/random";

import { distance } from "./math";
import { MELT, Round } from "./rules";
import type { Spot } from "./town";
import { APRON, EDGE, GROWTH, isMelting } from "./town";

// 손 모형: 화면을 보고 끄는 손. 테스트와 개발 빌드의 자동 손이 같이 쓴다

/** 손의 솜씨 */
export interface Skill {
  /** 다시 보고 고치는 틈(초) */
  every: number;
  /** 끄는 쪽이 흔들리는 폭(rad) */
  shaky: number;
  /** 앞을 내다보는 거리(m) */
  ahead: number;
  /** 멈칫하는 비율 */
  pause: number;
  /** 크기 테를 다시 보는 틈(초) */
  glance: number;
  /** 자리까지 가는 동안 더 클 것을 셈에 넣는 정도(0..1) */
  foresee: number;
}

/** 잘하는·보통·서툰 손 */
export const SKILLS = {
  good: { every: 0.1, shaky: 0.1, ahead: 3.2, pause: 0, glance: 0.12, foresee: 1 },
  usual: { every: 0.25, shaky: 0.35, ahead: 2.4, pause: 0.05, glance: 0.4, foresee: 0 },
  poor: { every: 0.6, shaky: 0.8, ahead: 1.4, pause: 0.28, glance: 0.8, foresee: 0.1 },
} as const satisfies Record<string, Skill>;

const WAYS = 24;
/** 할 일: 키우기 · 자리로 가기 · 녹이기 */
type Plan = "grow" | "go" | "melt";

/** 보고 끄는 손 */
export class Hand {
  private wait = 0;
  private x = 0;
  private z = 0;
  private plan: Plan = "grow";
  private look = 0;
  /** 눈이 남은 가장 가까운 데 · 녹는 가장 가까운 데 */
  private snow: Spot | null = null;
  private thaw: Spot | null = null;

  constructor(
    private readonly skill: Skill,
    private readonly rng: Rng,
  ) {}

  /** 지금 끌 쪽 */
  steer(round: Round, dt: number): { x: number; z: number } {
    this.look -= dt;
    if (this.look <= 0 || round.leap) {
      this.plan = round.leap ? "grow" : this.read(round);
      // 녹는 데 서서 테가 줄어드는 것은 누구나 지켜본다
      const isWatching = this.plan === "melt" && round.isMelting;
      this.look = isWatching ? Math.min(0.25, this.skill.glance) : this.skill.glance;
    }
    this.wait -= dt;
    if (this.wait > 0) return { x: this.x, z: this.z };
    const { every, shaky, pause } = this.skill;
    this.wait = every * (0.7 + this.rng() * 0.6);
    const { ball, town } = round,
      // 녹일 때는 녹는 데 들어가 서 있는다
      isSoaking = this.plan === "melt" && isMelting(town, ball.x, ball.z);
    if (isSoaking || this.rng() < pause) {
      this.x = 0;
      this.z = 0;
      return { x: 0, z: 0 };
    }
    // 눈을 찾아 나섰으면 닿을 때까지 그리로 간다(길 이쪽저쪽을 오락가락하지 않게)
    const { snow } = this,
      isKept = snow !== null && isFresh(round, snow.x, snow.z) && distance(ball, snow) > 1;
    if (this.plan !== "grow") this.snow = null;
    // 자리와 같은 쪽 마당의 눈부터 찾는다: 길을 건너오면 녹는다
    else if (!isKept)
      this.snow =
        nearest(round, ball, isHandy, 6) ??
        nearest(round, ball, isThick) ??
        nearest(round, ball, isFresh);
    this.thaw = this.plan === "melt" ? nearest(round, ball, isBare) : null;
    let best = -Infinity,
      way = 0;
    for (let i = 0; i < WAYS; i += 1) {
      const angle = (i / WAYS) * Math.PI * 2,
        wx = Math.cos(angle),
        wz = Math.sin(angle),
        worth = this.judge(round, wx, wz);
      if (worth > best) {
        best = worth;
        way = angle;
      }
    }
    way += (this.rng() + this.rng() - 1) * shaky;
    this.x = Math.cos(way);
    this.z = Math.sin(way);
    return { x: this.x, z: this.z };
  }

  /* ─── 내부 ─────────────────────────── */

  // 테를 읽고 할 일을 정한다. 잘하는 손은 자리까지 가며 더 클 만큼을 미리 뺀다
  private read(round: Round): Plan {
    const { ball, site, band, size } = round;
    if (size > 0) return "melt";
    if (size === 0) return "go";
    const { road } = round.town,
      // 길을 건너는 동안 녹을 만큼
      lost = isAcross(round, ball, site) ? (MELT * road.half * 2) / 3.2 : 0,
      spare = (freshWay(round, ball, site) * GROWTH - lost) * this.skill.foresee;
    return ball.r + spare >= band.low + 0.02 ? "go" : "grow";
  }

  private judge(round: Round, wx: number, wz: number): number {
    const { ball, town, field, site } = round,
      { plan } = this,
      { ahead } = this.skill,
      speed = Math.hypot(ball.vx, ball.vz) || 1;
    let worth = ((ball.vx * wx + ball.vz * wz) / speed) * 0.3;
    const isHeading = plan === "go",
      goal = isHeading ? site : plan === "grow" ? this.snow : this.thaw,
      pull = plan === "grow" ? 1.4 : 3,
      // 길을 건너야 하면 길에서 녹는 것을 참는다
      isCrossing = goal !== null && isAcross(round, ball, goal);
    if (goal) worth += toward(ball, goal, wx, wz) * pull;
    if (plan === "grow" && !isHeading) worth += toward(ball, site, wx, wz) * 0.25;
    for (let d = 0.4; d <= ahead; d += 0.4) {
      const x = ball.x + wx * d,
        z = ball.z + wz * d,
        near = 1 - d / (ahead + 0.6),
        roomX = EDGE.x - Math.abs(x),
        roomZ = EDGE.z - Math.abs(z),
        room = Math.min(roomX, roomZ) - ball.r,
        fresh = field.at(x, z) > 0.5 ? 1 : 0,
        bare = isMelting(town, x, z) && !isCrossing ? 1 : 0;
      if (room < 0.1) worth -= 4 * near;
      // 크기가 안 맞는 동안은 자리에 닿지 않게 비켜 간다
      if (plan !== "go" && distance({ x, z }, site) < APRON + ball.r - 0.6) worth -= 3 * near;
      if (plan === "grow") worth += (fresh * 1.2 - bare * 2.5) * near;
      if (plan === "go") worth -= (fresh * (0.25 + this.skill.foresee * 0.3) + bare * 1.2) * near;
    }
    return worth;
  }
}

/** 그 솜씨로 한 판을 논다. 걸린 시간(못 깨면 Infinity)과 실수 */
export function play(seed: number, skill: Skill, limit = 240) {
  const layout = seeded(seed),
    round = new Round(layout),
    other = seed + 5000,
    shake = seeded(other),
    hand = new Hand(skill, shake);
  return run(round, limit, (dt) => hand.steer(round, dt));
}

/** steer 가 끄는 대로 한 판을 돌린다 */
export function run(round: Round, limit: number, steer: (dt: number) => { x: number; z: number }) {
  const dt = 1 / 60;
  while (round.clock < limit && !round.isClear) {
    const want = steer(dt);
    round.step(dt, want.x, want.z);
  }
  return { seconds: round.isClear ? round.clock : Infinity, misses: round.misses };
}

/* ─── 내부 ─────────────────────────── */

// (wx, wz) 쪽이 to 를 향하는 정도(-1..1)
function toward(from: Spot, to: Spot, wx: number, wz: number): number {
  const dx = to.x - from.x,
    dz = to.z - from.z,
    far = Math.hypot(dx, dz) || 1;
  return (dx * wx + dz * wz) / far;
}

// 두 자리가 길을 사이에 두고 있나
function isAcross(round: Round, a: Spot, b: Spot): boolean {
  const { z } = round.town.road;
  return (a.z - z) * (b.z - z) < 0;
}

function isFresh(round: Round, x: number, z: number): boolean {
  return round.field.at(x, z) > 0.5;
}

// 둘레까지 새 눈이 넉넉한 데인가 — 조각난 눈은 굴릴 것이 없다
function isThick(round: Round, x: number, z: number): boolean {
  const around = [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  return around.every(([dx, dz]) => isFresh(round, x + dx, z + dz));
}

// 길을 건너지 않고 자리로 가져갈 수 있는 넉넉한 눈인가
function isHandy(round: Round, x: number, z: number): boolean {
  return isThick(round, x, z) && !isAcross(round, { x, z }, round.site);
}

function isBare(round: Round, x: number, z: number): boolean {
  return isMelting(round.town, x, z);
}

// 둘레를 넓혀 가며 그런 데를 찾는다
function nearest(
  round: Round,
  from: Spot,
  isIt: (round: Round, x: number, z: number) => boolean,
  limit = 18,
): Spot | null {
  for (let far = 0.75; far <= limit; far += 0.75)
    for (let i = 0; i < 32; i += 1) {
      const angle = (i / 32) * Math.PI * 2,
        x = from.x + Math.cos(angle) * far,
        z = from.z + Math.sin(angle) * far,
        isOut = Math.abs(x) > EDGE.x - 1 || Math.abs(z) > EDGE.z - 1;
      if (!isOut && isIt(round, x, z)) return { x, z };
    }
  return null;
}

// 자리까지 곧게 갈 때 새 눈 위를 지나는 길이(m)
function freshWay(round: Round, from: Spot, site: Spot): number {
  const far = distance(from, site),
    count = far / 0.4,
    steps = Math.ceil(count);
  let fresh = 0;
  for (let i = 1; i < steps; i += 1) {
    const share = i / steps,
      x = from.x + (site.x - from.x) * share,
      z = from.z + (site.z - from.z) * share;
    if (distance({ x, z }, site) > APRON && round.field.at(x, z) > 0.5) fresh += far / steps;
  }
  return fresh;
}
